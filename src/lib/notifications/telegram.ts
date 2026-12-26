export interface TelegramSendResult {
  ok: boolean;
  providerId?: string;
  error?: string;
}

export function getTelegramAdminChatIds(): string[] {
  const raw = process.env.TELEGRAM_ADMIN_CHAT_ID?.trim() || "";
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function isTelegramConfigured(): boolean {
  return Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim() && getTelegramAdminChatIds().length > 0
  );
}

export async function sendTelegramMessage(params: {
  chatId: string;
  text: string;
}): Promise<TelegramSendResult> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim() || "";
  if (!token) {
    return { ok: false, error: "TELEGRAM_BOT_TOKEN belum diatur." };
  }
  if (!params.chatId.trim()) {
    return { ok: false, error: "Chat ID Telegram kosong." };
  }

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: params.chatId.trim(),
        text: params.text,
        parse_mode: "HTML",
        disable_web_page_preview: true,
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });

    const data = (await res.json().catch(() => null)) as {
      ok?: boolean;
      result?: { message_id?: number };
      description?: string;
    } | null;

    if (!res.ok || !data?.ok) {
      return {
        ok: false,
        error: (data?.description || `Telegram HTTP ${res.status}`).slice(0, 255),
      };
    }

    return {
      ok: true,
      providerId: data.result?.message_id ? String(data.result.message_id) : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      error: (err instanceof Error ? err.message : "Telegram request error").slice(0, 255),
    };
  }
}
