import { displayQuantity, type ShopLocale } from "@/shared/i18n/locale";
import type { ShippingMethod } from "./types";

const copy = {
  ar: {
    title: "إتمام الشراء", back: "رجوع للسلة", orders: "طلباتي", delivery: "التوصيل", address: "عنوان التوصيل",
    addAddress: "إضافة عنوان", saveAddress: "حفظ العنوان", addressLine: "الشارع ورقم المبنى", city: "المدينة",
    country: "البلد", postalCode: "الرمز البريدي", shipping: "طريقة الشحن", choose: "اختار من القائمة",
    payment: "طريقة الدفع", cash: "الدفع كاش", sham: "شام كاش", currency: "عملة الدفع",
    shippingOptions: "خيارات الشحن", paymentOptions: "طرق الدفع", shamAfterOrder: "بعد تأكيد الطلب بيظهر الباركود والمبلغ المطلوب تحويله.",
    review: "احسب الإجمالي", confirm: "تأكيد الطلب", pending: "لحظة…", summary: "ملخّص الطلب",
    shippingCost: "تكلفة الشحن", total: "المبلغ الإجمالي", days: (n: string) => `${n} يوم`,
    noAddresses: "ضيف عنوان توصيل لتكمّل.", noShipping: "ما في طريقة شحن متاحة بهالفرع حالياً.",
    noPayments: "ما في طريقة دفع متاحة بهالفرع حالياً.",
    noCurrencies: "عملات شام كاش مو متاحة حالياً.",
    empty: "السلة فاضية. ضيف منتجات حتى تكمّل.",
    fillAddress: "عبّي كل حقول العنوان بشكل صحيح.", addressError: "تعذّر حفظ العنوان. تأكد من البيانات وحاول مرة تانية.",
    loadError: "تعذّر تحميل البيانات. جرّب تحديث الصفحة.",
    optionsError: "اختار العنوان والشحن وطريقة الدفع قبل المتابعة.",
    addressChanged: "تغيّر عنوان التوصيل منذ مراجعة الطلب. يرجى مراجعة العنوان مجدداً قبل التأكيد.",
    cartChanged: "تغيّرت محتويات السلة. راجع المنتجات وخياراتها مجدداً قبل تأكيد الطلب.",
    paymentError: "طريقة الدفع أو العملة اللي اخترتها ما عادت متاحة. جرّب اختيار تاني.",
    stockError: "السلة أو المخزون تغيّر. راجع محتويات السلة وحاول مرة تانية.",
    totalChanged: "الإجمالي تغيّر. احسبه من جديد وراجعه قبل تأكيد الطلب.",
    nonPositiveTotal: "يجب أن يكون إجمالي الطلب أكبر من صفر. راجع السلة وطريقة الشحن ثم أعد حساب الإجمالي.",
    quoteError: "تعذّر حساب الإجمالي. تأكد من الشحن ومحتويات السلة.",
    checkoutError: "تعذّر التأكد من إنشاء الطلب. راجع طلباتك قبل إعادة المحاولة.",
    orderTitle: (id: string) => `الطلب رقم ${id}`, emptyOrders: "ما عندك طلبات بهالفرع.",
    paymentStatus: "حالة الدفع", orderStatus: "حالة الطلب",
    states: {
      pending: "بانتظار الدفع", awaiting_payment: "بانتظار الدفع", failed: "الدفع لم يكتمل",
      awaiting_verification: "بانتظار التحقق", awaiting_review: "للمراجعة", underpaid: "المبلغ المحوّل أقل من المطلوب",
      paid: "مدفوع", cancelled: "ملغى", refunded: "مسترد", partially_refunded: "مسترد جزئياً",
      processing: "قيد التجهيز", shipped: "تم الشحن", delivered: "تم التسليم", returned: "مرتجع",
    },
    scan: "امسح الباركود من تطبيق شام كاش وحوّل المبلغ الظاهر بنفس العملة.",
    qr: "باركود الاستلام بشام كاش", qrUnavailable: "باركود الاستلام غير متاح. تواصل مع المتجر قبل التحويل.",
    reference: "رقم الحوالة", submitReference: "إرسال رقم الحوالة", referenceError: "تعذّر تسجيل رقم الحوالة. تأكد منه وحاول مرة تانية.",
    referenceConflict: "تغيّر رقم الحوالة أو حالة الدفع. لم يُحفظ تعديلك. راجع الرقم والحالة الحاليين قبل المحاولة مجدداً.",
    referenceUncertain: "تعذّر التأكد من حفظ رقم الحوالة. قد يكون الطلب قيد التنفيذ. سنتحقق من الرقم المحفوظ دون إعادة الإرسال.",
    checkReference: "تحقّق من الرقم المحفوظ",
    retryReference: "أعد محاولة حفظ الرقم نفسه",
    reviewReference: "راجعت الحالة الحالية",
    referenceFormat: "أدخل رقم الحوالة بالأحرف الإنكليزية والأرقام، ويمكن استخدام الشرطة أو الشرطة السفلية.",
    amountDue: "المبلغ المطلوب", received: "المبلغ المستلم", shortfall: "المبلغ الناقص", refresh: "تحديث حالة الدفع",
    cashPending: "الدفع كاش بانتظار التحصيل. الفاتورة بتظهر بعد تأكيد الدفع.",
    reviewing: "استلمنا رقم الحوالة. الفاتورة بتظهر بعد مطابقة المبلغ والعملة.",
    invoice: "الفاتورة", invoiceNumber: "رقم الفاتورة", issued: "تاريخ الإصدار", items: "المنتجات",
    unitPrice: "سعر القطعة", lineSubtotal: "المجموع الفرعي للصنف",
    lineRounding: "المجموع الفرعي لكل صنف محسوب من سعر القطعة المحفوظ. قد يؤثر تقريب تحويل العملة على الإجمالي النهائي.",
  },
  en: {
    title: "Checkout", back: "Back to cart", orders: "My orders", delivery: "Delivery", address: "Delivery address",
    addAddress: "Add an address", saveAddress: "Save address", addressLine: "Street and building number", city: "City",
    country: "Country", postalCode: "Postal code", shipping: "Shipping method", choose: "Select an option",
    payment: "Payment method", cash: "Cash payment", sham: "Sham Cash", currency: "Payment currency",
    shippingOptions: "Shipping options", paymentOptions: "Payment methods", shamAfterOrder: "The QR code and transfer amount appear after you place the order.",
    review: "Calculate total", confirm: "Place order", pending: "Please wait…", summary: "Order summary",
    shippingCost: "Shipping cost", total: "Total", days: (n: string) => n === "1" ? "1 day" : `${n} days`,
    noAddresses: "Add a delivery address to continue.", noShipping: "Shipping is currently unavailable at this branch.",
    noPayments: "Payment is currently unavailable at this branch.",
    noCurrencies: "Sham Cash currencies are currently unavailable.",
    empty: "Your cart is empty. Add products to continue.",
    fillAddress: "Complete all address fields.", addressError: "Couldn't save the address. Check your details and try again.",
    loadError: "Couldn't load the details. Refresh the page to try again.",
    optionsError: "Select an address, shipping method and payment method to continue.",
    addressChanged: "The delivery address has changed since you reviewed your order. Please review the address again before confirming.",
    cartChanged: "Your cart has changed. Review the items and their options again before confirming.",
    paymentError: "The selected payment method or currency is unavailable. Choose another option.",
    stockError: "Your cart or available stock has changed. Review your cart and try again.",
    totalChanged: "The total changed. Recalculate and review it before placing your order.",
    nonPositiveTotal: "The order total must be greater than zero. Check your cart and shipping method, then recalculate the total.",
    quoteError: "Couldn't calculate the total. Check your shipping selection and cart.",
    checkoutError: "Couldn't confirm the order. Check My orders before trying again.",
    orderTitle: (id: string) => `Order #${id}`, emptyOrders: "You have no orders at this branch.",
    paymentStatus: "Payment status", orderStatus: "Order status",
    states: {
      pending: "Awaiting payment", awaiting_payment: "Awaiting payment", failed: "Payment incomplete",
      awaiting_verification: "Awaiting verification", awaiting_review: "Under review", underpaid: "Received amount is below the required amount",
      paid: "Paid", cancelled: "Cancelled", refunded: "Refunded", partially_refunded: "Partially refunded",
      processing: "Processing", shipped: "Shipped", delivered: "Delivered", returned: "Returned",
    },
    scan: "Scan the receiving QR in Sham Cash and transfer the exact amount in the currency shown.",
    qr: "Sham Cash receiving QR", qrUnavailable: "The receiving QR is unavailable. Contact the store before transferring.",
    reference: "Transfer reference", submitReference: "Submit transfer reference", referenceError: "Couldn't save the reference. Check it and try again.",
    referenceConflict: "The transfer reference or payment status changed. Your edit was not saved. Review the current reference and status before trying again.",
    referenceUncertain: "We couldn't confirm whether the transfer reference was saved. It may still be processing. We'll check the saved reference without resending it.",
    checkReference: "Check saved reference",
    retryReference: "Retry saving this reference",
    reviewReference: "I’ve reviewed the update",
    referenceFormat: "Enter the transfer reference using letters, numbers, hyphens or underscores.",
    amountDue: "Required amount", received: "Received amount", shortfall: "Shortfall", refresh: "Refresh payment status",
    cashPending: "Cash payment is pending. Your invoice will appear once the payment is confirmed.",
    reviewing: "We received your transfer reference. Your invoice will appear once the amount and currency are verified.",
    invoice: "Invoice", invoiceNumber: "Invoice number", issued: "Issued on", items: "Items",
    unitPrice: "Unit price", lineSubtotal: "Line subtotal",
    lineRounding: "Line subtotals use the saved unit prices. Currency rounding may affect the final total.",
  },
};

export function checkoutCopy(locale: ShopLocale) { return copy[locale]; }

const shippingArabic: Readonly<Record<string, string>> = {
  "express shipping": "شحن سريع",
  "free shipping": "شحن مجاني",
  "standard shipping": "شحن عادي",
};

export function shippingLabel(method: ShippingMethod, locale: ShopLocale) {
  const key = method.name.trim().toLowerCase();
  return locale === "ar" && Object.hasOwn(shippingArabic, key) ? shippingArabic[key] : method.name;
}

export function shippingEstimate(method: ShippingMethod, locale: ShopLocale) {
  return method.estimated_days === null ? null : checkoutCopy(locale).days(displayQuantity(method.estimated_days, locale));
}

export function paymentLabel(status: string, locale: ShopLocale) {
  const { states } = checkoutCopy(locale);
  return Object.hasOwn(states, status) ? states[status as keyof typeof states] : status;
}

export function moneyLabel(amount: string | number, currency: string) {
  const [whole, decimals = ""] = String(amount).split(".");
  const fraction = decimals.replace(/0+$/, "").padEnd(currency === "USD" ? 2 : 0, "0");
  return whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fraction ? "." + fraction : "") + " " + currency;
}
