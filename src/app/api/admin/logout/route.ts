import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/kopsuServer";
import {
  clearAdminAuthCookies,
  getAdminSession,
  invalidCsrfResponse,
  logAdminAudit,
  unauthorizedAdminResponse,
  verifyAdminCsrf,
} from "@/lib/adminAuth";

export async function POST(request: Request) {
  const session = await getAdminSession(request);
  if (!session) {
    return unauthorizedAdminResponse();
  }
  if (!verifyAdminCsrf(request, session)) {
    return invalidCsrfResponse();
  }

  await prisma.adminSession.update({
    where: { id: session.sessionId },
    data: { revokedAt: new Date() },
  });

  await logAdminAudit({
    adminId: session.adminId,
    action: "admin_logout",
    targetType: "admin_session",
    targetId: String(session.sessionId),
    ipAddress: getClientIp(request),
  });

  const response = NextResponse.json({ ok: true });
  clearAdminAuthCookies(response);
  return response;
}
