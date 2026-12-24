import { prisma } from "@/lib/prisma";
import { getAdminSession, unauthorizedAdminResponse } from "@/lib/adminAuth";

export async function GET(request: Request) {
  const session = await getAdminSession(request);
  if (!session) return unauthorizedAdminResponse();

  const reviews = await prisma.review.findMany({
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      customer: { select: { name: true, whatsapp: true } },
      order: { select: { code: true, outletName: true } },
    },
  });

  return Response.json({
    reviews: reviews.map((r) => ({
      id: String(r.id),
      orderCode: r.order.code,
      outletName: r.order.outletName,
      customerName: r.customer.name,
      rating: r.rating,
      comment: r.comment,
      isVisible: r.isVisible,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}
