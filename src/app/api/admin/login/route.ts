import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/kopsuServer";
import { verifyPassword } from "@/lib/adminCrypto";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  createAdminSession,
  logAdminAudit,
  recordLoginFailure,
  setAdminAuthCookies,
} from "@/lib/adminAuth";

export async function POST(request: Request) {
  let body: { email?: unknown; password?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: { code: "invalid_json", message: "Body bukan JSON yang valid." } },
      { status: 400 }
    );
  }

  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const ip = getClientIp(request) || "unknown";
  const rateKey = `${ip}:${email}`;

  const limit = checkLoginRateLimit(rateKey);
  if (!limit.allowed) {
    return Response.json(
      {
        error: {
          code: "rate_limited",
          message: `Terlalu banyak percobaan login. Coba lagi dalam ${limit.retryAfterSec} detik.`,
        },
      },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } }
    );
  }

  if (!email || !password) {
    return Response.json(
      { error: { code: "invalid_credentials", message: "Email dan password wajib diisi." } },
      { status: 400 }
    );
  }

  const admin = await prisma.admin.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      passwordHash: true,
      isActive: true,
    },
  });

  if (!admin || !admin.isActive || !verifyPassword(password, admin.passwordHash)) {
    recordLoginFailure(rateKey);
    return Response.json(
      { error: { code: "invalid_credentials", message: "Email atau password salah." } },
      { status: 401 }
    );
  }

  clearLoginFailures(rateKey);

  const { sessionToken, csrfSecret, expiresAt } = await createAdminSession({
    adminId: admin.id,
    ipAddress: ip,
    userAgent: request.headers.get("user-agent"),
  });

  await logAdminAudit({
    adminId: admin.id,
    action: "admin_login",
    targetType: "admin",
    targetId: String(admin.id),
    ipAddress: ip,
  });

  const response = NextResponse.json({
    admin: {
      id: String(admin.id),
      email: admin.email,
      name: admin.name,
    },
    csrfToken: csrfSecret,
  });
  setAdminAuthCookies(response, sessionToken, csrfSecret, expiresAt);
  return response;
}
