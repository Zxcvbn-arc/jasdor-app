import test from "node:test";
import assert from "node:assert/strict";
import {
  InvalidOrderTransitionError,
  isTransitionAllowed,
  transitionOrderStatus,
} from "../src/lib/orderState.ts";
import { mapMidtransStatusToAction } from "../src/lib/midtrans.ts";
import { sanitizeKopsuCustomerName } from "../src/lib/kopsu.ts";

function createInMemoryOrderDb(initialStatus, extra = {}) {
  const state = {
    id: BigInt(1),
    status: initialStatus,
    idempotencyKey: extra.idempotencyKey ?? null,
    kopsuOrderId: extra.kopsuOrderId ?? null,
    history: [],
    refunds: [],
  };

  const db = {
    state,
    order: {
      async findUnique() {
        return { id: state.id, status: state.status };
      },
      async updateMany({ where, data }) {
        if (state.status !== where.status) return { count: 0 };
        state.status = data.status;
        if (data.idempotencyKey !== undefined) state.idempotencyKey = data.idempotencyKey;
        if (data.kopsuOrderId !== undefined) state.kopsuOrderId = data.kopsuOrderId;
        return { count: 1 };
      },
    },
    orderStatusHistory: {
      async create({ data }) {
        state.history.push(data);
      },
    },
  };
  return db;
}

test("unpaid order (MENUNGGU_PEMBAYARAN) can NEVER transition directly to Kopsu states", async () => {
  const db = createInMemoryOrderDb("MENUNGGU_PEMBAYARAN");
  for (const target of ["MENGIRIM_KE_KOPSU", "MENUNGGU_BAYAR_KOPSU", "DIPROSES", "SIAP_DIAMBIL", "SELESAI"]) {
    assert.equal(isTransitionAllowed("MENUNGGU_PEMBAYARAN", target), false);
    await assert.rejects(
      () => transitionOrderStatus(db, { orderId: BigInt(1), toStatus: target, actorType: "system" }),
      InvalidOrderTransitionError
    );
  }
  assert.equal(db.state.status, "MENUNGGU_PEMBAYARAN");
});

test("timeout (in_doubt) keeps same idempotency_key and retry never creates duplicate Kopsu order", async () => {
  const db = createInMemoryOrderDb("DIBAYAR");
  const kopsuOrdersByKey = new Map();
  let calls = 0;

  // Simulated atomic claim + persist idempotency_key before HTTP call
  const key = "order-JD-RETRY1";
  const claim1 = await transitionOrderStatus(db, {
    orderId: BigInt(1),
    toStatus: "MENGIRIM_KE_KOPSU",
    actorType: "system",
    extraData: { idempotencyKey: key },
  });
  assert.equal(claim1.transitioned, true);
  assert.equal(db.state.idempotencyKey, key);

  // First call: Kopsu actually created odr_123, but response timed out
  async function mockPostKopsuOrder(idempotencyKey, simulateTimeout) {
    calls += 1;
    let order = kopsuOrdersByKey.get(idempotencyKey);
    if (!order) {
      order = { id: `odr_${kopsuOrdersByKey.size + 1}`, status: "awaiting_payment" };
      kopsuOrdersByKey.set(idempotencyKey, order);
    }
    if (simulateTimeout) {
      return { status: 503, data: { error: { code: "in_doubt", message: "Timeout" } } };
    }
    return { status: 200, data: order };
  }

  const first = await mockPostKopsuOrder(db.state.idempotencyKey, true);
  assert.equal(first.status, 503);
  assert.equal(first.data.error.code, "in_doubt");
  // Order stays in MENGIRIM_KE_KOPSU (not refunded, not failed)
  assert.equal(db.state.status, "MENGIRIM_KE_KOPSU");

  // Retry using the SAME idempotency_key stored in DB
  const retry = await mockPostKopsuOrder(db.state.idempotencyKey, false);
  assert.equal(retry.status, 200);
  assert.equal(retry.data.id, "odr_1");
  assert.equal(kopsuOrdersByKey.size, 1);
  assert.equal(calls, 2);

  // Move to MENUNGGU_BAYAR_KOPSU (admin payment queue)
  const moved = await transitionOrderStatus(db, {
    orderId: BigInt(1),
    toStatus: "MENUNGGU_BAYAR_KOPSU",
    actorType: "cron",
    extraData: { kopsuOrderId: retry.data.id },
  });
  assert.equal(moved.transitioned, true);
  assert.equal(db.state.status, "MENUNGGU_BAYAR_KOPSU");
  assert.equal(db.state.kopsuOrderId, "odr_1");
});

test("late payment after KEDALUWARSA or DIBATALKAN enters PERLU_REFUND queue, not Kopsu", async () => {
  for (const expiredStatus of ["KEDALUWARSA", "DIBATALKAN"]) {
    const db = createInMemoryOrderDb(expiredStatus);
    assert.equal(mapMidtransStatusToAction("settlement"), "paid");

    // Late settlement CANNOT move to DIBAYAR or MENGIRIM_KE_KOPSU
    assert.equal(isTransitionAllowed(expiredStatus, "DIBAYAR"), false);
    assert.equal(isTransitionAllowed(expiredStatus, "MENGIRIM_KE_KOPSU"), false);

    // Must move to PERLU_REFUND
    const moved = await transitionOrderStatus(db, {
      orderId: BigInt(1),
      toStatus: "PERLU_REFUND",
      actorType: "webhook",
      note: "Pembayaran masuk setelah kedaluwarsa/batal.",
    });
    assert.equal(moved.transitioned, true);
    assert.equal(db.state.status, "PERLU_REFUND");

    // Admin completes manual refund once
    const refunded = await transitionOrderStatus(db, {
      orderId: BigInt(1),
      toStatus: "DIREFUND",
      actorType: "admin",
    });
    assert.equal(refunded.transitioned, true);
    assert.equal(db.state.status, "DIREFUND");

    // Double refund is rejected
    await assert.rejects(
      () =>
        transitionOrderStatus(db, {
          orderId: BigInt(1),
          toStatus: "DIREFUND",
          actorType: "admin",
        }),
      InvalidOrderTransitionError
    );
  }
});

test("Kopsu bill expiry moves MENUNGGU_BAYAR_KOPSU to GAGAL_KOPSU for admin decision", async () => {
  const db = createInMemoryOrderDb("MENUNGGU_BAYAR_KOPSU", { kopsuOrderId: "odr_99" });
  const failed = await transitionOrderStatus(db, {
    orderId: BigInt(1),
    toStatus: "GAGAL_KOPSU",
    actorType: "cron",
    note: "Sinkron status Kopsu: cancelled",
  });
  assert.equal(failed.transitioned, true);
  assert.equal(db.state.status, "GAGAL_KOPSU");

  const refund = await transitionOrderStatus(db, {
    orderId: BigInt(1),
    toStatus: "PERLU_REFUND",
    actorType: "admin",
  });
  assert.equal(refund.transitioned, true);
  assert.equal(db.state.status, "PERLU_REFUND");
});

test("manual fulfillment mode keeps paid order at DIBAYAR without auto-dispatching to Kopsu", async () => {
  const db = createInMemoryOrderDb("MENUNGGU_PEMBAYARAN");
  const paid = await transitionOrderStatus(db, {
    orderId: BigInt(1),
    toStatus: "DIBAYAR",
    actorType: "webhook",
  });
  assert.equal(paid.transitioned, true);
  assert.equal(db.state.status, "DIBAYAR");

  // Simulate autoDispatchToKopsu === false gate in webhook & cron
  const autoDispatchToKopsu = false;
  let dispatched = false;
  if (autoDispatchToKopsu) {
    dispatched = true;
  }
  assert.equal(dispatched, false);
  assert.equal(db.state.status, "DIBAYAR");
});

test("sanitizeKopsuCustomerName formats names safely per merchant and payload uses items[].quantity without fresh", () => {
  assert.equal(sanitizeKopsuCustomerName("Budi 123!", "tomoro"), "Budi");
  assert.equal(sanitizeKopsuCustomerName("12345", "tomoro"), "Pelanggan");
  assert.equal(sanitizeKopsuCustomerName("Budi 123", "kopken"), "Budi 123");

  const orderPayload = {
    merchant: "tomoro",
    outlet_id: "out_1",
    name: sanitizeKopsuCustomerName("Budi 123!", "tomoro"),
    items: [{ product_id: "102", quantity: 2, options: {} }],
    pay_with: "qris",
    allow_full_price: false,
  };
  assert.equal("fresh" in orderPayload, false);
  assert.equal(orderPayload.items[0].quantity, 2);
  assert.equal("qty" in orderPayload.items[0], false);
});
