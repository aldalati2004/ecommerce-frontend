import type { ShopLocale } from "@/shared/i18n/locale";
import { OperationForm } from "./operation-form";
import { assignManager, createManager, createStore, renameOwnerStore, updateOwnerProfile } from "./owner-actions";
import type { DirectoryFilter } from "./owner-store-directory";
import type { Field, Row } from "./operations-model";
import { panelTranslator } from "./panel-language";

const name: Field = { key: "name", label: "اسم المتجر", required: true, maxLength: 255 };
const identity: Field[] = [
  { key: "f_name", label: "الاسم الأول", maxLength: 50 },
  { key: "l_name", label: "الكنية", maxLength: 50 },
  { key: "email", label: "البريد الإلكتروني", type: "email", maxLength: 255 },
];
const passwords: Field[] = [
  { key: "password", label: "كلمة المرور", type: "password", minLength: 8, maxLength: 72 },
  { key: "password_confirmation", label: "تأكيد كلمة المرور", type: "password", minLength: 8, maxLength: 72 },
];

export function StoreForm({ locale, filter, cancelHref }: { locale: ShopLocale; filter: DirectoryFilter; cancelHref: string }) {
  return <OperationForm locale={locale} branches={[]} preserveValues cancelHref={cancelHref} submit={createStore.bind(null, filter)}
    operation={{ label: "إنشاء المتجر", method: "POST", path: "admin/stores", fields: [
      name, { key: "slug", label: "معرّف المتجر بالإنجليزي", required: true, maxLength: 64, pattern: "[a-z0-9]+(\\-[a-z0-9]+)*", placeholder: "new-store" },
    ] }} />;
}

export function RenameStoreForm({ locale, store, cancelHref }: { locale: ShopLocale; store: { id: number; name: string }; cancelHref: string }) {
  return <OperationForm locale={locale} branches={[]} preserveValues cancelHref={cancelHref} defaults={{ name: store.name }}
    submit={renameOwnerStore.bind(null, store.id)}
    operation={{ label: "حفظ التعديلات", method: "PUT", path: "admin/stores/:store", fields: [name] }} />;
}

export function AssignManagerForm({ storeId, filter, replacing, locale }: { storeId: number; filter: DirectoryFilter; replacing: boolean; locale: ShopLocale }) {
  const t = panelTranslator(locale);
  return <>
    {replacing && <p className="muted">{t("تعيين حساب تاني رح ينهي صلاحية المدير الحالي على هالمتجر.")}</p>}
    <OperationForm locale={locale} branches={[]} preserveValues confirmation={t("أؤكد تغيير مدير المتجر")}
      submit={assignManager.bind(null, storeId, filter, replacing)}
      operation={{ label: "تعيين المدير", method: "PUT", path: "admin/stores/:store/manager", confirm: replacing,
        fields: [{ key: "email", label: "بريد الحساب الموجود", type: "email", maxLength: 255, required: true }] }} />
  </>;
}

export function CreateManagerForm({ storeId, filter, locale }: { storeId: number; filter: DirectoryFilter; locale: ShopLocale }) {
  return <OperationForm locale={locale} branches={[]} preserveValues submit={createManager.bind(null, storeId, filter)}
    operation={{ label: "إنشاء الحساب وتعيينه", method: "POST", path: "admin/stores/:store/manager",
      fields: [...identity, ...passwords].map((field) => ({ ...field, required: true })) }} />;
}

export function OwnerProfileForm({ locale, profile }: { locale: ShopLocale; profile: Row }) {
  return <OperationForm locale={locale} branches={[]} preserveValues defaults={profile} submit={updateOwnerProfile}
    operation={{ label: "حفظ التعديلات", method: "PUT", path: "userme",
      fields: [...identity, { key: "phone", label: "الهاتف", type: "tel", minLength: 10 }, ...passwords] }} />;
}
