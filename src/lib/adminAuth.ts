import { cookies } from "next/headers";
import { connection, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  generateRandomToken,
  sha256Hex,
  timingSafeEqualString,
} from "@/lib/adminCrypto";

export const ADMIN_SESSION_COOKIE = "jasdor_admin_session";
export const ADMIN_CSRF_COOKIE = "jasdor_admin_csrf";
export const ADMIN_CSRF_HEADER = "x-csrf-token";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 5;

// shortcut: in-memory map per process, move to Redis/DB if deployed multi-instance.
const loginAttempts = new Map<string, { count: number; resetAt: number }>();

export interface AuthenticatedAdmin {
  sessionId: bigint;
  adminId: bigint;
  email: string;
  name: string;
  csrfSecret: string;
}

export function checkLoginRateLimit(key: string): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true, retryAfterSec: 0 };
  }
  if (entry.count >= LOGIN_MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSec: 0 };
}

export function recordLoginFailure(key: string): void {
  const now = Date.now();
  const entry = loginAttempts.get(key);
  if (!entry || entry.resetAt <= now) {
    loginAttempts.set(key, { count: 1, resetAt: now + LOGIN_WINDOW_MS });
    return;
  }
  entry.count += 1;
}

export function clearLoginFailures(key: string): void {
  loginAttempts.delete(key);
}

function getCookieValueFromHeader(request: Request, name: string): string | null {
  const raw = request.headers.get("cookie");
  if (!raw) return null;
  for (const part of raw.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function createAdminSession(params: {
  adminId: bigint;
  ipAddress?: string | null;
  userAgent?: string | null;
}): Promise<{ sessionToken: string; csrfSecret: string; expiresAt: Date }> {
  const sessionToken = generateRandomToken(32);
  const tokenHash = sha256Hex(sessionToken);
  const csrfSecret = generateRandomToken(32);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.adminSession.create({
    data: {
      adminId: params.adminId,
      tokenHash,
      csrfSecret,
      ipAddress: params.ipAddress?.slice(0, 45) ?? null,
      userAgent: params.userAgent?.slice(0, 255) ?? null,
      expiresAt,
    },
  });

  return { sessionToken, csrfSecret, expiresAt };
}

export function setAdminAuthCookies(
  response: NextResponse,
  sessionToken: string,
  csrfSecret: string,
  expiresAt: Date
): void {
  const secure = process.env.NODE_ENV === "production";
  response.cookies.set(ADMIN_SESSION_COOKIE, sessionToken, {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  response.cookies.set(ADMIN_CSRF_COOKIE, csrfSecret, {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export function clearAdminAuthCookies(response: NextResponse): void {
  const secure = process.env.NODE_ENV === "production";
  response.cookies.set(ADMIN_SESSION_COOKIE, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  response.cookies.set(ADMIN_CSRF_COOKIE, "", {
    httpOnly: false,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getAdminSession(request?: Request): Promise<AuthenticatedAdmin | null> {
  if (!request) {
    await connection();
  }
  const rawToken = request
    ? getCookieValueFromHeader(request, ADMIN_SESSION_COOKIE)
    : (await cookies()).get(ADMIN_SESSION_COOKIE)?.value ?? null;

  if (!rawToken || rawToken.length < 32) return null;

  const tokenHash = sha256Hex(rawToken);

  const session = await prisma.adminSession.findUnique({
    where: { tokenHash },
    include: {
      admin: {
        select: {
          id: true,
          email: true,
          name: true,
          isActive: true,
        },
      },
    },
  });

  const now = new Date();
  if (
    !session ||
    session.revokedAt !== null ||
    session.expiresAt <= now ||
    !session.admin.isActive
  ) {
    return null;
  }

  return {
    sessionId: session.id,
    adminId: session.admin.id,
    email: session.admin.email,
    name: session.admin.name,
    csrfSecret: session.csrfSecret,
  };
}

export function verifyAdminCsrf(request: Request, session: AuthenticatedAdmin): boolean {
  const headerToken = request.headers.get(ADMIN_CSRF_HEADER)?.trim() ?? "";
  return timingSafeEqualString(headerToken, session.csrfSecret);
}

export function unauthorizedAdminResponse(): Response {
  return Response.json(
    { error: { code: "unauthorized", message: "Sesi admin diperlukan." } },
    { status: 401 }
  );
}

export function invalidCsrfResponse(): Response {
  return Response.json(
    { error: { code: "invalid_csrf", message: "Token CSRF tidak valid." } },
    { status: 403 }
  );
}

export async function logAdminAudit(params: {
  adminId?: bigint | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  meta?: Record<string, unknown> | null;
  ipAddress?: string | null;
}): Promise<void> {
  await prisma.auditLog.create({
    data: {
      adminId: params.adminId ?? null,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId ?? null,
      metaJson: (params.meta ?? undefined) as never,
      ipAddress: params.ipAddress?.slice(0, 45) ?? null,
    },
  });
}
