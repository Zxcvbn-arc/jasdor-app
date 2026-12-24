import { prisma } from "@/lib/prisma";
import { getAdminSession, unauthorizedAdminResponse } from "@/lib/adminAuth";
import { ORDER_STATUSES, type OrderStatusValue } from "@/lib/orderState";

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();

  const url = new URL(request.url);
  const statusParam = url.searchParams.get("status")?.trim() || "";
  const q = url.searchParams.get("q")?.trim() || "";

  const where: Record<string, unknown> = {};
  if (statusParam && (ORDER_STATUSES as readonly string[]).includes(statusParam)) {
    where.status = statusParam as OrderStatusValue;
  }
  if (q) {
    where.OR = [
      { code: { contains: q } },
      { kopsuOrderId: { contains: q } },
      { outletName: { contains: q } },
      { customer: { name: { contains: q } } },
      { customer: { whatsapp: { contains: q } } },
    ];
  }

  const orders = await prisma.order.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      customer: { select: { name: true, whatsapp: true } },
      payment: {
        select: {
          status: true,
          paymentType: true,
          gatewayFeeIdr: true,
          gatewayFeeIsEstimate: true,
          paidAt: true,
        },
      },
      refund: { select: { status: true, amountIdr: true } },
    },
  });

  return Response.json({
    orders: orders.map((o) => ({
      id: String(o.id),
      code: o.code,
      kopsuOrderId: o.kopsuOrderId,
      status: o.status,
      merchantId: o.merchantId,
      outletName: o.outletName,
      customerName: o.customer.name,
      customerWhatsapp: o.customer.whatsapp,
      totalCostIdr: Number(o.actualCostIdr ?? o.totalCostIdr),
      totalSellIdr: Number(o.totalSellIdr),
      markupPercent: o.markupPercent,
      kopsuPayment: o.kopsuPaymentJson,
      kopsuBillExpiresAt: o.kopsuBillExpiresAt?.toISOString() ?? null,
      kopsuErrorCode: o.kopsuErrorCode,
      paymentStatus: o.payment?.status ?? null,
      gatewayFeeIdr: Number(o.payment?.gatewayFeeIdr ?? 0),
      gatewayFeeIsEstimate: o.payment?.gatewayFeeIsEstimate ?? true,
      refundStatus: o.refund?.status ?? null,
      createdAt: o.createdAt.toISOString(),
    })),
  });
}
