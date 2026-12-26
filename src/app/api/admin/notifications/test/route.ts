import { getClientIp } from "@/lib/kopsuServer";
import {
  getAdminSession,
  invalidCsrfResponse,
  logAdminAudit,
  unauthorizedAdminResponse,
  verifyAdminCsrf,
} from "@/lib/adminAuth";
import { getTelegramAdminChatIds, sendTelegramMessage } from "@/lib/notifications/telegram";
import { sendWhatsAppMessage } from "@/lib/notifications/whatsapp";
import { escapeTelegramHtml } from "@/lib/notifications/templates";

export async function POST(request: Request) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();
  if (!verifyAdminCsrf(request, session)) return invalidCsrfResponse();

  let body: { channel?: unknown; recipient?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: { code: "invalid_json", message: "Body bukan JSON yang valid." } },
      { status: 400 }
    );
  }

  const channel = body.channel === "telegram" || body.channel === "whatsapp" ? body.channel : null;
  if (!channel) {
    return Response.json(
      { error: { code: "invalid_channel", message: "Channel harus telegram atau whatsapp." } },
      { status: 400 }
    );
  }

  const ip = getClientIp(request);
  const nowStr = new Date().toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });

  if (channel === "telegram") {
    const chatIds = getTelegramAdminChatIds();
    if (chatIds.length === 0) {
      return Response.json(
        { error: { code: "not_configured", message: "TELEGRAM_ADMIN_CHAT_ID belum diatur di env." } },
        { status: 400 }
      );
    }
    const results = await Promise.all(
      chatIds.map((chatId) =>
        sendTelegramMessage({
          chatId,
          text:
            `<b>[TEST] Notifikasi Admin jasdor</b>\n` +
            `Waktu: ${escapeTelegramHtml(nowStr)} WIB\n` +
            `Dikirim oleh: ${escapeTelegramHtml(session.name)}`,
        })
      )
    );
    const failed = results.find((r) => !r.ok);
    await logAdminAudit({
      adminId: session.adminId,
      action: "test_notification_telegram",
      targetType: "notification",
      targetId: chatIds.join(",").slice(0, 64),
      meta: { ok: !failed, count: results.length, error: failed?.error },
      ipAddress: ip,
    });
    if (failed) {
      return Response.json(
        { error: { code: "send_failed", message: failed.error || "Gagal mengirim test Telegram." } },
        { status: 502 }
      );
    }
    return Response.json({ ok: true, sentCount: results.length });
  }

  const recipient = typeof body.recipient === "string" ? body.recipient.trim() : "";
  if (!recipient) {
    return Response.json(
      { error: { code: "recipient_required", message: "Nomor WhatsApp tujuan wajib diisi." } },
      { status: 400 }
    );
  }

  const res = await sendWhatsAppMessage({
    to: recipient,
    text: `Halo! Ini adalah pesan uji notifikasi WhatsApp dari *jasdor* (${nowStr} WIB).`,
  });

  await logAdminAudit({
    adminId: session.adminId,
    action: "test_notification_whatsapp",
    targetType: "notification",
    targetId: recipient.slice(0, 64),
    meta: { ok: res.ok, skipped: Boolean(res.skipped), error: res.error },
    ipAddress: ip,
  });

  if (!res.ok) {
    return Response.json(
      { error: { code: "send_failed", message: res.error || "Gagal mengirim test WhatsApp." } },
      { status: 502 }
    );
  }
  if (res.skipped) {
    return Response.json(
      { error: { code: "provider_disabled", message: "WA_PROVIDER masih disabled di env." } },
      { status: 400 }
    );
  }

  return Response.json({ ok: true, providerId: res.providerId ?? null });
}
