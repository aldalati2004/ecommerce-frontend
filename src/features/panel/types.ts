export type Branch = { id: number; slug: string; name: string };

export type Manager = {
  user: { id: number; f_name: string; l_name: string; email: string };
  role: "admin";
  visa_sandbox?: boolean;
  permissions: string[];
  store: Branch;
  branches: Branch[];
};

export const sections = [
  { key: "overview", title: "نظرة عامة", icon: "overview", permission: null },
  { key: "orders", title: "الطلبات", icon: "orders", permission: "view saleOrder" },
  { key: "payments", title: "المدفوعات", icon: "payments", permission: "view payment" },
  { key: "invoices", title: "الفواتير", icon: "invoices", permission: "view invoices" },
  { key: "products", title: "المنتجات", icon: "products", permission: "view products" },
  { key: "inventory", title: "المخزون", icon: "inventory", permission: "view inventories" },
  { key: "team", title: "الفروع والفريق", icon: "team", permission: null },
] as const;

export type Section = (typeof sections)[number]["key"];

export function panelHref(branch: string, section: Section = "overview", page = 1, record?: number) {
  const query = new URLSearchParams({ branch });
  if (section !== "overview") query.set("section", section);
  if (page > 1) query.set("page", String(page));
  if (record) query.set("record", String(record));
  return "/panel?" + query;
}

type Money = string | number;
export type Page<T> = {
  data: T[];
  meta?: { current_page: number; last_page: number; total: number };
  current_page?: number;
  last_page?: number;
  total?: number;
};

export type Shipment = { status: string; carrier: string | null; tracking_number: string | null; estimated_delivery_date: string | null };
export type Order = {
  id: number; status: string; created_at: string; currency_code: string; total_local: Money | null; total: Money;
  user?: { f_name: string; l_name: string } | null;
  shipment?: Shipment | null;
  shipment_status?: string;
  can_ship?: boolean;
  payment?: { id: number } | null;
  sale_order_items?: { id: number; product_name: string | null; quantity: number; sku: string; unit_price_local: Money | null; unit_price: Money }[];
};
export type Review = {
  required_amount: string; required_currency: string; received_amount: string; received_currency: string;
  shortfall: string | null; message: string;
};
export type Payment = {
  id: number; sale_order_id: number; status: string; verification_status?: string; amount: Money; currency_code: string;
  created_at: string; paid_at: string | null; exchange_rate: Money | null;
  transfer_reference?: string; required_amount?: string; required_currency?: string;
  payment_method: { name: string | null; code: string | null };
  sale_order?: { status: string };
  review?: Review;
};
export type Invoice = { id: number; invoice_number: string; sale_order_id: number; issued_at: string };
export type Product = { "product id": number; name: string; is_active: boolean; category?: { name: string }; brand?: { name: string } };
export type Inventory = { id: number; quantity: number; productvariant?: { sku: string; product: { name: string } | null } };
export type Staff = { id: number; f_name: string; l_name: string; email: string; branch_id: number; role: string };
export type PanelResult = { error?: string; success?: string };
