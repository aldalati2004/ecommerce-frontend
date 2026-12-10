import type { Address, PaymentMethod, ShippingMethod } from "./types";

export type Invoice = { id: number; invoice_number: string; issued_at: string };
type OrderItem = {
  id: number; product_variant_id?: number | null; product_name: string | null; sku: string; quantity: number;
  unit_price_local: string | number | null; unit_price: string | number;
};

export type CustomerOrder = {
  id: number; status: string; currency_code: string; total: string | number; total_local: string | number | null; created_at: string;
  shipping_cost_local: string | number | null; shipping_cost: string | number;
  sale_order_items: OrderItem[];
  payment: {
    status: string; payment_method_name: string | null; payment_method_code: string | null; payment_method: PaymentMethod | null;
  } | null;
  invoice: Invoice | null;
  shipping_method: ShippingMethod | null;
  address: Address | null;
};

export type ShamCashState = {
  amount: string; currency_code: string; qr_image_url: string | null; transfer_reference: string | null;
  verification_status: string; order_status: string; invoice: Invoice | null;
  review: {
    required_amount: string; required_currency: string; received_amount: string; received_currency: string;
    shortfall: string | null; message: string;
  } | null;
};
