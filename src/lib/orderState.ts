export const ORDER_STATUSES = [
  "MENUNGGU_PEMBAYARAN",
  "DIBAYAR",
  "MENGIRIM_KE_KOPSU",
  "MENUNGGU_BAYAR_KOPSU",
  "DIPROSES",
  "SIAP_DIAMBIL",
  "SELESAI",
  "KEDALUWARSA",
  "GAGAL_KOPSU",
  "PERLU_REFUND",
  "DIREFUND",
  "DIBATALKAN",
] as const;

export type OrderStatusValue = (typeof ORDER_STATUSES)[number];
export type ActorTypeValue = "system" | "customer" | "admin" | "webhook" | "cron";

const ALLOWED_TRANSITIONS: Record<OrderStatusValue, readonly OrderStatusValue[]> = {
  MENUNGGU_PEMBAYARAN: ["DIBAYAR", "KEDALUWARSA", "DIBATALKAN"],
  DIBAYAR: ["MENGIRIM_KE_KOPSU", "PERLU_REFUND"],
  MENGIRIM_KE_KOPSU: ["MENUNGGU_BAYAR_KOPSU", "DIPROSES", "GAGAL_KOPSU", "PERLU_REFUND"],
  MENUNGGU_BAYAR_KOPSU: ["DIPROSES", "GAGAL_KOPSU", "PERLU_REFUND"],
  DIPROSES: ["SIAP_DIAMBIL", "SELESAI", "PERLU_REFUND"],
  SIAP_DIAMBIL: ["SELESAI", "PERLU_REFUND"],
  SELESAI: ["PERLU_REFUND"],
  KEDALUWARSA: ["PERLU_REFUND"],
  GAGAL_KOPSU: ["MENGIRIM_KE_KOPSU", "PERLU_REFUND"],
  PERLU_REFUND: ["DIREFUND"],
  DIREFUND: [],
  DIBATALKAN: ["PERLU_REFUND"],
};

export function isTransitionAllowed(from: OrderStatusValue, to: OrderStatusValue): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

export class InvalidOrderTransitionError extends Error {
  from: OrderStatusValue;
  to: OrderStatusValue;

  constructor(from: OrderStatusValue, to: OrderStatusValue) {
    super(`Transisi status tidak sah: ${from} -> ${to}`);
    this.from = from;
    this.to = to;
  }
}

export interface TransitionDbClient {
  order: {
    findUnique: (args: {
      where: { id: bigint };
      select: { id: true; status: true };
    }) => Promise<{ id: bigint; status: string } | null>;
    updateMany: (args: {
      where: { id: bigint; status: OrderStatusValue };
      data: Record<string, unknown>;
    }) => Promise<{ count: number }>;
  };
  orderStatusHistory: {
    create: (args: {
      data: {
        orderId: bigint;
        fromStatus: string;
        toStatus: string;
        actorType: ActorTypeValue;
        actorId?: string | null;
        note?: string | null;
      };
    }) => Promise<unknown>;
  };
}

/**
 * Single authoritative function for changing order status.
 * Rejects invalid transitions, uses compare-and-set (`WHERE id=? AND status=?`),
 * and appends a row to `order_status_history`.
 */
export async function transitionOrderStatus(
  db: TransitionDbClient,
  params: {
    orderId: bigint;
    toStatus: OrderStatusValue;
    actorType: ActorTypeValue;
    actorId?: string | null;
    note?: string | null;
    extraData?: Record<string, unknown>;
  }
): Promise<{ transitioned: boolean; fromStatus: OrderStatusValue; toStatus: OrderStatusValue }> {
  const current = await db.order.findUnique({
    where: { id: params.orderId },
    select: { id: true, status: true },
  });
  if (!current) {
    throw new Error(`Order tidak ditemukan: ${String(params.orderId)}`);
  }

  const fromStatus = current.status as OrderStatusValue;
  if (!isTransitionAllowed(fromStatus, params.toStatus)) {
    throw new InvalidOrderTransitionError(fromStatus, params.toStatus);
  }

  const updated = await db.order.updateMany({
    where: { id: params.orderId, status: fromStatus },
    data: {
      ...(params.extraData ?? {}),
      status: params.toStatus,
    },
  });

  if (updated.count !== 1) {
    return { transitioned: false, fromStatus, toStatus: params.toStatus };
  }

  await db.orderStatusHistory.create({
    data: {
      orderId: params.orderId,
      fromStatus,
      toStatus: params.toStatus,
      actorType: params.actorType,
      actorId: params.actorId ?? null,
      note: params.note?.slice(0, 255) ?? null,
    },
  });

  return { transitioned: true, fromStatus, toStatus: params.toStatus };
}
