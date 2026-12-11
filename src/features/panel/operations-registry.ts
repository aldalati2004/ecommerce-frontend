import "server-only";
import type { Field, Module, Operation, Option } from "./operations-model";

const field = (key: string, label: string, type = "text", required = false): Field => ({ key, label, type, required });
const name = field("name", "الاسم", "text", true);
const description = { ...field("description", "الوصف", "textarea"), nullable: true };
const active = field("is_active", "نشط", "boolean");
const quantity = field("quantity", "الكمية", "integer", true);
const variant = field("product_variant_id", "رقم الصنف", "integer", true);
const product = field("product_id", "رقم المنتج", "integer", true);
const search: Option = ["search", "بحث"];
const statuses: Option = ["status", "الحالة"];
const created: Option = ["-created_at", "الأحدث أولاً"];
const byName: Option = ["name", "الاسم"];
const identity = [field("f_name", "الاسم الأول", "text", true), field("l_name", "الكنية", "text", true), field("email", "البريد الإلكتروني", "email", true)];
const password = [
  { ...field("password", "كلمة المرور", "password", true), optionalOnEdit: true },
  { ...field("password_confirmation", "تأكيد كلمة المرور", "password", true), optionalOnEdit: true },
];
const branchRoles: Option[] = [["branch_manager", "مدير الفرع"], ["branch_accountant", "المحاسب"], ["store_staff", "الكاشير"]];
const staffFields = [field("branch_id", "الفرع", "branch", true), { ...field("role", "الدور", "select", true), options: branchRoles }];
const addressFields = [field("address_line", "العنوان", "text", true), field("city", "المدينة", "text", true), field("country", "البلد", "text", true), field("postal_code", "الرمز البريدي", "text", true)];

function crud(paths: { create: string; update: string; remove?: string }, permissions: readonly [string, string, string?], fields: Field[]): Record<string, Operation> {
  return {
    create: { label: "إضافة", method: "POST", path: paths.create, permission: permissions[0], fields: fields.filter(({ editOnly }) => !editOnly) },
    update: { label: "حفظ التعديلات", method: "PUT", path: paths.update, permission: permissions[1], fields, record: true },
    ...(paths.remove ? { remove: { label: "حذف", method: "DELETE", path: paths.remove, permission: permissions[2], record: true, confirm: true } } : {}),
  };
}

const standard = (path: string) => ({ create: path, update: path + "/:id", remove: path + "/:id" });
const names = (noun: string, create = "create"): [string, string, string] => [create + " " + noun, "update " + noun, "delete " + noun];
const catalog = "الكتالوج والمخزون";
const fulfillment = "الطلبات والتحصيل";
const settings = "الإعدادات";
const people = "الحسابات والفروع";
export const productDetailUnits = new Set(["images", "specifications", "variant-specs"]);

export const modules: Record<string, Module> = {
  products: { title: "المنتجات", group: catalog, scope: "store", permission: "view products", list: "Product", show: "Product/:id", id: "product id",
    columns: [["name", "المنتج"], ["category.name", "الفئة"], ["brand.name", "العلامة التجارية"], ["is_active", "نشط"]],
    filters: [search, ["category_id", "الفئة"], ["brand_id", "العلامة"], ["is_active", "نشط (0 أو 1)"]], sorts: [byName, created],
    actions: crud(standard("Product"), names("products"), [name, field("category_id", "رقم الفئة", "integer", true), field("brand_id", "رقم العلامة التجارية", "integer", true), field("description", "الوصف", "textarea"), active]) },
  categories: { title: "التصنيفات", group: catalog, scope: "store", permission: "view categories", list: "indexCategory", show: "showCategory/:id",
    columns: [["name", "التصنيف"], ["is_active", "نشط"]], filters: [search, ["is_active", "نشط (0 أو 1)"]], sorts: [byName, created],
    actions: crud({ create: "storeCategory", update: "updateCategory/:id", remove: "destroyCategoyr/:id" }, names("categories"), [name, description, { ...active, editOnly: true }]) },
  brands: { title: "العلامات التجارية", group: catalog, scope: "store", permission: "view brands", list: "indexBrand", show: "showBrand/:id",
    columns: [["name", "العلامة التجارية"], ["description", "الوصف"], ["is_active", "نشط"]], filters: [search, ["is_active", "نشط (0 أو 1)"]], sorts: [byName, created],
    actions: crud({ create: "storeBrand", update: "updateBrand/:id", remove: "destroyBrand/:id" }, names("brands"), [name, { ...description, nullable: false }]) },
  variants: { title: "أصناف المنتجات", group: catalog, scope: "store", permission: "view variantProducts", list: "showVariant", show: "showVariant/:id",
    columns: [["sku", "رمز الصنف"], ["product.name", "المنتج"], ["price", "السعر الأساسي USD"]],
    filters: [search, ["product_id", "رقم المنتج"], ["price_min", "السعر الأدنى"], ["price_max", "السعر الأعلى"]], sorts: [["price", "الأقل سعراً"], ["-price", "الأعلى سعراً"]],
    actions: crud({ create: "storevariant", update: "updateVariant/:id", remove: "deletevariant/:id" }, names("variantProducts", "add"),
      [product, field("sku", "رمز الصنف", "text", true), field("price", "السعر الأساسي بالدولار", "decimal", true)]) },
  images: { title: "صور المنتجات", group: catalog, scope: "store", permission: "view products", list: "productsImagePublic",
    columns: [["product.name", "المنتج"], ["path", "الصورة"], ["is_primary", "رئيسية"]],
    actions: crud({ create: "addimage", update: "updateimage/:id", remove: "deleteimage/:id" }, ["add images", "update images", "delete images"],
      [product, { ...field("image", "ملف الصورة", "file", true), optionalOnEdit: true }, field("is_primary", "الصورة الرئيسية", "boolean")]) },
  specifications: { title: "المواصفات", group: catalog, scope: "store", permission: "view specification", list: "AdminSpecification", show: "AdminSpecification/:id",
    columns: [["name", "المواصفة"]], filters: [search], sorts: [byName, created], actions: crud(standard("AdminSpecification"), names("specification", "add"), [name]) },
  "variant-specs": { title: "قيم المواصفات للأصناف", group: catalog, scope: "store", permission: "view variantspecification", list: "Adminvariantspecification", show: "Adminvariantspecification/:id",
    columns: [["product_variant_id", "رقم الصنف"], ["specification_id", "رقم المواصفة"], ["value", "القيمة"]],
    filters: [search, ["product_variant_id", "رقم الصنف"], ["specification_id", "رقم المواصفة"], ["value", "القيمة"]], sorts: [["value", "القيمة"]],
    actions: crud(standard("Adminvariantspecification"), names("variantspecification", "add"), [variant, field("specification_id", "رقم المواصفة", "integer", true), field("value", "القيمة", "text", true)]) },
  inventory: { title: "المخزون", group: catalog, scope: "branch", permission: "view inventories", list: "Admininventory", show: "Admininventory/:id",
    columns: [["productvariant.product.name", "المنتج"], ["productvariant.sku", "رمز الصنف"], ["quantity", "الكمية"]],
    filters: [search, ["stock_status", "حالة المخزون"], ["product_variant_id", "رقم الصنف"], ["quantity", "الكمية المخزّنة"]], sorts: [["quantity", "الأقل كمية"], ["-quantity", "الأعلى كمية"], created],
    actions: {
      ...crud({ create: "Admininventory", update: "Admininventory/:id" }, names("inventories", "add"), [variant, quantity]),
      adjust: { label: "حفظ الكمية", method: "PUT", path: "Admininventory/:id", permission: "update inventories", record: true,
        fields: [quantity, field("expected_quantity", "الكمية الحالية", "hidden", true)] },
      issue: { label: "صرف كمية من المخزون", method: "PUT", path: "Admininventory", permission: "update inventories", fields: [variant, quantity], confirm: true },
    } },
  orders: { title: "الطلبات والشحن والمرتجعات", group: fulfillment, scope: "branch", permission: "view saleOrder", staffAllowed: true,
    list: "saleOrder", show: "saleOrder/:id", columns: [["status", "حالة الطلب"], ["shipment_status", "الشحن"], ["total_local", "الإجمالي"], ["created_at", "التاريخ"]],
    filters: [search, statuses, ["fulfillment", "التجهيز"], ["user_id", "رقم الزبون"], ["shipping_method_id", "رقم طريقة الشحن"]], sorts: [created, ["status", "الحالة"]],
    actions: {
      cancel: { label: "إلغاء الطلب", method: "PATCH", path: "saleOrder/:id/cancel", permission: "update saleOrder", record: true, confirm: true },
      shipment: { label: "حفظ الشحنة", method: "PATCH", path: "saleOrder/:id/shipment", permission: "update saleOrder", record: true, staffAllowed: true,
        fields: [field("status", "حالة الشحنة", "select", true), field("carrier", "شركة الشحن"), field("tracking_number", "رقم التتبع"), field("estimated_delivery_date", "موعد التسليم المتوقع", "date")] },
      "return-approved": { label: "قبول المرتجع", method: "PATCH", path: "saleOrder/:id/returns/:sub", permission: "update saleOrder", record: true, fixed: { status: "approved" } },
      "return-rejected": { label: "رفض المرتجع", method: "PATCH", path: "saleOrder/:id/returns/:sub", permission: "update saleOrder", record: true, fixed: { status: "rejected" }, fields: [field("review_note", "سبب الرفض", "textarea", true)], confirm: true },
      "return-received": { label: "تسجيل استلام المرتجع", method: "PATCH", path: "saleOrder/:id/returns/:sub", permission: "update saleOrder", record: true, fixed: { status: "received" }, fields: [field("restock", "إرجاع الكمية للمخزون", "boolean", true)], confirm: true },
      "return-refunded": { label: "تسجيل المبلغ المسترد", method: "PATCH", path: "saleOrder/:id/returns/:sub", permission: "update saleOrder", record: true, fixed: { status: "refunded" },
        fields: [field("amount", "المبلغ المسترد فعلياً", "decimal", true), field("currency_code", "العملة", "text", true), field("refund_reference", "مرجع الاسترداد", "text", true)], confirm: true },
    } },
  payments: { title: "المدفوعات", group: fulfillment, scope: "branch", permission: "view payment", staffAllowed: true, list: "payments", show: "payments/:id",
    columns: [["sale_order_id", "رقم الطلب"], ["payment_method.name", "طريقة الدفع"], ["amount", "المبلغ"], ["verification_status", "التحقق"], ["created_at", "التاريخ"]],
    filters: [statuses, ["verification_status", "التحقق"], ["payment_method_id", "طريقة الدفع"], ["sale_order_id", "رقم الطلب"], ["currency_code", "العملة"]], sorts: [created, ["-paid_at", "آخر تحصيل"], ["amount", "المبلغ"]],
    actions: { confirm: { label: "تسجيل نتيجة التحقق من الدفع", method: "PATCH", path: "payments/:id/confirm", permission: "confirm payment", record: true, staffAllowed: true, confirm: true,
      fields: [field("transfer_reference", "رقم الحوالة"), field("amount", "المبلغ المستلم فعلياً", "decimal", true), field("currency_code", "العملة المستلمة", "text", true)] } } },
  invoices: { title: "الفواتير", group: fulfillment, scope: "branch", permission: "view invoices", staffAllowed: true, list: "Admininvoices", show: "Admininvoices/:id",
    columns: [["invoice_number", "رقم الفاتورة"], ["sale_order_id", "رقم الطلب"], ["issued_at", "تاريخ الإصدار"]], filters: [search, ["sale_order_id", "رقم الطلب"]], sorts: [["-issued_at", "الأحدث أولاً"]] },
  carts: { title: "سلال التسوّق", group: fulfillment, scope: "branch", permission: "view carts", list: "CartAdmin", show: "CartAdmin/:id", id: "cart_id",
    columns: [["user.id", "رقم الزبون"], ["user.f_name", "الاسم"], ["user.l_name", "الكنية"], ["user.email", "البريد"]], filters: [search, ["user_id", "رقم الزبون"]], sorts: [created, ["-updated_at", "آخر تحديث"]] },
  shipping: { title: "طرق الشحن", group: settings, scope: "store", permission: "view shippingmethod", list: "getAllShippingMethodsByAdmin", show: "getShippingMethodByAdmin/:id",
    columns: [["name", "طريقة الشحن"], ["cost", "التكلفة USD"], ["estimated_days", "الأيام المتوقعة"]], filters: [search, ["cost", "التكلفة"], ["estimated_days", "الأيام"]], sorts: [byName, ["cost", "التكلفة"]],
    actions: crud({ create: "storeShippingMByAdmin", update: "updateSHMethByAdmin/:id/admin", remove: "delShMethByAdmin/:id/admin" }, names("shippingmethod"), [name, field("cost", "التكلفة بالدولار", "decimal", true), field("estimated_days", "الأيام المتوقعة", "integer", true)]) },
  methods: { title: "طرق الدفع وباركود شام كاش", group: settings, scope: "store", permission: "view paymentMethods", list: "paymentmethod", show: "paymentmethod/:id",
    columns: [["name", "طريقة الدفع"], ["description", "الوصف"], ["code", "الرمز"], ["is_active", "نشطة"]], filters: [search, ["is_active", "نشطة (0 أو 1)"]], sorts: [byName, created],
    actions: { ...crud(standard("paymentmethod"), names("paymentMethods", "add"), [name, description, active]),
      qr: { label: "رفع باركود استلام شام كاش", method: "POST", path: "admin/payment-methods/sham-cash/qr", permission: "update paymentMethods", confirm: true, record: true, fields: [field("qr_image", "صورة باركود الاستلام", "file", true)] } } },
  currencies: { title: "العملات وأسعار الصرف", group: settings, scope: "store", permission: "view currencies", list: "Admincurrencies", show: "Admincurrencies/:id",
    columns: [["code", "العملة"], ["name_ar", "الاسم"], ["rate", "سعر الصرف"], ["is_active", "نشطة"]],
    actions: crud(standard("Admincurrencies"), ["manage currencies", "manage currencies", "manage currencies"],
      [field("code", "رمز العملة", "text", true), name, { ...field("name_ar", "الاسم بالعربي"), nullable: true }, { ...field("symbol", "الرمز"), nullable: true }, field("decimal_places", "الخانات العشرية", "integer"), field("rate", "سعر الصرف", "decimal", true), active]) },
  visa: { title: "اختبار Visa", group: settings, scope: "store", permission: "confirm payment",
    actions: { simulate: { label: "تشغيل محاكاة Visa", method: "POST", path: "admin/payment-sandbox/visa", permission: "confirm payment", result: true,
      fields: [{ ...field("scenario", "نتيجة المحاكاة", "select", true), options: [["success", "نجاح"], ["failure", "فشل"]] }] } } },
  users: { title: "حسابات المستخدمين", group: people, scope: "platform", ownerOnly: true, list: "userAdmin", show: "userAdmin/:id",
    columns: [["full name", "الاسم"], ["email", "البريد الإلكتروني"], ["phone", "الهاتف"], ["roles", "الأدوار"]],
    filters: [search, ["email", "البريد"], ["role", "الدور"]], sorts: [["f_name", "الاسم"], created],
    actions: crud(standard("userAdmin"), names("users"), [...identity, field("phone", "الهاتف"), ...password]) },
  addresses: { title: "عناوين المستخدمين", group: people, scope: "platform", ownerOnly: true, list: "shAddressAdmin", show: ":id/shAddressAdmin",
    columns: [["user_id", "رقم المستخدم"], ["city", "المدينة"], ["country", "البلد"], ["address_line", "العنوان"]],
    filters: [search, ["user_id", "رقم المستخدم"], ["city", "المدينة"], ["country", "البلد"]],
    actions: {
      create: { label: "إضافة عنوان", method: "POST", path: "storeAddressAdmin/:target/address", fields: [field("target", "رقم المستخدم", "integer", true), ...addressFields] },
      update: { label: "تعديل العنوان", method: "PUT", path: "updateAdressByAdmin/:id/admin", record: true, fields: addressFields },
      remove: { label: "حذف العنوان", method: "DELETE", path: "delAdressByAdmin/:id/admin", record: true, confirm: true },
    } },
  branches: { title: "إعدادات المتجر والفروع", group: people, scope: "store", list: "stores/:store/branches",
    columns: [["name", "الفرع"], ["slug", "المعرّف"]],
    actions: {
      rename: { label: "تعديل اسم المتجر", method: "PUT", path: "admin/stores/:store", fields: [name] },
      create: { label: "إضافة فرع", method: "POST", path: "admin/stores/:store/branches", fields: [name, field("slug", "معرّف الفرع بالإنجليزي", "text", true)] },
      update: { label: "تعديل اسم الفرع", method: "PUT", path: "admin/stores/:store/branches/:id", fields: [name], record: true },
    } },
  team: { title: "الموظفون والصلاحيات", group: people, scope: "store", list: "admin/stores/:store/staff",
    columns: [["f_name", "الاسم"], ["l_name", "الكنية"], ["email", "البريد"], ["branch_id", "رقم الفرع"], ["role", "الدور"], ["permissions", "الصلاحيات"]],
    actions: {
      create: { label: "إنشاء حساب موظف", method: "POST", path: "admin/stores/:store/staff", fields: [...identity, ...staffFields, ...password] },
      attach: { label: "تعيين حساب موجود", method: "PUT", path: "admin/stores/:store/staff/:target", ownerOnly: true, fields: [field("target", "رقم المستخدم", "integer", true), ...staffFields] },
      update: { label: "تغيير الدور أو الفرع", method: "PUT", path: "admin/stores/:store/staff/:id", fields: staffFields, record: true },
      remove: { label: "إزالة صلاحية الموظف", method: "DELETE", path: "admin/stores/:store/staff/:id", ownerOnly: true, record: true, confirm: true },
    } },
  notifications: { title: "الإشعارات", group: fulfillment, scope: "branch", staffAllowed: true, list: "notifications",
    columns: [["title", "الإشعار"], ["message", "التفاصيل"], ["created_at", "الوقت"], ["read_at", "وقت القراءة"]],
    actions: {
      read: { label: "تعليم كمقروء", method: "PATCH", path: "notifications/:id/read", staffAllowed: true, record: true },
      readAll: { label: "تعليم الكل كمقروء", method: "PATCH", path: "notifications/read-all", staffAllowed: true },
    } },
  "platform-notifications": { title: "إشعارات المنصة", group: people, scope: "platform", ownerOnly: true, list: "notifications?scope=platform",
    columns: [["title", "الإشعار"], ["message", "التفاصيل"], ["created_at", "الوقت"], ["read_at", "وقت القراءة"]],
    actions: {
      read: { label: "تعليم كمقروء", method: "PATCH", path: "notifications/:id/read?scope=platform", record: true, ownerOnly: true },
      readAll: { label: "تعليم الكل كمقروء", method: "PATCH", path: "notifications/read-all?scope=platform", ownerOnly: true },
    } },
};
