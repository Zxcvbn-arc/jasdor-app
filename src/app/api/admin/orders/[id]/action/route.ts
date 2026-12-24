import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/kopsuServer";
import {
  getAdminSession,
  invalidCsrfResponse,
  logAdminAudit,
  unauthorizedAdminResponse,
  verifyAdminCsrf,
} from "@/lib/adminAuth";
import { InvalidOrderTransitionError, transitionOrderStatus } from "@/lib/orderState";
import { dispatchOrderToKopsu, syncKopsuOrderStatus } from "@/lib/kopsuDispatch";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();
  if (!verifyAdminCsrf(request, session)) return invalidCsrfResponse();

  const { id } = await context.params;
  if (!/^[0-9]+$/.test(id)) {
    return Response.json({ error: { code: "invalid_id", message: "ID order tidak valid." } }, { status: 400 });
  }
  const orderId = BigInt(id);

  let body: { action?: unknown; note?: unknown; proof?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: { code: "invalid_json", message: "Body bukan JSON yang valid." } }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action : "";
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 255) : "";
  const proof = typeof body.proof === "string" ? body.proof.trim().slice(0, 1000) : "";
  const ip = getClientIp(request);
  const adminIdStr = String(session.adminId);

  try {
    if (action === "resend_kopsu") {
      const result = await dispatchOrderToKopsu(orderId, "admin", adminIdStr);
      await logAdminAudit({ adminId: session.adminId, action, targetType: "order", targetId: id, meta: result, ipAddress: ip });
      return Response.json({ ok: true, result });
    }

    if (action === "sync_kopsu") {
      const order = await prisma.order.findUnique({ where: { id: orderId }, select: { kopsuOrderId: true } });
      if (!order?.kopsuOrderId) {
        return Response.json({ error: { code: "no_kopsu_id", message: "Order belum memiliki kopsu_order_id." } }, { status: 409 });
      }
      const result = await syncKopsuOrderStatus(orderId, order.kopsuOrderId, "admin", adminIdStr);
      await logAdminAudit({ adminId: session.adminId, action, targetType: "order", targetId: id, meta: result, ipAddress: ip });
      return Response.json({ ok: true, result });
    }

    if (action === "mark_ready" || action === "mark_done" || action === "cancel_unpaid") {
      const target =
        action === "mark_ready" ? "SIAP_DIAMBIL" : action === "mark_done" ? "SELESAI" : "DIBATALKAN";
      await prisma.$transaction((tx) =>
        transitionOrderStatus(tx, {
          orderId,
          toStatus: target,
          actorType: "admin",
          actorId: adminIdStr,
          note: note || `Aksi admin: ${action}`,
        })
      );
      await logAdminAudit({ adminId: session.adminId, action, targetType: "order", targetId: id, ipAddress: ip });
      return Response.json({ ok: true, status: target });
    }

    if (action === "mark_need_refund") {
      await prisma.$transaction(async (tx) => {
        const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { totalSellIdr: true } });
        await transitionOrderStatus(tx, {
          orderId,
          toStatus: "PERLU_REFUND",
          actorType: "admin",
          actorId: adminIdStr,
          note: note || "Ditandai perlu refund oleh admin.",
        });
        await tx.refund.upsert({
          where: { orderId },
          update: {},
          create: {
            orderId,
            amountIdr: order.totalSellIdr,
            reason: note || "Keputusan manual admin.",
            status: "MENUNGGU",
          },
        });
      });
      await logAdminAudit({ adminId: session.adminId, action, targetType: "order", targetId: id, ipAddress: ip });
      return Response.json({ ok: true, status: "PERLU_REFUND" });
    }

    if (action === "complete_refund") {
      if (!proof) {
        return Response.json(
          { error: { code: "proof_required", message: "Bukti refund (link/catatan transfer) wajib diisi." } },
          { status: 400 }
        );
      }
      await prisma.$transaction(async (tx) => {
        const existingRefund = await tx.refund.findUnique({ where: { orderId } });
        if (existingRefund?.status === "SELESAI") {
          throw new Error("REFUND_ALREADY_DONE");
        }
        const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, select: { totalSellIdr: true } });
        await transitionOrderStatus(tx, {
          orderId,
          toStatus: "DIREFUND",
          actorType: "admin",
          actorId: adminIdStr,
          note: note || "Refund manual selesai.",
        });
        await tx.refund.upsert({
          where: { orderId },
          update: {
            status: "SELESAI",
            proofUrlOrNote: proof,
            processedBy: session.adminId,
            processedAt: new Date(),
          },
          create: {
            orderId,
            amountIdr: order.totalSellIdr,
            reason: note || "Refund manual admin.",
            status: "SELESAI",
            proofUrlOrNote: proof,
            processedBy: session.adminId,
            processedAt: new Date(),
          },
        });
      });
      await logAdminAudit({ adminId: session.adminId, action, targetType: "order", targetId: id, ipAddress: ip });
      return Response.json({ ok: true, status: "DIREFUND" });
    }

    return Response.json({ error: { code: "invalid_action", message: "Aksi tidak dikenali." } }, { status: 400 });
  } catch (err) {
    if (err instanceof InvalidOrderTransitionError) {
      return Response.json({ error: { code: "invalid_transition", message: err.message } }, { status: 409 });
    }
    if (err instanceof Error && err.message === "REFUND_ALREADY_DONE") {
      return Response.json({ error: { code: "refund_exists", message: "Refund sudah selesai sebelumnya." } }, { status: 409 });
    }
    return Response.json({ error: { code: "internal_error", message: "Gagal memproses aksi admin." } }, { status: 500 });
  }
}
