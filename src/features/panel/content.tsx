import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { laravel, LaravelError, type ShopScope } from "@/shared/api/laravel";
import { BranchForm, PaymentForm, ShipmentForm } from "./forms";
import { amount, date, Pages, Status, Table } from "./display";
import { panelHref, type Branch, type Inventory, type Invoice, type Manager, type Order, type Page, type Payment, type Product, type Section, type Staff } from "./types";

type Context = {
  token: string; scope: ShopScope; branch: Branch; manager: Manager; page: number; record?: number;
};

function read<T>(path: string, { token, scope }: Context) {
  return laravel<T>(path, { token, scope });
}

function list<T>(path: string, context: Context) {
  return read<Page<T>>(`${path}?page=${context.page}`, context);
}

function orderLink(branch: string, id: number, label: ReactNode = <bdi>#{id}</bdi>) {
  return <Link className="text-link" href={panelHref(branch, "orders", 1, id)}>{label}</Link>;
}

function OrderTable({ result, branch, title }: { result: Page<Order>; branch: string; title: string }) {
  return (
    <Table title={title} headings={["الطلب", "الزبون", "تاريخ الطلب", "الإجمالي", "الحالة"]} empty={!result.data.length}>
      {result.data.map((order) => <tr key={order.id}>
        <td>{orderLink(branch, order.id)}</td>
        <td>{order.user ? `${order.user.f_name} ${order.user.l_name}` : "—"}</td>
        <td>{date(order.created_at)}</td>
        <td>{amount(order.total_local ?? order.total, order.currency_code)}</td>
        <td><Status value={order.status} /></td>
      </tr>)}
    </Table>
  );
}

async function overview(context: Context) {
  const permissions = context.manager.permissions;
  const endpoints = [
    { title: "الطلبات", permission: "view saleOrder", path: "saleOrder", section: "orders" },
    { title: "المدفوعات", permission: "view payment", path: "payments", section: "payments" },
    { title: "الفواتير", permission: "view invoices", path: "Admininvoices", section: "invoices" },
  ] as const;
  const metrics = await Promise.all(endpoints.filter(({ permission }) => permissions.includes(permission))
    .map(async (item) => ({ ...item, result: await list<Order>(item.path, { ...context, page: 1 }) })));
  const orders = metrics.find((item) => item.section === "orders")?.result;

  return (
    <>
      {metrics.length > 0 && <div className="panel-metrics">{metrics.map(({ title, section, result }) => (
        <Link key={section} className="panel-card panel-metric" href={panelHref(context.branch.slug, section)}>
          <span>{title}</span><strong>{result.meta?.total ?? result.total ?? 0}</strong>
        </Link>
      ))}</div>}
      {orders && <OrderTable result={{ ...orders, data: orders.data.slice(0, 5) }} branch={context.branch.slug} title="آخر الطلبات" />}
    </>
  );
}

async function orders(context: Context) {
  const { branch, record, manager } = context;
  if (!record) {
    const result = await list<Order>("saleOrder", context);
    return <><OrderTable result={result} branch={branch.slug} title="سجل الطلبات" /><Pages result={result} branch={branch.slug} section="orders" /></>;
  }
  const order = await read<Order>(`saleOrder/${record}`, context);
  const items = order.sale_order_items ?? [];
  const shipment = order.shipment;
  return (
    <>
      <Link className="text-link" href={panelHref(branch.slug, "orders")}>رجوع للطلبات</Link>
      <section className="panel-card">
        <h2>طلب <bdi>#{order.id}</bdi></h2>
        <dl className="panel-details">
          <div><dt>حالة الطلب</dt><dd><Status value={order.status} /></dd></div>
          <div><dt>الإجمالي</dt><dd>{amount(order.total_local ?? order.total, order.currency_code)}</dd></div>
          <div><dt>تاريخ الطلب</dt><dd>{date(order.created_at)}</dd></div>
          <div><dt>الشحن</dt><dd><Status value={order.shipment_status ?? "unstarted"} /></dd></div>
          {shipment?.carrier && <div><dt>شركة الشحن</dt><dd>{shipment.carrier}</dd></div>}
          {shipment?.tracking_number && <div><dt>رقم التتبع</dt><dd><bdi>{shipment.tracking_number}</bdi></dd></div>}
        </dl>
        {order.payment && manager.permissions.includes("view payment") && <Link className="text-link" href={panelHref(branch.slug, "payments", 1, order.payment.id)}>عرض الدفعة</Link>}
      </section>
      <Table title="أصناف الطلب" headings={["المنتج", "الكمية", "سعر القطعة وقت الشراء"]} empty={!items.length}>
        {items.map((item) => <tr key={item.id}><td>{item.product_name ?? item.sku}</td><td>{item.quantity}</td>
          <td>{item.unit_price_local === null && order.currency_code !== "USD" ? "—" : amount(item.unit_price_local ?? item.unit_price, order.currency_code)}</td></tr>)}
      </Table>
      {order.can_ship && manager.permissions.includes("update saleOrder") && (
        <section className="panel-card"><ShipmentForm key={`${order.id}-${order.shipment_status}`} branch={branch.slug} id={order.id} status={order.shipment_status ?? "unstarted"} shipment={shipment} /></section>
      )}
    </>
  );
}

function paymentLabel(payment: Payment) {
  if (payment.payment_method.code === "sham_cash") return "شام كاش";
  if (payment.payment_method.code === "cash") return "دفع مباشر";
  return payment.payment_method.name ?? "—";
}

async function payments(context: Context) {
  const { branch, record, manager } = context;
  if (!record) {
    const result = await list<Payment>("payments", context);
    return <>
      <Table title="سجل الدفعات" headings={["الدفعة", "الطلب", "طريقة الدفع", "المبلغ", "الحالة", "تاريخ التحصيل"]} empty={!result.data.length}>
        {result.data.map((payment) => <tr key={payment.id}>
          <td><Link className="text-link" href={panelHref(branch.slug, "payments", 1, payment.id)}><bdi>#{payment.id}</bdi></Link></td>
          <td>{manager.permissions.includes("view saleOrder") ? orderLink(branch.slug, payment.sale_order_id) : <bdi>#{payment.sale_order_id}</bdi>}</td>
          <td>{paymentLabel(payment)}</td><td>{amount(payment.amount, payment.currency_code)}</td>
          <td><Status value={payment.verification_status ?? payment.status} /></td><td>{date(payment.paid_at)}</td>
        </tr>)}
      </Table>
      <Pages result={result} branch={branch.slug} section="payments" />
    </>;
  }
  const payment = await read<Payment>(`payments/${record}`, context);
  const review = payment.review;
  const canConfirm = manager.permissions.includes("confirm payment") && ["pending", "failed"].includes(payment.status)
    && payment.sale_order?.status === "pending"
    && (payment.payment_method.code === "cash" || (payment.payment_method.code === "sham_cash" && payment.transfer_reference));
  return (
    <>
      <Link className="text-link" href={panelHref(branch.slug, "payments")}>رجوع للدفعات</Link>
      <section className="panel-card">
        <h2>دفعة <bdi>#{payment.id}</bdi></h2>
        <dl className="panel-details">
          <div><dt>طريقة الدفع</dt><dd>{paymentLabel(payment)}</dd></div>
          <div><dt>المبلغ المطلوب</dt><dd>{amount(payment.required_amount ?? payment.amount, payment.required_currency ?? payment.currency_code)}</dd></div>
          <div><dt>الحالة</dt><dd><Status value={payment.verification_status ?? payment.status} /></dd></div>
          <div><dt>رقم الحوالة</dt><dd><bdi>{payment.transfer_reference ?? "—"}</bdi></dd></div>
          <div><dt>تاريخ التحصيل</dt><dd>{date(payment.paid_at)}</dd></div>
          {payment.exchange_rate !== null && <div><dt>سعر الصرف وقت الطلب</dt><dd><bdi>{payment.exchange_rate}</bdi></dd></div>}
        </dl>
        {review && <p className="notice error">{review.message} · المستلم {amount(review.received_amount, review.received_currency)}
          {review.shortfall !== null && <> · الفرق {amount(review.shortfall, review.required_currency)}</>}
        </p>}
        {manager.permissions.includes("view saleOrder") && orderLink(branch.slug, payment.sale_order_id, "عرض الطلب")}
      </section>
      {canConfirm && <section className="panel-card"><PaymentForm branch={branch.slug} payment={payment} /></section>}
    </>
  );
}

async function invoices(context: Context) {
  const result = await list<Invoice>("Admininvoices", context);
  return <>
    <Table title="الفواتير الصادرة" headings={["رقم الفاتورة", "الطلب", "تاريخ الإصدار"]} empty={!result.data.length}>
      {result.data.map((invoice) => <tr key={invoice.id}><td><bdi>{invoice.invoice_number}</bdi></td>
        <td>{context.manager.permissions.includes("view saleOrder") ? orderLink(context.branch.slug, invoice.sale_order_id) : <bdi>#{invoice.sale_order_id}</bdi>}</td>
        <td>{date(invoice.issued_at)}</td></tr>)}
    </Table>
    <Pages result={result} branch={context.branch.slug} section="invoices" />
  </>;
}

async function products(context: Context) {
  const result = await list<Product>("Product", context);
  return <>
    <Table title="كتالوج المتجر" headings={["اسم المنتج", "الفئة", "العلامة التجارية", "الحالة"]} empty={!result.data.length}>
      {result.data.map((item) => <tr key={item["product id"]}><td>{item.name}</td><td>{item.category?.name ?? "—"}</td>
        <td>{item.brand?.name ?? "—"}</td><td><Status value={item.is_active ? "active" : "inactive"} /></td></tr>)}
    </Table>
    <Pages result={result} branch={context.branch.slug} section="products" />
  </>;
}

async function inventory(context: Context) {
  const result = await list<Inventory>("Admininventory", context);
  return <>
    <Table title="مخزون الفرع" headings={["المنتج", "رمز الصنف", "الكمية"]} empty={!result.data.length}>
      {result.data.map((item) => <tr key={item.id}><td>{item.productvariant?.product?.name ?? "—"}</td>
        <td><bdi>{item.productvariant?.sku ?? "—"}</bdi></td><td>{item.quantity}</td></tr>)}
    </Table>
    <Pages result={result} branch={context.branch.slug} section="inventory" />
  </>;
}

const staffRoles: Record<string, string> = { branch_manager: "مدير الفرع", branch_accountant: "محاسب الفرع", store_staff: "كاشير" };

async function team(context: Context) {
  const { staff } = await read<{ staff: Staff[] }>(`admin/stores/${context.manager.store.id}/staff`, context);
  return <>
    <section className="panel-card"><BranchForm /></section>
    <Table title="فريق المتجر" headings={["الاسم", "البريد الإلكتروني", "الفرع", "الدور"]} empty={!staff.length}>
      {staff.map((member) => <tr key={member.id}><td>{member.f_name} {member.l_name}</td><td><bdi>{member.email}</bdi></td>
        <td>{context.manager.branches.find((branch) => branch.id === member.branch_id)?.name ?? "—"}</td>
        <td>{staffRoles[member.role] ?? member.role}</td></tr>)}
    </Table>
  </>;
}

const content = { overview, orders, payments, invoices, products, inventory, team };

export async function PanelContent({ section, context }: { section: Section; context: Context }) {
  try {
    return await content[section](context);
  } catch (error) {
    if (error instanceof LaravelError && error.status === 404) notFound();
    return <p className="panel-card notice error" role="alert">تعذّر تحميل بيانات هالقسم. حدّث الصفحة وجرّب مرة تانية.</p>;
  }
}
