import { getField, type Operation, type Option, type Row } from "./operations-model";

export const labels: Record<string, string> = {
  user: "زبون", admin: "مدير المتجر", super_admin: "السوبر أدمن",
  branch_manager: "مدير الفرع", branch_accountant: "المحاسب", store_staff: "الكاشير",
};

const shipmentOptions: Record<string, Option[]> = {
  unstarted: [["ready", "جاهز للشحن"]],
  ready: [["ready", "جاهز للشحن"], ["shipped", "تم الشحن"]],
  shipped: [["shipped", "تم الشحن"], ["out_for_delivery", "خرج للتسليم"], ["delivered", "تم التسليم"]],
  out_for_delivery: [["out_for_delivery", "خرج للتسليم"], ["delivered", "تم التسليم"]],
};

export function fieldsFor(module: string, row: Row, columns: readonly Option[]) {
  let detailColumns = columns;
  let record = row;
  if (module === "orders") {
    detailColumns = [...columns, ["shipping_cost_local", "تكلفة الشحن"], ["shipment_status", "الشحن"],
      ["shipment.carrier", "شركة الشحن"], ["shipment.tracking_number", "رقم التتبع"], ["shipment.estimated_delivery_date", "موعد التسليم"]];
    record = { ...row, total_local: row.total_local ?? row.total, shipping_cost_local: row.shipping_cost_local ?? row.shipping_cost,
      customer_name: [getField(row, "user.f_name"), getField(row, "user.l_name")].filter(Boolean).join(" ") || undefined };
  }
  if (module === "payments") {
    detailColumns = [...columns, ["required_amount", "المبلغ المطلوب"], ["required_currency", "العملة المطلوبة"],
      ["transfer_reference", "رقم الحوالة"], ["review.received_amount", "المبلغ المستلم"], ["review.received_currency", "العملة المستلمة"],
      ["review.shortfall", "الفرق"], ["review.message", "نتيجة التحقق"], ["exchange_rate", "سعر الصرف وقت الطلب"], ["paid_at", "وقت التحصيل"]];
    record = { ...row, required_amount: row.required_amount ?? row.amount, required_currency: row.required_currency ?? row.currency_code };
  }
  if (module === "products") detailColumns = [...columns, ["description", "الوصف"], ["category_id", "رقم الفئة"], ["brand_id", "رقم العلامة"]];
  if (module === "inventory") record = { ...row, product_variant_id: row.product_variant_id ?? getField(row, "productvariant.product_variant_id") };
  if (module === "users" && typeof row["full name"] === "string") {
    const [first, ...rest] = row["full name"].split(" ");
    record = { ...row, f_name: row.f_name ?? first, l_name: row.l_name ?? rest.join(" ") };
  }
  if (module === "invoices") detailColumns = [...columns, ["sale_order.status", "حالة الطلب"], ["sale_order.total_local", "الإجمالي"], ["sale_order.currency_code", "العملة"]];
  if (module === "currencies") detailColumns = [...columns, ["name", "الاسم بالإنجليزي"], ["symbol", "الرمز"], ["decimal_places", "الخانات العشرية"], ["is_base", "العملة الأساسية"]];

  return {
    record, columns: detailColumns,
    action(key: string, operation: Operation) {
      if (module === "methods" && key === "qr" && row.code !== "sham_cash") return null;
      if (module === "orders" && key === "cancel" && !row.can_cancel) return null;
      if (module === "orders" && key === "shipment") {
        const status = String(row.shipment_status ?? "unstarted");
        const options = shipmentOptions[status];
        if (!row.can_ship || !options) return null;
        const shipment = row.shipment as Row | null;
        return {
          operation: { ...operation, fields: operation.fields?.map((field) => field.key === "status" ? { ...field, options } : field) },
          defaults: { ...shipment, status: options.find(([value]) => value === status)?.[0] ?? options[0][0] },
        };
      }
      if (module === "payments" && key === "confirm") {
        const method = getField(row, "payment_method.code") ?? getField(row, "payment_method.name");
        const shamCash = method === "sham_cash";
        const cash = typeof method === "string" && method.toLowerCase() === "cash";
        const pending = ["pending", "failed"].includes(String(row.status));
        if (!pending || getField(row, "sale_order.status") !== "pending" || (!cash && !(shamCash && row.transfer_reference))) return null;
        return {
          operation: { ...operation, fields: operation.fields?.flatMap((field) => field.key === "transfer_reference"
            ? shamCash ? [{ ...field, required: true }] : []
            : field.key === "currency_code"
              ? [{ ...field, type: "select", options: Array.from(new Set(["USD", "SYP", String(row.currency_code)])).map((code): Option => [code, code]) }]
              : [field]) },
          defaults: { transfer_reference: row.transfer_reference },
        };
      }
      if ((module === "notifications" || module === "platform-notifications") && row.read_at) return null;
      if (module === "currencies" && key === "remove" && row.is_base) return null;
      if (module === "users" && key === "remove" && Array.isArray(row.roles) &&
        row.roles.some((role) => ["admin", "super_admin"].includes(role?.name))) return null;
      return { operation, defaults: record };
    },
  };
}
