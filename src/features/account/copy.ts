import type { ShopLocale } from "@/shared/i18n/locale";

const copy = {
  ar: {
    title: "حسابي", overview: "نظرة عامة على حسابي", profile: "بياناتي الشخصية", addresses: "عناويني", orders: "طلباتي", invoices: "فواتيري",
    payments: "المدفوعات", notifications: "الإشعارات", shortcuts: "وصول سريع",
    welcome: "مرحباً", edit: "تعديل البيانات", recentOrders: "طلباتك الأخيرة", allOrders: "عرض كل الطلبات",
    orderDetails: "عرض التفاصيل", noOrders: "ما عندك طلبات بعد", browse: "تصفّح المنتجات",
    orderError: "تعذّر تحميل الطلبات", retry: "إعادة المحاولة", continueShopping: "متابعة التسوّق",
    invoiceError: "تعذّر تحميل الفواتير.", noInvoices: "ما عندك فواتير صادرة بعد.",
    invoiceView: "عرض الفاتورة", lastInvoice: "آخر فاتورة", addressCount: "العناوين المحفوظة", back: "الرجوع لحسابي",
    context: "المتجر والفرع والعملة", fieldRequired: "هالحقل مطلوب.", nameLength: "الحد الأقصى للاسم 50 حرف.",
    signOutError: "تعذّر تسجيل الخروج. جرّب مرة تانية.",
    firstName: "الاسم الأول", lastName: "اسم العائلة", email: "البريد الإلكتروني", phone: "رقم الهاتف",
    save: "حفظ التعديلات", saving: "عم ينحفظ…", saved: "تم الحفظ.",
    enterName: "اكتب الاسم الأول واسم العائلة.", missingPhone: "ما في رقم محفوظ",
    editAddress: "تعديل العنوان", noAddresses: "ما عندك عناوين توصيل محفوظة.",
    profileError: "تعذّر تحميل ملفك الشخصي. حدّث الصفحة وحاول مرة تانية.",
    addressesError: "تعذّر تحميل عناوينك. حدّث الصفحة وحاول مرة تانية.",
    saveError: "تعذّر الحفظ. راجع البيانات وحاول مرة تانية.",
  },
  en: {
    title: "My account", overview: "Account overview", profile: "Personal information", addresses: "My addresses", orders: "My orders", invoices: "My invoices",
    payments: "Payments", notifications: "Notifications", shortcuts: "Quick links",
    welcome: "Hello", edit: "Edit personal information", recentOrders: "Recent orders", allOrders: "View all orders",
    orderDetails: "View details", noOrders: "You have no orders yet", browse: "Browse products",
    orderError: "Couldn't load your orders", retry: "Try again", continueShopping: "Continue shopping",
    invoiceError: "Couldn't load your invoices.", noInvoices: "You have no invoices yet.",
    invoiceView: "View invoice", lastInvoice: "Latest invoice", addressCount: "Saved addresses", back: "Back to my account",
    context: "Store, branch and currency", fieldRequired: "This field is required.", nameLength: "Use 50 characters or fewer.",
    signOutError: "Couldn't sign out. Try again.",
    firstName: "First name", lastName: "Last name", email: "Email address", phone: "Phone number",
    save: "Save changes", saving: "Saving…", saved: "Changes saved.",
    enterName: "Enter your first and last names.", missingPhone: "No phone number saved",
    editAddress: "Edit address", noAddresses: "You have no saved delivery addresses.",
    profileError: "Couldn't load your profile. Refresh the page to try again.",
    addressesError: "Couldn't load your addresses. Refresh the page to try again.",
    saveError: "Couldn't save the changes. Check your details and try again.",
  },
};

export function accountCopy(locale: ShopLocale) { return copy[locale]; }
