import { prisma } from "@/lib/prisma";

export async function GET() {
  const reviews = await prisma.review.findMany({
    where: { isVisible: true },
    orderBy: { createdAt: "desc" },
    take: 30,
    select: {
      id: true,
      rating: true,
      comment: true,
      createdAt: true,
      customer: { select: { name: true } },
      order: { select: { outletName: true } },
    },
  });

  return Response.json({
    reviews: reviews.map((r) => ({
      id: String(r.id),
      customerName: r.customer.name,
      outletName: r.order.outletName,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
    })),
  });
}
