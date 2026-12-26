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
import {
  dispatchPendingNotifications,
  enqueueOrderNotifications,
} from "@/lib/notifications/dispatcher";
import {
  checkMidtransRefundStatus,
  executeMidtransRefund,
  recordManualRefund,
  RefundActionError,
} from "@/lib/refund";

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

  let body: {
    action?: unknown;
    note?: unknown;
    proof?: unknown;
    reason?: unknown;
    manualReference?: unknown;
    confirmOrderCode?: unknown;
    confirmPaidKopsu?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: { code: "invalid_json", message: "Body bukan JSON yang valid." } }, { status: 400 });
  }

  const action = typeof body.action === "string" ? body.action : "";
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 255) : "";
  const proof = typeof body.proof === "string" ? body.proof.trim().slice(0, 1000) : "";
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 255) : note;
  const manualReference =
    typeof body.manualReference === "string" ? body.manualReference.trim().slice(0, 128) : proof;
  const confirmOrderCode =
    typeof body.confirmOrderCode === "string" ? body.confirmOrderCode.trim() : "";
  const confirmPaidKopsu = body.confirmPaidKopsu === true;
  const ip = getClientIp(request);
  const adminIdStr = String(session.adminId);

  try {
    if (action === "resend_kopsu" || action === "approve_and_send_kopsu") {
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
      await prisma.$transaction(async (tx) => {
        const moved = await transitionOrderStatus(tx, {
          orderId,
          toStatus: target,
          actorType: "admin",
          actorId: adminIdStr,
          note: note || `Aksi admin: ${action}`,
        });
        if (moved.transitioned) {
          await enqueueOrderNotifications(tx, { orderId, toStatus: target });
        }
      });
      await dispatchPendingNotifications({ orderId });
      await logAdminAudit({ adminId: session.adminId, action, targetType: "order", targetId: id, ipAddress: ip });
      return Response.json({ ok: true, status: target });
    }

    if (action === "mark_need_refund") {
      await prisma.$transaction(async (tx) => {
        const locked = await tx.$queryRaw<Array<{ id: bigint; total_sell_idr: bigint }>>`
          SELECT id, total_sell_idr FROM orders WHERE id = ${orderId} FOR UPDATE
        `;
        const order = locked[0];
        if (!order) throw new RefundActionError("not_found", "Order tidak ditemukan.", 404);
        const moved = await transitionOrderStatus(tx, {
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
            amountIdr: BigInt(order.total_sell_idr),
            reason: note || "Keputusan manual admin.",
            status: "DIMINTA",
          },
        });
        if (moved.transitioned) {
          await enqueueOrderNotifications(tx, { orderId, toStatus: "PERLU_REFUND" });
        }
      });
      await dispatchPendingNotifications({ orderId });
      await logAdminAudit({ adminId: session.adminId, action, targetType: "order", targetId: id, ipAddress: ip });
      return Response.json({ ok: true, status: "PERLU_REFUND" });
    }

    if (action === "refund") {
      const result = await executeMidtransRefund({
        orderId,
        adminId: session.adminId,
        reason,
        confirmOrderCode,
        confirmPaidKopsu,
      });
      await dispatchPendingNotifications({ orderId });
      await logAdminAudit({ adminId: session.adminId, action, targetType: "order", targetId: id, meta: result, ipAddress: ip });
      return Response.json(result);
    }

    if (action === "refund_check") {
      const result = await checkMidtransRefundStatus(orderId, "admin", adminIdStr);
      await dispatchPendingNotifications({ orderId });
      await logAdminAudit({ adminId: session.adminId, action, targetType: "order", targetId: id, meta: result, ipAddress: ip });
      return Response.json({ ok: true, ...result });
    }

    if (action === "refund_manual" || action === "complete_refund") {
      const result = await recordManualRefund({
        orderId,
        adminId: session.adminId,
        reason,
        manualReference,
        confirmOrderCode: action === "refund_manual" ? confirmOrderCode : undefined,
        confirmPaidKopsu: action === "refund_manual" ? confirmPaidKopsu : undefined,
      });
      await dispatchPendingNotifications({ orderId });
      await logAdminAudit({ adminId: session.adminId, action, targetType: "order", targetId: id, meta: result, ipAddress: ip });
      return Response.json(result);
    }

    return Response.json({ error: { code: "invalid_action", message: "Aksi tidak dikenali." } }, { status: 400 });
  } catch (err) {
    if (err instanceof RefundActionError) {
      return Response.json({ error: { code: err.code, message: err.message } }, { status: err.httpStatus });
    }
    if (err instanceof InvalidOrderTransitionError) {
      return Response.json({ error: { code: "invalid_transition", message: err.message } }, { status: 409 });
    }
    return Response.json({ error: { code: "internal_error", message: "Gagal memproses aksi admin." } }, { status: 500 });
  }
}
