import { prisma } from "@/lib/prisma";

const TOKEN_PATTERN = /^[a-f0-9]{48}$/;

export async function POST(
  request: Request,
  context: { params: Promise<{ token: string }> }
) {
  const { token } = await context.params;
  if (!TOKEN_PATTERN.test(token)) {
    return Response.json(
      { error: { code: "not_found", message: "Pesanan tidak ditemukan." } },
      { status: 404 }
    );
  }

  let body: { rating?: unknown; comment?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: { code: "invalid_json", message: "Body bukan JSON yang valid." } },
      { status: 400 }
    );
  }

  const rating = typeof body.rating === "number" && Number.isInteger(body.rating) ? body.rating : 0;
  const comment = typeof body.comment === "string" ? body.comment.trim().slice(0, 1000) : null;

  if (rating < 1 || rating > 5) {
    return Response.json(
      { error: { code: "invalid_rating", message: "Rating harus antara 1 sampai 5." } },
      { status: 400 }
    );
  }

  const order = await prisma.order.findUnique({
    where: { accessToken: token },
    select: { id: true, status: true, customerId: true, review: { select: { id: true } } },
  });

  if (!order) {
    return Response.json(
      { error: { code: "not_found", message: "Pesanan tidak ditemukan." } },
      { status: 404 }
    );
  }
  if (order.status !== "SELESAI") {
    return Response.json(
      { error: { code: "order_not_completed", message: "Review hanya bisa dikirim setelah pesanan selesai." } },
      { status: 409 }
    );
  }
  if (order.review) {
    return Response.json(
      { error: { code: "review_exists", message: "Pesanan ini sudah memiliki review." } },
      { status: 409 }
    );
  }

  const created = await prisma.review.create({
    data: {
      orderId: order.id,
      customerId: order.customerId,
      rating,
      comment: comment || null,
      isVisible: true,
    },
    select: { rating: true, comment: true, createdAt: true },
  });

  return Response.json({
    ok: true,
    review: {
      rating: created.rating,
      comment: created.comment,
      createdAt: created.createdAt.toISOString(),
    },
  });
}
