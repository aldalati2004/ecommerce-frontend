import type { Address, PaymentMethod, ShippingMethod } from "./types";

export type Invoice = { id: number; invoice_number: string; issued_at: string };
export type OrderItem = {
  id: number; product_variant_id?: number | null; product_name: string | null; sku: string; quantity: number;
  unit_price_local: string | number | null; unit_price: string | number;
};
export type OrderReturn = {
  id: number; sale_order_item_id: number; quantity: number; reason: string; status: string;
  refunded_at?: string | null;
  refund_amount: string | null; currency_code: string | null; refund_reference: string | null; review_note: string | null;
};
export type Shipment = {
  out_for_delivery_at?: string | null;
  status: string; carrier: string | null; tracking_number: string | null; estimated_delivery_date: string | null;
};

export type CustomerOrder = {
  id: number; status: string; currency_code: string; total: string | number; total_local: string | number | null; created_at: string;
  shipping_cost_local: string | number | null; shipping_cost: string | number;
  sale_order_items: OrderItem[];
  payment: {
    transfer_reference?: string | null; merchant_reference?: string | null;
    amount?: string | number | null; currency_code?: string | null;
    status: string; payment_method_name: string | null; payment_method_code: string | null; payment_method: PaymentMethod | null;
  } | null;
  invoice: Invoice | null;
  shipping_method: ShippingMethod | null;
  address: Address | null;
  shipment?: Shipment | null;
  shipment_status?: string;
  can_cancel?: boolean;
  can_return?: boolean;
  returns?: OrderReturn[];
};

export type ShamCashState = {
  order_id: number; merchant_reference: string | null;
  amount: string; currency_code: string; qr_image_url: string | null; transfer_reference: string | null;
  verification_status: string; order_status: string; invoice: Invoice | null;
  review: {
    reason: string; required_amount: string; required_currency: string; received_amount: string; received_currency: string;
    shortfall: string | null; message: string;
  } | null;
};
