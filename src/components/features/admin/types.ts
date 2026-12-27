import type {
  KopsuAccount,
  KopsuAccountJob,
  KopsuAccountVoucher,
  KopsuMeResponse,
  KopsuOrderStatus,
  KopsuShopResponse,
} from "@/types/store";

export type AdminTab = "ringkasan" | "transaksi" | "pelanggan" | "review" | "markup" | "kopsu";

export interface NoticeState {
  text: string;
  tone: "success" | "warning" | "error";
}

export interface KopsuOverview {
  me: KopsuMeResponse;
  shop: KopsuShopResponse;
  accounts: KopsuAccount[];
}

export interface KopsuLiveOrder {
  id: string;
  merchant?: string;
  status: KopsuOrderStatus | string;
  created_at?: string;
}

export type { KopsuAccount, KopsuAccountJob, KopsuAccountVoucher };

export interface DashboardData {
  days: number;
  kpi: {
    revenueIdr: number;
    costIdr: number;
    gatewayFeeIdr: number;
    gatewayFeeIsEstimate: boolean;
    netProfitIdr: number;
    refundedLossIdr: number;
    totalOrders: number;
    revenueOrders: number;
    newCustomers: number;
    repeatCustomers: number;
    reviewCount: number;
    avgRating: number;
    waitingKopsuCount: number;
    awaitingApprovalCount: number;
    problemCount: number;
    autoDispatchToKopsu: boolean;
    pendingRefundCount: number;
  };
  daily: Array<{ date: string; revenue: number; orders: number }>;
}

export interface AdminOrderRow {
  id: string;
  code: string;
  kopsuOrderId: string | null;
  status: string;
  outletName: string;
  customerName: string;
  customerWhatsapp: string;
  totalCostIdr: number;
  totalSellIdr: number;
  markupPercent: number;
  kopsuPayment: { type?: string; qr_image?: string; url?: string } | null;
  kopsuBillExpiresAt: string | null;
  kopsuErrorCode: string | null;
  refundStatus: string | null;
  createdAt: string;
}

export interface AdminOrderDetail {
  id: string;
  code: string;
  status: string;
  outletName: string;
  idempotencyKey: string | null;
  kopsuOrderId: string | null;
  kopsuPayment: { type?: string; qr_image?: string; url?: string } | null;
  kopsuQueueNumber: string | null;
  kopsuErrorCode: string | null;
  kopsuErrorMessage: string | null;
  markupPercent: number;
  totalCostIdr: number;
  actualCostIdr: number | null;
  totalSellIdr: number;
  customer: { name: string; whatsapp: string };
  items: Array<{
    id: string;
    productName: string;
    qty: number;
    unitCostIdr: number;
    unitSellIdr: number;
    note: string | null;
  }>;
  history: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    actorType: string;
    note: string | null;
    createdAt: string;
  }>;
  payment?: {
    midtransOrderId: string;
    midtransTransactionId: string | null;
    status: string;
    paymentType: string | null;
    acquirer: string | null;
    settlementTime: string | null;
    amountIdr: number;
    paidAt: string | null;
  } | null;
  refundEligibility?: {
    allowed: boolean;
    canUseApi: boolean;
    channel: "MIDTRANS_DIRECT" | "MIDTRANS_STANDARD" | "MANUAL";
    blockedReason: string | null;
    requiresPaidKopsuConfirm: boolean;
    requiresKopsuCancelFirst: boolean;
    windowDays: number | null;
    windowRemainingDays: number | null;
    windowLabel: string;
    isWindowExpired: boolean;
    isShopeePayMaintenance: boolean;
    warnings: string[];
  };
  refund: {
    status: string;
    channel?: string | null;
    refundKey?: string | null;
    amountIdr: number;
    reason: string;
    midtransStatusCode?: string | null;
    midtransMessage?: string | null;
    chargebackId?: string | null;
    attempts?: number;
    firstAttemptAt?: string | null;
    bankConfirmedAt?: string | null;
    manualReference?: string | null;
    needsReview?: boolean;
    proofUrlOrNote: string | null;
    processedAt?: string | null;
  } | null;
}

export interface CustomerRow {
  id: string;
  name: string;
  whatsapp: string;
  totalOrders: number;
  paidOrders: number;
  totalSpentIdr: number;
  lastOrderAt: string | null;
}

export interface ReviewRow {
  id: string;
  orderCode: string;
  customerName: string;
  rating: number;
  comment: string | null;
  isVisible: boolean;
  createdAt: string;
}

export interface SettingsData {
  markupPercent: number;
  qrisFeeBps: number;
  autoDispatchToKopsu: boolean;
  feeCoverage: { covered: boolean; warning: string | null };
  examples: Array<{ costIdr: number; sellIdr: number }>;
  notifications?: {
    telegramEnabled: boolean;
    whatsappEnabled: boolean;
    whatsappNotifyPendingPayment: boolean;
    telegramConfigured: boolean;
    whatsappProvider: string;
    whatsappConfigured: boolean;
  };
}

export interface KopsuReceiptInfo {
  order_id?: string;
  url?: string | null;
  image?: string | null;
  [key: string]: unknown;
}

export interface MerchantVoucherCacheItem {
  merchantId: string;
  accountId: string | null;
  voucherId: string | null;
  voucherName: string | null;
  usable: boolean;
  discountType: string | null;
  discountValue: number | null;
  maxDiscountIdr: number | null;
  minOrderIdr: number | null;
  validUntil: string | null;
  source: string;
  useVoucherPricing: boolean;
  adminDiscountType: string | null;
  adminDiscountValue: number | null;
  adminMaxDiscountIdr: number | null;
  adminMinOrderIdr: number | null;
  fetchedAt: string;
  expiresAt: string;
  lastError: string | null;
}
