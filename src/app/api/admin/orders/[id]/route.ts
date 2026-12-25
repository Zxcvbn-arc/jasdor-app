import { prisma } from "@/lib/prisma";
import { getAdminSession, unauthorizedAdminResponse } from "@/lib/adminAuth";
import { evaluateRefundEligibility } from "@/lib/refundPolicy";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();

  const { id } = await context.params;
  if (!/^[0-9]+$/.test(id)) {
    return Response.json({ error: { code: "invalid_id", message: "ID order tidak valid." } }, { status: 400 });
  }

  const order = await prisma.order.findUnique({
    where: { id: BigInt(id) },
    include: {
      customer: { select: { name: true, whatsapp: true } },
      items: true,
      payment: { include: { events: { orderBy: { createdAt: "desc" } } } },
      statusHistory: { orderBy: { createdAt: "asc" } },
      refund: true,
      review: true,
    },
  });

  if (!order) {
    return Response.json({ error: { code: "not_found", message: "Order tidak ditemukan." } }, { status: 404 });
  }

  return Response.json({
    id: String(order.id),
    code: order.code,
    status: order.status,
    merchantId: order.merchantId,
    outletId: order.outletId,
    outletName: order.outletName,
    idempotencyKey: order.idempotencyKey,
    kopsuOrderId: order.kopsuOrderId,
    kopsuPayment: order.kopsuPaymentJson,
    kopsuQueueNumber: order.kopsuQueueNumber,
    kopsuReceipt: order.kopsuReceiptJson,
    kopsuErrorCode: order.kopsuErrorCode,
    kopsuErrorMessage: order.kopsuErrorMessage,
    kopsuBillExpiresAt: order.kopsuBillExpiresAt?.toISOString() ?? null,
    markupPercent: order.markupPercent,
    totalCostIdr: Number(order.totalCostIdr),
    actualCostIdr: order.actualCostIdr ? Number(order.actualCostIdr) : null,
    totalSellIdr: Number(order.totalSellIdr),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    customer: order.customer,
    items: order.items.map((i) => ({
      id: String(i.id),
      productId: i.productId,
      productName: i.productName,
      options: i.optionsJson,
      note: i.note,
      qty: i.qty,
      unitCostIdr: Number(i.unitCostIdr),
      unitSellIdr: Number(i.unitSellIdr),
    })),
    payment: order.payment
      ? {
          midtransOrderId: order.payment.midtransOrderId,
          midtransTransactionId: order.payment.midtransTransactionId,
          status: order.payment.status,
          paymentType: order.payment.paymentType,
          acquirer: order.payment.acquirer,
          settlementTime: order.payment.settlementTime?.toISOString() ?? null,
          amountIdr: Number(order.payment.amountIdr),
          gatewayFeeIdr: Number(order.payment.gatewayFeeIdr),
          gatewayFeeIsEstimate: order.payment.gatewayFeeIsEstimate,
          paidAt: order.payment.paidAt?.toISOString() ?? null,
          events: order.payment.events.map((e) => ({
            id: String(e.id),
            transactionStatus: e.transactionStatus,
            fraudStatus: e.fraudStatus,
            processed: e.processed,
            createdAt: e.createdAt.toISOString(),
          })),
        }
      : null,
    history: order.statusHistory.map((h) => ({
      id: String(h.id),
      fromStatus: h.fromStatus,
      toStatus: h.toStatus,
      actorType: h.actorType,
      actorId: h.actorId,
      note: h.note,
      createdAt: h.createdAt.toISOString(),
    })),
    refundEligibility: evaluateRefundEligibility({
      orderStatus: order.status,
      paymentType: order.payment?.paymentType,
      acquirer: order.payment?.acquirer,
      paymentStatus: order.payment?.status,
      settlementTime: order.payment?.settlementTime,
      paidAt: order.payment?.paidAt,
      refundStatus: order.refund?.status,
    }),
    refund: order.refund
      ? {
          status: order.refund.status,
          channel: order.refund.channel,
          refundKey: order.refund.refundKey,
          amountIdr: Number(order.refund.amountIdr),
          reason: order.refund.reason,
          midtransStatusCode: order.refund.midtransStatusCode,
          midtransMessage: order.refund.midtransMessage,
          chargebackId: order.refund.chargebackId,
          attempts: order.refund.attempts,
          firstAttemptAt: order.refund.firstAttemptAt?.toISOString() ?? null,
          bankConfirmedAt: order.refund.bankConfirmedAt?.toISOString() ?? null,
          manualReference: order.refund.manualReference,
          needsReview: order.refund.needsReview,
          proofUrlOrNote: order.refund.proofUrlOrNote,
          processedAt: order.refund.processedAt?.toISOString() ?? null,
        }
      : null,
    review: order.review
      ? {
          id: String(order.review.id),
          rating: order.review.rating,
          comment: order.review.comment,
          isVisible: order.review.isVisible,
        }
      : null,
  });
}
