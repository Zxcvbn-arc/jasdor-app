import { normalizeWhatsAppNumber } from "./templates";

export type WhatsAppProvider = "disabled" | "fonnte" | "meta";

export interface WhatsAppSendResult {
  ok: boolean;
  skipped?: boolean;
  providerId?: string;
  error?: string;
}

export function getWhatsAppProvider(): WhatsAppProvider {
  const raw = process.env.WA_PROVIDER?.trim().toLowerCase() || "disabled";
  if (raw === "fonnte" || raw === "meta") return raw;
  return "disabled";
}

export function isWhatsAppConfigured(): boolean {
  const provider = getWhatsAppProvider();
  if (provider === "fonnte") {
    return Boolean(process.env.WA_FONNTE_TOKEN?.trim());
  }
  if (provider === "meta") {
    return Boolean(
      process.env.WA_META_PHONE_NUMBER_ID?.trim() && process.env.WA_META_ACCESS_TOKEN?.trim()
    );
  }
  return false;
}

export async function sendWhatsAppMessage(params: {
  to: string;
  text: string;
}): Promise<WhatsAppSendResult> {
  const provider = getWhatsAppProvider();
  const target = normalizeWhatsAppNumber(params.to);

  if (!target) {
    return { ok: false, error: "Nomor WhatsApp penerima tidak valid." };
  }

  if (provider === "disabled") {
    return { ok: true, skipped: true, error: "WA_PROVIDER=disabled" };
  }

  if (provider === "fonnte") {
    const token = process.env.WA_FONNTE_TOKEN?.trim() || "";
    if (!token) {
      return { ok: false, error: "WA_FONNTE_TOKEN belum diatur." };
    }
    try {
      const res = await fetch("https://api.fonnte.com/send", {
        method: "POST",
        headers: {
          Authorization: token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          target,
          message: params.text,
          countryCode: "62",
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      });

      const data = (await res.json().catch(() => null)) as {
        status?: boolean;
        id?: string | string[];
        reason?: string;
        detail?: string;
      } | null;

      if (!res.ok || !data?.status) {
        return {
          ok: false,
          error: (data?.reason || data?.detail || `Fonnte HTTP ${res.status}`).slice(0, 255),
        };
      }

      const idVal = Array.isArray(data.id) ? data.id[0] : data.id;
      return { ok: true, providerId: idVal ? String(idVal).slice(0, 128) : undefined };
    } catch (err) {
      return {
        ok: false,
        error: (err instanceof Error ? err.message : "Fonnte request error").slice(0, 255),
      };
    }
  }

  // Meta WhatsApp Cloud API (text message; requires 24h window or approved templates in production)
  const phoneNumberId = process.env.WA_META_PHONE_NUMBER_ID?.trim() || "";
  const accessToken = process.env.WA_META_ACCESS_TOKEN?.trim() || "";
  if (!phoneNumberId || !accessToken) {
    return { ok: false, error: "Kredensial Meta WhatsApp Cloud API belum lengkap." };
  }

  try {
    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: target,
          type: "text",
          text: {
            preview_url: false,
            body: params.text,
          },
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(12_000),
      }
    );

    const data = (await res.json().catch(() => null)) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    } | null;

    if (!res.ok || !data?.messages?.[0]?.id) {
      return {
        ok: false,
        error: (data?.error?.message || `Meta WA HTTP ${res.status}`).slice(0, 255),
      };
    }

    return { ok: true, providerId: data.messages[0].id.slice(0, 128) };
  } catch (err) {
    return {
      ok: false,
      error: (err instanceof Error ? err.message : "Meta WA request error").slice(0, 255),
    };
  }
}
