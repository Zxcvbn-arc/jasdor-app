import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/kopsuServer";
import {
  getAdminSession,
  invalidCsrfResponse,
  logAdminAudit,
  unauthorizedAdminResponse,
  verifyAdminCsrf,
} from "@/lib/adminAuth";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();
  if (!verifyAdminCsrf(request, session)) return invalidCsrfResponse();

  const { id } = await context.params;
  if (!/^[0-9]+$/.test(id)) {
    return Response.json({ error: { code: "invalid_id", message: "ID review tidak valid." } }, { status: 400 });
  }

  let body: { isVisible?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: { code: "invalid_json", message: "Body bukan JSON yang valid." } }, { status: 400 });
  }

  if (typeof body.isVisible !== "boolean") {
    return Response.json({ error: { code: "invalid_value", message: "isVisible harus boolean." } }, { status: 400 });
  }

  const updated = await prisma.review.update({
    where: { id: BigInt(id) },
    data: { isVisible: body.isVisible },
    select: { id: true, isVisible: true },
  });

  await logAdminAudit({
    adminId: session.adminId,
    action: "moderate_review",
    targetType: "review",
    targetId: id,
    meta: { isVisible: updated.isVisible },
    ipAddress: getClientIp(request),
  });

  return Response.json({ ok: true, id: String(updated.id), isVisible: updated.isVisible });
}
