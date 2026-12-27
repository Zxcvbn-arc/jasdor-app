export type MerchantId = "kopken" | "tomoro" | "janjiw" | "fore" | "chagee" | "mixue";

export type PayWithMethod =
  | "qris"
  | "dana"
  | "ovo"
  | "blu"
  | "shopeepay"
  | "gopay"
  | "linkaja";

export type KopsuOrderStatus =
  | "processing"
  | "awaiting_payment"
  | "paid"
  | "completed"
  | "cancelled"
  | "failed";

export interface KopsuPaymentInfo {
  type: "qris" | "link" | "push";
  qr_image?: string | null;
  url?: string | null;
}

export interface KopsuApiError {
  code: string;
  message: string;
}

export interface KopsuOutletResponse {
  id: string;
  name: string;
  address: string;
  open: boolean;
  hours: string | null;
  lat?: number | null;
  lng?: number | null;
  distance_km: number | null;
  image: string | null;
}

export interface KopsuProductSummary {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  image: string | null;
  sold_out: boolean;
  has_options: boolean;
}

export interface KopsuMenuGroup {
  name: string;
  products: KopsuProductSummary[];
}

export interface KopsuOptionChoice {
  value: string;
  label: string;
  extra_price: number;
  sold_out?: boolean;
}

export interface KopsuOptionGroup {
  key: string;
  name: string;
  default?: string;
  only_for?: Record<string, string | string[]>;
  choices: KopsuOptionChoice[];
}

export interface KopsuVariant {
  options: Record<string, string>;
  price: number;
}

export interface KopsuProductDetail extends KopsuProductSummary {
  merchant: string;
  outlet_id: string;
  options: KopsuOptionGroup[];
  variants: KopsuVariant[];
}

export interface KopsuOrderResponse {
  id: string;
  status: KopsuOrderStatus;
  payment?: KopsuPaymentInfo | null;
  queue_number?: string | null;
  receipt?: {
    url?: string | null;
    image?: string | null;
    [key: string]: unknown;
  } | null;
  error?: KopsuApiError | null;
  [key: string]: unknown;
}

export interface Brand {
  id: string;
  name: string;
  shortCode: string;
  statusText: string;
  isPaused?: boolean;
  notice?: string;
  openOutletCount: number;
  requiresAccount?: boolean;
}

export interface Outlet {
  id: string;
  brandId: string;
  name: string;
  address: string;
  isOpen: boolean;
  hours?: string | null;
  lat?: number | null;
  lng?: number | null;
  distanceKm?: number;
  image?: string | null;
  source?: "api" | "local";
}

export interface OptionChoice {
  id: string;
  label: string;
  priceDelta: number;
  soldOut?: boolean;
}

export interface OptionGroup {
  id: string;
  title: string;
  type: "radio" | "checkbox";
  required?: boolean;
  maxSelect?: number;
  collapsible?: boolean;
  defaultChoiceId?: string;
  onlyFor?: Record<string, string | string[]>;
  choices: OptionChoice[];
}

export interface MenuItem {
  id: string;
  brandId: string;
  category: string;
  name: string;
  description?: string | null;
  price: number;
  officialPrice: number;
  image?: string | null;
  soldOut?: boolean;
  isBundle?: boolean;
  hasOptions?: boolean;
  source?: "api" | "local";
  optionGroups: OptionGroup[];
  variants?: KopsuVariant[];
}

export interface CartItem {
  cartItemId: string;
  merchantId: string;
  outletId: string;
  menuItem: MenuItem;
  quantity: number;
  selectedOptions: Record<string, string[]>;
  note?: string;
  unitPrice: number;
  unitOfficialPrice: number;
}

export interface LocalOrder {
  code: string;
  kopsuOrderId?: string;
  source?: "whatsapp" | "kopsu";
  customerName: string;
  customerPhone?: string;
  outletName: string;
  brandId?: string;
  brandName: string;
  payWith?: PayWithMethod;
  totalPrice: number;
  itemCount: number;
  createdAt: string;
  status: string;
  kopsuStatus?: KopsuOrderStatus;
  payment?: KopsuPaymentInfo | null;
  queueNumber?: string | null;
  errorCode?: string | null;
  errorMessage?: string | null;
}

export interface KopsuMeResponse {
  label: string;
  key_prefix: string;
  scopes: string[];
  rate_per_min: number;
  daily_quota: number | null;
  used_today: number;
  balance: number;
  menu: {
    free_per_day: number;
    used_today: number;
    free_left_today: number;
    bought_left: number;
    bundle_left: number;
    unlimited: boolean;
    daily_cap: number | null;
    visitors_held_today: number;
  };
}

export interface KopsuShopMerchant {
  id: string;
  name: string;
  open: boolean;
  take_account: boolean;
  account_price: number | null;
  accounts_per_take: number;
  balance: number;
  needs_name: boolean;
  in_stock: boolean;
}

export interface KopsuShopResponse {
  subscription: {
    active: boolean;
    until?: string | null;
    price_rp?: number;
    plan?: string;
    order_limit?: number;
    orders_used?: number;
    menu_granted_to_key?: number;
    menu_limit?: number;
    menu_used?: number;
    menu_remaining?: number;
    orders_pending?: number;
    orders_remaining?: number;
    period_end?: string | null;
  };
  balance: number;
  checkout_quota: number | null;
  spend_today: number;
  spend_cap: number;
  bonus_per_paid_order?: number;
  merchants: KopsuShopMerchant[];
}

export interface KopsuAccountVoucherSummary {
  name: string;
  valid_until: string | null;
}

export interface KopsuAccount {
  id: string;
  merchant: string;
  name: string;
  taken_at: string;
  busy: boolean;
  vouchers_available: number | null;
  vouchers: KopsuAccountVoucherSummary[];
}

export interface KopsuAccountsListResponse {
  total: number;
  accounts: KopsuAccount[];
}

export interface KopsuAccountJob {
  id: string;
  merchant: string;
  status: "processing" | "done" | "failed";
  price: number;
  accounts: KopsuAccount[];
  error: KopsuApiError | null;
  created_at: string;
}

export interface KopsuAccountVoucher {
  id: string | null;
  name: string;
  valid_until: string | null;
  usable: boolean;
}

export interface KopsuAccountVouchersResponse {
  account_id: string;
  merchant: string;
  vouchers: KopsuAccountVoucher[];
}

export interface KopsuQuoteVoucher {
  id: string;
  name: string;
  discount: number;
  usable: boolean;
}

export interface KopsuQuoteResponse {
  merchant: string;
  outlet_id: string;
  account_id?: string | null;
  subtotal?: number | null;
  discount?: number | null;
  total?: number | null;
  voucher?: string | null;
  voucher_applies?: boolean | null;
  pay_with?: PayWithMethod[];
  packaging?: {
    available: boolean | null;
    price: number;
    title: string;
    selected: boolean;
  };
  points?: {
    balance: number;
    used: number;
  };
  pickup?: {
    zone: string;
    now: string;
    pickup_time: string | null;
  };
  vouchers?: KopsuQuoteVoucher[];
  outlet_warning?: string | null;
}
