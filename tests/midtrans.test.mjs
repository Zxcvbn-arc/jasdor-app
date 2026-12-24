import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import {
  formatMidtransStartTime,
  mapMidtransStatusToAction,
  parseMidtransGrossAmount,
  verifyMidtransSignature,
} from "../src/lib/midtrans.ts";
import {
  InvalidOrderTransitionError,
  isTransitionAllowed,
  transitionOrderStatus,
} from "../src/lib/orderState.ts";

test("verifyMidtransSignature validates SHA-512 Signature Secret Key timing-safely", () => {
  const secret = "sig-secret-test-123";
  const orderId = "JD-ABC123-1";
  const statusCode = "200";
  const grossAmount = "24000.00";
  const validSig = createHash("sha512")
    .update(orderId + statusCode + grossAmount + secret)
    .digest("hex");

  assert.equal(
    verifyMidtransSignature(
      { order_id: orderId, status_code: statusCode, gross_amount: grossAmount, signature_key: validSig },
      secret
    ),
    true
  );
  // Tampered gross_amount
  assert.equal(
    verifyMidtransSignature(
      { order_id: orderId, status_code: statusCode, gross_amount: "1000.00", signature_key: validSig },
      secret
    ),
    false
  );
  // Wrong secret
  assert.equal(
    verifyMidtransSignature(
      { order_id: orderId, status_code: statusCode, gross_amount: grossAmount, signature_key: validSig },
      "wrong-secret"
    ),
    false
  );
});

test("parseMidtransGrossAmount handles decimal strings strictly", () => {
  assert.equal(parseMidtransGrossAmount("24000.00"), BigInt(24000));
  assert.equal(parseMidtransGrossAmount("24000"), BigInt(24000));
  assert.equal(parseMidtransGrossAmount(24000), BigInt(24000));
  assert.throws(() => parseMidtransGrossAmount("24000.50"));
  assert.throws(() => parseMidtransGrossAmount("-1000"));
  assert.throws(() => parseMidtransGrossAmount("abc"));
});

test("mapMidtransStatusToAction handles all Midtrans statuses", () => {
  assert.equal(mapMidtransStatusToAction("settlement"), "paid");
  assert.equal(mapMidtransStatusToAction("capture", "accept"), "paid");
  assert.equal(mapMidtransStatusToAction("capture", "challenge"), "pending");
  assert.equal(mapMidtransStatusToAction("capture", "deny"), "pending");
  assert.equal(mapMidtransStatusToAction("pending"), "pending");
  assert.equal(mapMidtransStatusToAction("deny"), "expired");
  assert.equal(mapMidtransStatusToAction("cancel"), "expired");
  assert.equal(mapMidtransStatusToAction("expire"), "expired");
  assert.equal(mapMidtransStatusToAction("failure"), "expired");
  assert.equal(mapMidtransStatusToAction("refund"), "refunded");
  assert.equal(mapMidtransStatusToAction("partial_refund"), "refunded");
});

test("state machine blocks unpaid dispatch, pending regression, and double refund", () => {
  assert.equal(isTransitionAllowed("MENUNGGU_PEMBAYARAN", "MENGIRIM_KE_KOPSU"), false);
  assert.equal(isTransitionAllowed("MENUNGGU_PEMBAYARAN", "DIPROSES"), false);
  assert.equal(isTransitionAllowed("DIBAYAR", "MENUNGGU_PEMBAYARAN"), false);
  assert.equal(isTransitionAllowed("MENUNGGU_PEMBAYARAN", "DIBAYAR"), true);
  assert.equal(isTransitionAllowed("DIBAYAR", "MENGIRIM_KE_KOPSU"), true);
  assert.equal(isTransitionAllowed("KEDALUWARSA", "PERLU_REFUND"), true);
  assert.equal(isTransitionAllowed("DIREFUND", "PERLU_REFUND"), false);
});

test("10 concurrent claims on DIBAYAR result in exactly 1 transition to MENGIRIM_KE_KOPSU", async () => {
  let currentStatus = "DIBAYAR";
  const history = [];
  const mockDb = {
    order: {
      async findUnique() {
        return { id: BigInt(1), status: currentStatus };
      },
      async updateMany({ where, data }) {
        if (currentStatus === where.status) {
          currentStatus = data.status;
          return { count: 1 };
        }
        return { count: 0 };
      },
    },
    orderStatusHistory: {
      async create({ data }) {
        history.push(data);
      },
    },
  };

  const results = await Promise.allSettled(
    Array.from({ length: 10 }, () =>
      transitionOrderStatus(mockDb, {
        orderId: BigInt(1),
        toStatus: "MENGIRIM_KE_KOPSU",
        actorType: "webhook",
      })
    )
  );

  const succeeded = results.filter(
    (r) => r.status === "fulfilled" && r.value.transitioned === true
  );
  assert.equal(succeeded.length, 1);
  assert.equal(history.length, 1);
  assert.equal(currentStatus, "MENGIRIM_KE_KOPSU");

  await assert.rejects(
    () =>
      transitionOrderStatus(mockDb, {
        orderId: BigInt(1),
        toStatus: "MENUNGGU_PEMBAYARAN",
        actorType: "webhook",
      }),
    InvalidOrderTransitionError
  );
});

test("formatMidtransStartTime formats WIB timestamp correctly", () => {
  const utc = new Date("2026-12-24T17:05:09.000Z");
  assert.equal(formatMidtransStartTime(utc), "2026-12-25 00:05:09 +0700");
});
