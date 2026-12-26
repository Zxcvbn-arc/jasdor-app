import test from "node:test";
import assert from "node:assert/strict";
import {
  buildDedupeKey,
  buildTelegramAdminMessage,
  buildWhatsAppCustomerMessage,
  computeNextRetryDate,
  escapeTelegramHtml,
  normalizeWhatsAppNumber,
} from "../src/lib/notifications/templates.ts";

const SAMPLE_CTX = {
  id: BigInt(42),
  code: "JD-TEST42",
  accessToken: "abcdef0123456789abcdef0123456789abcdef0123456789",
  status: "DIBAYAR",
  merchantId: "fore",
  outletName: "Thamrin City",
  customerName: "Budi <Admin>",
  customerWhatsapp: "0812-3456-7890",
  totalSellIdr: BigInt(25500),
  totalCostIdr: BigInt(19000),
  actualCostIdr: BigInt(19000),
  kopsuQueueNumber: "A-101",
  kopsuErrorCode: "sold_out",
  kopsuErrorMessage: "Item habis di outlet",
  kopsuBillExpiresAt: new Date("2026-12-26T08:00:00.000Z"),
  expiresAt: new Date("2026-12-26T08:15:00.000Z"),
  baseUrl: "https://jasdor-app.vercel.app",
};

test("normalizeWhatsAppNumber formats Indonesian phone numbers to 62...", () => {
  assert.equal(normalizeWhatsAppNumber("0812-3456-7890"), "6281234567890");
  assert.equal(normalizeWhatsAppNumber("+62 812 3456 7890"), "6281234567890");
  assert.equal(normalizeWhatsAppNumber("6281234567890"), "6281234567890");
  assert.equal(normalizeWhatsAppNumber("8123456789"), "628123456789");
  assert.equal(normalizeWhatsAppNumber("abc"), "");
});

test("escapeTelegramHtml escapes HTML special characters", () => {
  assert.equal(escapeTelegramHtml("Budi <A & B>"), "Budi &lt;A &amp; B&gt;");
});

test("WhatsApp customer messages NEVER leak cost price, Kopsu errors, or /admin", () => {
  const statuses = [
    "MENUNGGU_PEMBAYARAN",
    "DIBAYAR",
    "MENUNGGU_BAYAR_KOPSU",
    "DIPROSES",
    "SIAP_DIAMBIL",
    "SELESAI",
    "GAGAL_KOPSU",
    "PERLU_REFUND",
    "DIREFUND",
    "KEDALUWARSA",
    "DIBATALKAN",
  ];

  for (const status of statuses) {
    const msg = buildWhatsAppCustomerMessage(SAMPLE_CTX, status, { sendPendingPayment: true });
    if (status === "MENUNGGU_BAYAR_KOPSU") {
      assert.equal(msg, null);
      continue;
    }
    assert.ok(msg, `Expected WA message for ${status}`);
    assert.equal(msg.includes("19.000"), false, `Leaked cost price on ${status}`);
    assert.equal(msg.includes("sold_out"), false, `Leaked Kopsu error code on ${status}`);
    assert.equal(msg.includes("Item habis di outlet"), false, `Leaked Kopsu error message on ${status}`);
    assert.equal(msg.includes("/admin"), false, `Leaked admin URL on ${status}`);
  }
});

test("Telegram admin messages include operational details and escaped HTML", () => {
  const billMsg = buildTelegramAdminMessage(SAMPLE_CTX, "MENUNGGU_BAYAR_KOPSU");
  assert.ok(billMsg);
  assert.ok(billMsg.includes("19.000"));
  assert.ok(billMsg.includes("https://jasdor-app.vercel.app/admin"));

  const failMsg = buildTelegramAdminMessage(SAMPLE_CTX, "GAGAL_KOPSU");
  assert.ok(failMsg);
  assert.ok(failMsg.includes("sold_out"));

  const paidMsg = buildTelegramAdminMessage(SAMPLE_CTX, "DIBAYAR");
  assert.ok(paidMsg);
  assert.ok(paidMsg.includes("Budi &lt;Admin&gt;"));

  assert.equal(buildTelegramAdminMessage(SAMPLE_CTX, "SIAP_DIAMBIL"), null);
});

test("buildDedupeKey is deterministic and computeNextRetryDate increases backoff", () => {
  assert.equal(
    buildDedupeKey("whatsapp", BigInt(42), "SIAP_DIAMBIL"),
    "whatsapp:42:SIAP_DIAMBIL"
  );
  assert.equal(
    buildDedupeKey("telegram", BigInt(42), "DIBAYAR", "-100123"),
    "telegram:42:DIBAYAR:-100123"
  );

  const now = new Date("2026-12-26T00:00:00.000Z");
  const r1 = computeNextRetryDate(1, now).getTime() - now.getTime();
  const r2 = computeNextRetryDate(2, now).getTime() - now.getTime();
  const r3 = computeNextRetryDate(3, now).getTime() - now.getTime();
  assert.ok(r1 < r2 && r2 < r3);
});
