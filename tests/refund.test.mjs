import test from "node:test";
import assert from "node:assert/strict";
import {
  classifyMidtransRefundStatusCode,
  computeMidtransEventHash,
  parseMidtransTimestamp,
} from "../src/lib/midtrans.ts";
import {
  isTransitionAllowed,
  transitionOrderStatus,
} from "../src/lib/orderState.ts";
import {
  evaluateRefundEligibility,
  generateRefundKey,
  getRefundWindowInfo,
  isRefundKeyExpiredForRetry,
  isShopeePayMaintenanceWindow,
  resolveRefundChannel,
} from "../src/lib/refundPolicy.ts";

test("resolveRefundChannel maps e-wallet and QRIS correctly, others to MANUAL", () => {
  assert.equal(resolveRefundChannel("qris", "gopay"), "MIDTRANS_DIRECT");
  assert.equal(resolveRefundChannel("gopay"), "MIDTRANS_DIRECT");
  assert.equal(resolveRefundChannel("shopeepay"), "MIDTRANS_DIRECT");
  assert.equal(resolveRefundChannel("dana"), "MIDTRANS_STANDARD");
  assert.equal(resolveRefundChannel("ovo"), "MIDTRANS_STANDARD");
  assert.equal(resolveRefundChannel("bank_transfer"), "MANUAL");
  assert.equal(resolveRefundChannel("cstore"), "MANUAL");
  assert.equal(resolveRefundChannel(null), "MANUAL");
});

test("getRefundWindowInfo reflects Midtrans window rules", () => {
  assert.equal(getRefundWindowInfo("qris", "gopay").days, 45);
  assert.equal(getRefundWindowInfo("qris", "shopeepay").days, 365);
  assert.equal(getRefundWindowInfo("gopay").days, 45);
  assert.equal(getRefundWindowInfo("dana").days, 45);
  assert.equal(getRefundWindowInfo("ovo").days, 7);
  assert.equal(getRefundWindowInfo("bank_transfer").days, null);
});

test("isShopeePayMaintenanceWindow detects 23:55-06:00 WIB correctly", () => {
  // 23:54 WIB = 16:54 UTC -> false
  assert.equal(isShopeePayMaintenanceWindow(new Date("2026-12-25T16:54:00Z")), false);
  // 23:55 WIB = 16:55 UTC -> true
  assert.equal(isShopeePayMaintenanceWindow(new Date("2026-12-25T16:55:00Z")), true);
  // 02:00 WIB = 19:00 UTC -> true
  assert.equal(isShopeePayMaintenanceWindow(new Date("2026-12-25T19:00:00Z")), true);
  // 05:59 WIB = 22:59 UTC -> true
  assert.equal(isShopeePayMaintenanceWindow(new Date("2026-12-25T22:59:00Z")), true);
  // 06:00 WIB = 23:00 UTC -> false
  assert.equal(isShopeePayMaintenanceWindow(new Date("2026-12-25T23:00:00Z")), false);
});

test("generateRefundKey allows only letters, digits, -, _ and caps at 64 chars", () => {
  const key = generateRefundKey("JD-2026/12*25 ABC", "1");
  assert.match(key, /^[a-zA-Z0-9_-]{1,64}$/);
  assert.equal(key, "RF-JD-20261225ABC-1");

  const longKey = generateRefundKey("A".repeat(80), "1234567890123456");
  assert.ok(longKey.length <= 64);
});

test("isRefundKeyExpiredForRetry enforces 7-day Midtrans retry window", () => {
  const now = new Date("2026-12-25T12:00:00Z");
  assert.equal(isRefundKeyExpiredForRetry(new Date("2026-12-19T12:00:00Z"), now), false);
  assert.equal(isRefundKeyExpiredForRetry(new Date("2026-12-18T12:00:00Z"), now), true);
  assert.equal(isRefundKeyExpiredForRetry(null, now), false);
});

test("classifyMidtransRefundStatusCode reads body status_code accurately", () => {
  assert.equal(classifyMidtransRefundStatusCode("200", 200), "accepted");
  assert.equal(classifyMidtransRefundStatusCode("202", 200), "rejected");
  assert.equal(classifyMidtransRefundStatusCode("406", 406), "duplicate");
  assert.equal(classifyMidtransRefundStatusCode("412", 412), "invalid_state");
  assert.equal(classifyMidtransRefundStatusCode("414", 414), "invalid_amount");
  assert.equal(classifyMidtransRefundStatusCode("200", 500), "unknown");
  assert.equal(classifyMidtransRefundStatusCode("0", 0), "unknown");
});

test("computeMidtransEventHash differentiates refund notification before and after bank_confirmed_at", () => {
  const base = {
    order_id: "MID-123",
    transaction_id: "tx-1",
    transaction_status: "refund",
    fraud_status: "accept",
    status_code: "200",
    gross_amount: "25000.00",
    refund_amount: "25000.00",
    refunds: [
      {
        refund_key: "RF-JD1-1",
        refund_chargeback_id: 42,
        refund_amount: "25000.00",
      },
    ],
  };

  const withConfirmed = {
    ...base,
    refunds: [
      {
        refund_key: "RF-JD1-1",
        refund_chargeback_id: 42,
        refund_amount: "25000.00",
        bank_confirmed_at: "2026-12-25 14:00:00",
      },
    ],
  };

  const h1 = computeMidtransEventHash(base);
  const h2 = computeMidtransEventHash(withConfirmed);
  assert.notEqual(h1, h2);
  assert.equal(computeMidtransEventHash(withConfirmed), h2);
});

test("parseMidtransTimestamp parses WIB string into UTC Date", () => {
  const d = parseMidtransTimestamp("2026-12-25 14:00:00");
  assert.equal(d?.toISOString(), "2026-12-25T07:00:00.000Z");
  assert.equal(parseMidtransTimestamp("invalid"), null);
});

test("evaluateRefundEligibility enforces order status rules including paid Kopsu orders", () => {
  const noonWib = new Date("2026-12-25T05:00:00Z");

  // MENGIRIM_KE_KOPSU blocked
  const sending = evaluateRefundEligibility({
    orderStatus: "MENGIRIM_KE_KOPSU",
    paymentType: "qris",
    paymentStatus: "settlement",
    now: noonWib,
  });
  assert.equal(sending.allowed, false);

  // DIREFUND blocked
  const refunded = evaluateRefundEligibility({
    orderStatus: "DIREFUND",
    paymentType: "qris",
    paymentStatus: "refund",
    now: noonWib,
  });
  assert.equal(refunded.allowed, false);

  // DIPROSES, SIAP_DIAMBIL, SELESAI allowed with extra confirmation
  for (const s of ["DIPROSES", "SIAP_DIAMBIL", "SELESAI"]) {
    assert.equal(isTransitionAllowed(s, "PERLU_REFUND"), true);
    const e = evaluateRefundEligibility({
      orderStatus: s,
      paymentType: "gopay",
      paymentStatus: "settlement",
      paidAt: noonWib,
      now: noonWib,
    });
    assert.equal(e.allowed, true);
    assert.equal(e.canUseApi, true);
    assert.equal(e.requiresPaidKopsuConfirm, true);
  }

  // MENUNGGU_BAYAR_KOPSU requires Kopsu cancel first
  const waitKopsu = evaluateRefundEligibility({
    orderStatus: "MENUNGGU_BAYAR_KOPSU",
    paymentType: "dana",
    paymentStatus: "settlement",
    paidAt: noonWib,
    now: noonWib,
  });
  assert.equal(waitKopsu.allowed, true);
  assert.equal(waitKopsu.requiresKopsuCancelFirst, true);
  assert.equal(waitKopsu.channel, "MIDTRANS_STANDARD");
});

test("race between Kopsu dispatch and refund: only one atomic claim succeeds", async () => {
  const state = { id: BigInt(1), status: "DIBAYAR", history: [] };
  const db = {
    order: {
      async findUnique() {
        return { id: state.id, status: state.status };
      },
      async updateMany({ where, data }) {
        if (state.status !== where.status) return { count: 0 };
        state.status = data.status;
        return { count: 1 };
      },
    },
    orderStatusHistory: {
      async create({ data }) {
        state.history.push(data);
      },
    },
  };

  const [dispatchRes, refundRes] = await Promise.all([
    transitionOrderStatus(db, {
      orderId: BigInt(1),
      toStatus: "MENGIRIM_KE_KOPSU",
      actorType: "system",
    }),
    transitionOrderStatus(db, {
      orderId: BigInt(1),
      toStatus: "PERLU_REFUND",
      actorType: "admin",
    }),
  ]);

  const wins = [dispatchRes.transitioned, refundRes.transitioned].filter(Boolean).length;
  assert.equal(wins, 1);
  assert.equal(state.history.length, 1);
});
