import { prisma } from "@/lib/prisma";
import { getAdminSession, unauthorizedAdminResponse } from "@/lib/adminAuth";
import { getFulfillmentSettings } from "@/lib/settingsServer";

const REVENUE_STATUSES = ["DIBAYAR", "MENGIRIM_KE_KOPSU", "MENUNGGU_BAYAR_KOPSU", "DIPROSES", "SIAP_DIAMBIL", "SELESAI"] as const;
const PROBLEM_STATUSES = ["GAGAL_KOPSU", "PERLU_REFUND"] as const;
const PENDING_REFUND_STATUSES = ["DIMINTA", "MENGIRIM", "DITERIMA", "TIDAK_PASTI", "PARTIAL_REVIEW"] as const;

function toJakartaDateKey(date: Date): string {
  const wib = new Date(date.getTime() + 7 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${wib.getUTCFullYear()}-${pad(wib.getUTCMonth() + 1)}-${pad(wib.getUTCDate())}`;
}

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();

  const url = new URL(request.url);
  const daysParam = Number(url.searchParams.get("days") || "7");
  const days = daysParam === 1 ? 1 : daysParam === 30 ? 30 : 7;

  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

  const [orders, refunds, reviews, waitingKopsuCount, awaitingApprovalCount, problemCount, fulfillment] = await Promise.all([
    prisma.order.findMany({
      where: { createdAt: { gte: since } },
      select: {
        id: true,
        customerId: true,
        status: true,
        totalCostIdr: true,
        actualCostIdr: true,
        totalSellIdr: true,
        createdAt: true,
        payment: {
          select: {
            gatewayFeeIdr: true,
            gatewayFeeIsEstimate: true,
          },
        },
        statusHistory: {
          where: { toStatus: { in: ["DIPROSES", "SIAP_DIAMBIL", "SELESAI"] } },
          select: { id: true },
          take: 1,
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.refund.findMany({
      where: { createdAt: { gte: since } },
      select: { amountIdr: true, status: true },
    }),
    prisma.review.aggregate({
      where: { createdAt: { gte: since } },
      _count: { id: true },
      _avg: { rating: true },
    }),
    prisma.order.count({ where: { status: "MENUNGGU_BAYAR_KOPSU" } }),
    prisma.order.count({ where: { status: "DIBAYAR" } }),
    prisma.order.count({ where: { status: { in: [...PROBLEM_STATUSES] } } }),
    getFulfillmentSettings(),
  ]);

  let revenueIdr = BigInt(0);
  let costIdr = BigInt(0);
  let gatewayFeeIdr = BigInt(0);
  let gatewayFeeHasEstimate = false;
  let revenueOrderCount = 0;
  let refundedLossIdr = BigInt(0);
  const dailyMap = new Map<string, { date: string; revenue: number; orders: number }>();

  const customerOrderCount = new Map<string, number>();
  for (const order of orders) {
    const cid = String(order.customerId);
    customerOrderCount.set(cid, (customerOrderCount.get(cid) ?? 0) + 1);

    const isRevenue = (REVENUE_STATUSES as readonly string[]).includes(order.status);
    if (isRevenue) {
      const cost = order.actualCostIdr ?? order.totalCostIdr;
      const fee = order.payment?.gatewayFeeIdr ?? BigInt(0);
      if (order.payment?.gatewayFeeIsEstimate) gatewayFeeHasEstimate = true;
      revenueIdr += order.totalSellIdr;
      costIdr += cost;
      gatewayFeeIdr += fee;
      revenueOrderCount += 1;

      const dayKey = toJakartaDateKey(order.createdAt);
      const bucket = dailyMap.get(dayKey) ?? { date: dayKey, revenue: 0, orders: 0 };
      bucket.revenue += Number(order.totalSellIdr);
      bucket.orders += 1;
      dailyMap.set(dayKey, bucket);
    } else if (order.status === "DIREFUND" && order.statusHistory.length > 0) {
      // Refunded orders are excluded from revenue, but already-paid Kopsu cost still reduces net profit
      const paidCost = order.actualCostIdr ?? order.totalCostIdr;
      const fee = order.payment?.gatewayFeeIdr ?? BigInt(0);
      if (order.payment?.gatewayFeeIsEstimate) gatewayFeeHasEstimate = true;
      costIdr += paidCost;
      gatewayFeeIdr += fee;
    }
  }

  for (const r of refunds) {
    if (r.status === "TERKONFIRMASI" || r.status === "DITERIMA") {
      refundedLossIdr += r.amountIdr;
    }
  }

  const netProfitIdr = revenueIdr - costIdr - gatewayFeeIdr;

  const uniqueCustomerIds = Array.from(customerOrderCount.keys()).map((id) => BigInt(id));
  const priorOrders =
    uniqueCustomerIds.length > 0
      ? await prisma.order.groupBy({
          by: ["customerId"],
          where: {
            customerId: { in: uniqueCustomerIds },
            createdAt: { lt: since },
          },
        })
      : [];
  const repeatSet = new Set(priorOrders.map((p) => String(p.customerId)));
  let repeatCustomers = 0;
  let newCustomers = 0;
  for (const [cid, count] of customerOrderCount.entries()) {
    if (repeatSet.has(cid) || count > 1) repeatCustomers += 1;
    else newCustomers += 1;
  }

  return Response.json({
    days,
    kpi: {
      revenueIdr: Number(revenueIdr),
      costIdr: Number(costIdr),
      gatewayFeeIdr: Number(gatewayFeeIdr),
      gatewayFeeIsEstimate: gatewayFeeHasEstimate,
      netProfitIdr: Number(netProfitIdr),
      refundedLossIdr: Number(refundedLossIdr),
      totalOrders: orders.length,
      revenueOrders: revenueOrderCount,
      newCustomers,
      repeatCustomers,
      reviewCount: reviews._count.id,
      avgRating: reviews._avg.rating ? Number(reviews._avg.rating.toFixed(2)) : 0,
      waitingKopsuCount,
      awaitingApprovalCount,
      problemCount,
      autoDispatchToKopsu: fulfillment.autoDispatchToKopsu,
      pendingRefundCount: refunds.filter((r) =>
        (PENDING_REFUND_STATUSES as readonly string[]).includes(r.status)
      ).length,
    },
    daily: Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
  });
}
