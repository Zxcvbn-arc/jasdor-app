import { prisma } from "@/lib/prisma";
import { getAdminSession, unauthorizedAdminResponse } from "@/lib/adminAuth";

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();

  const customers = await prisma.customer.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      orders: {
        select: { status: true, totalSellIdr: true, createdAt: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });

  return Response.json({
    customers: customers.map((c) => {
      const paidOrders = c.orders.filter(
        (o) => !["MENUNGGU_PEMBAYARAN", "KEDALUWARSA", "DIBATALKAN", "DIREFUND"].includes(o.status)
      );
      const totalSpent = paidOrders.reduce((acc, o) => acc + o.totalSellIdr, BigInt(0));
      return {
        id: String(c.id),
        name: c.name,
        whatsapp: c.whatsapp,
        totalOrders: c.orders.length,
        paidOrders: paidOrders.length,
        totalSpentIdr: Number(totalSpent),
        lastOrderAt: c.orders[0]?.createdAt.toISOString() ?? null,
        createdAt: c.createdAt.toISOString(),
      };
    }),
  });
}
