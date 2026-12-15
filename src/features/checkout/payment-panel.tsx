import Link from "next/link";
import { accountHref, customerShopHref } from "@/features/account/navigation";
import { ConfirmAccountAction } from "@/features/account/forms";
import { chooseCashForOrder } from "./actions";
import { missingCashAmount } from "./order-eligibility";
import { statusText } from "@/features/account/order-state";
import { AccountRetry } from "@/features/account/retry";
import type { ShopScope } from "@/shared/api/laravel";
import { displayDate, latinDigits, type ShopLocale } from "@/shared/i18n/locale";
import { checkoutCopy, moneyLabel } from "./copy";
import { OrderControls } from "./order-controls";
import type { CustomerOrder, ShamCashState } from "./order-types";
import { PaymentRefresh, ReceivingQr, TransferAmount, TransferForm } from "./payment-controls";
import { confirmedAmount, paymentName, paymentRevision, paymentView } from "./payment-state";

export function PaymentPanel({ order, transfer, scope, locale, cashId }: {
  cashId?: number;
  order: CustomerOrder; transfer: ShamCashState | null; scope: ShopScope; locale: ShopLocale;
}) {
  const ar = locale === "ar";
  const copy = checkoutCopy(locale);
  const { payment } = order;
  const { state, method, complete, correct, poll, cancelled } = paymentView(order.status, payment, transfer);
  const sham = method === "sham_cash";
  const review = transfer?.review;
  const invoice = order.invoice ?? transfer?.invoice;
  const paid = confirmedAmount(payment);
  const missingAmount = cashId ? missingCashAmount(order) : null;
  const cashDue = method === "cash" && poll;
  const qrSrc = transfer?.qr_image_url ? customerShopHref(scope, "/orders/" + order.id + "/qr") : null;
  const props = { scope, orderId: order.id, locale };
  const revision = paymentRevision(order, transfer);

  return <section className="checkout-card order-payment" aria-labelledby="payment-status-heading" id="payment">
    <header className="payment-heading">
      <h2 id="payment-status-heading">{missingAmount ? copy.payment : paymentName(payment, locale)}</h2>
      <span data-payment-status aria-live="polite" className="account-order-status" data-status={state}>
        {statusText(state, locale)}
      </span>
    </header>
    <dl className="receipt-metadata payment-finances">
      <div><dt>{ar ? "تاريخ الطلب" : "Order date"}</dt><dd><time dateTime={order.created_at}>{displayDate(order.created_at, locale)}</time></dd></div>
      <div><dt>{copy.total}</dt><dd><bdi dir="ltr">{moneyLabel(order.total_local ?? order.total, order.total_local == null ? "USD" : order.currency_code)}</bdi></dd></div>
      {paid != null && payment?.currency_code && <div><dt>{ar ? "المدفوع المؤكد" : "Confirmed paid"}</dt>
        <dd data-confirmed><bdi dir="ltr">{moneyLabel(paid, payment.currency_code)}</bdi></dd></div>}
      {order.status === "confirmed" && <div><dt>{copy.orderStatus}</dt><dd>{statusText(order.status, locale)}</dd></div>}
      {transfer?.transfer_reference && <div><dt>{copy.reference}</dt><dd><bdi dir="ltr">{latinDigits(transfer.transfer_reference)}</bdi></dd></div>}
    </dl>
    {sham && !transfer && <><p className="notice error" role="alert">{copy.loadError}</p><AccountRetry locale={locale} /></>}
    {cashDue && <>
      {payment?.amount != null && payment.currency_code && <div className="transfer-amount">
        <div>{copy.amountDue}<strong><bdi dir="ltr">{moneyLabel(payment.amount, payment.currency_code)}</bdi></strong></div>
      </div>}
      <p className="payment-note">{ar ? "ادفع المبلغ لموظف التحصيل واذكر رقم الطلب. تظهر الفاتورة هنا بعد أن يؤكد الموظف استلام المبلغ كاملاً."
        : "Give the order number to the cashier and pay the amount shown. Your invoice appears here once staff confirm the full collection."}</p>
    </>}
    {complete && transfer && <>
      <TransferAmount amount={transfer.amount} currency={transfer.currency_code} locale={locale} />
      <div className="payment-guide">
        <ReceivingQr src={qrSrc} locale={locale} />
        <div>
          <h3>{ar ? "خطوات التحويل" : "How to pay"}</h3>
          <ol>
            <li>{ar ? "افتح تطبيق شام كاش وامسح الباركود." : "Open Sham Cash and scan the QR code."}</li>
            <li>{ar ? "تحقّق من المستلم وحوّل المبلغ الظاهر بنفس العملة." : "Check the recipient and send the exact amount in the currency shown."}</li>
            <li>{ar ? "أدخل رقم الحوالة أدناه وأرسله للتحقق." : "Enter the transfer reference below and submit it for verification."}</li>
          </ol>
        </div>
      </div>
      <TransferForm {...props} />
    </>}
    {state === "awaiting_verification" && <p className="payment-note" role="status">{copy.reviewing} {ar
      ? "الحوالة قيد التحقق. لا تحوّل المبلغ مرة أخرى." : "Verification is in progress. Do not transfer again."}</p>}
    {correct && transfer?.transfer_reference && <details className="payment-correction">
      <summary>{ar ? "تصحيح رقم الحوالة" : "Correct transfer reference"}</summary>
      <p className="muted">{ar ? "أرسل رقماً جديداً فقط إذا أخطأت في كتابة الرقم السابق. سيحلّ الرقم الجديد محلّه."
        : "Only correct a typing mistake. The new reference will replace your previous one."}</p>
      <TransferForm {...props} previous={transfer.transfer_reference} />
    </details>}
    {review && !cancelled && <div className="notice error transfer-review" role="status">
      <strong>{latinDigits(review.message)}</strong>
      <dl className="receipt-metadata">
        <div><dt>{copy.amountDue}</dt><dd><bdi dir="ltr">{moneyLabel(review.required_amount, review.required_currency)}</bdi></dd></div>
        <div><dt>{copy.received}</dt><dd><bdi dir="ltr">{moneyLabel(review.received_amount, review.received_currency)}</bdi></dd></div>
        {review.shortfall != null && <div><dt>{copy.shortfall}</dt><dd data-shortfall><bdi dir="ltr">{moneyLabel(review.shortfall, review.required_currency)}</bdi></dd></div>}
      </dl>
      <p>{ar ? "لم يُؤكّد الدفع. راجع المتجر برقم الطلب والحوالة قبل أي تحويل إضافي."
        : "Payment is not confirmed. Contact the store with your order and reference before making another transfer."}</p>
    </div>}
    {cancelled && <p className="payment-note">{ar ? "أُلغي هذا الطلب. لا ترسل أي دفعة." : "This order was cancelled. Do not send payment."}</p>}
    {state === "paid" && <p className="payment-note success">{ar ? "تم تأكيد الدفع." : "Payment confirmed."}</p>}
    {sham && !cancelled && state === "awaiting_payment" && !complete && <p role="alert">{copy.paymentError}</p>}
    {cashId && missingAmount && <ConfirmAccountAction locale={locale}
      action={chooseCashForOrder.bind(null, scope, order.id, cashId, missingAmount)}
      label={ar ? "اختيار الدفع نقداً" : "Choose cash payment"}
      message={ar ? "سيبقى الطلب بانتظار التحصيل حتى يؤكد الموظف استلام المبلغ."
        : "Your order will await collection until staff confirm receipt of the amount."} />}
    <div className="payment-actions">
      {invoice && <Link className="button primary" href={customerShopHref(scope, "/invoices/" + invoice.id)}>{copy.invoice} · <bdi>{latinDigits(invoice.invoice_number)}</bdi></Link>}
      {(!sham || transfer) && <PaymentRefresh key={revision} {...props} sham={sham} poll={poll} revision={revision} />}
      <Link className="text-link" href={accountHref(scope, "payments")}>{ar ? "سجل الدفعات" : "Payment history"}</Link>
    </div>
    <OrderControls key={JSON.stringify([order.can_cancel, order.can_return, order.returns?.length])} order={order} scope={scope} locale={locale} />
  </section>;
}
