import { prisma } from "@/lib/prisma";

const TOKEN_PATTERN = /^[a-f0-9]{48}$/;

export async function GET(
  _request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!TOKEN_PATTERN.test(token)) {
    return Response.json(
      { error: { code: "not_found", message: "Pesanan tidak ditemukan." } },
      { status: 404 }
    );
  }

  const order = await prisma.order.findUnique({
    where: { accessToken: token },
    select: {
      code: true,
      status: true,
      merchantId: true,
      outletName: true,
      totalSellIdr: true,
      kopsuQueueNumber: true,
      expiresAt: true,
      createdAt: true,
      updatedAt: true,
      items: {
        select: {
          productName: true,
          optionsJson: true,
          note: true,
          qty: true,
          unitSellIdr: true,
        },
      },
      payment: {
        select: {
          status: true,
          snapToken: true,
          snapRedirectUrl: true,
          paidAt: true,
          expiresAt: true,
        },
      },
      review: {
        select: {
          rating: true,
          comment: true,
          createdAt: true,
        },
      },
      refund: {
        select: {
          status: true,
          bankConfirmedAt: true,
          processedAt: true,
        },
      },
    },
  });

  if (!order) {
    return Response.json(
      { error: { code: "not_found", message: "Pesanan tidak ditemukan." } },
      { status: 404 }
    );
  }

  // Strictly customer-safe response: NO cost prices, NO Kopsu payment QR/link, NO Kopsu receipt.
  return Response.json({
    code: order.code,
    status: order.status,
    merchantId: order.merchantId,
    outletName: order.outletName,
    totalSellIdr: Number(order.totalSellIdr),
    queueNumber: order.kopsuQueueNumber,
    expiresAt: order.expiresAt.toISOString(),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    items: order.items.map((i) => ({
      productName: i.productName,
      options: i.optionsJson,
      note: i.note,
      qty: i.qty,
      unitSellIdr: Number(i.unitSellIdr),
    })),
    payment:
      order.status === "MENUNGGU_PEMBAYARAN" && order.payment
        ? {
            status: order.payment.status,
            snapToken: order.payment.snapToken,
            snapRedirectUrl: order.payment.snapRedirectUrl,
            expiresAt: order.payment.expiresAt.toISOString(),
          }
        : order.payment
          ? {
              status: order.payment.status,
              paidAt: order.payment.paidAt?.toISOString() ?? null,
            }
          : null,
    review: order.review
      ? {
          rating: order.review.rating,
          comment: order.review.comment,
          createdAt: order.review.createdAt.toISOString(),
        }
      : null,
    refund: order.refund
      ? {
          status: order.refund.status,
          confirmed:
            order.refund.status === "TERKONFIRMASI" || Boolean(order.refund.bankConfirmedAt),
          processedAt: order.refund.processedAt?.toISOString() ?? null,
        }
      : null,
  });
}
