"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useRef, useState } from "react";
import type { OperationResult } from "./operations-actions";
import { getField, type Operation, type Option, type Row } from "./operations-model";
import { panelTranslator } from "./panel-language";
import type { ShopLocale } from "@/shared/i18n/locale";

type Props = {
  submit: (state: OperationResult, data: FormData) => Promise<OperationResult>;
  operation: Operation; defaults?: Row; branches: Option[]; locale: ShopLocale; closeOnSuccess?: boolean;
  preserveValues?: boolean; cancelHref?: string; confirmation?: string;
};

export function OperationForm({ submit, operation, defaults = {}, branches, locale, closeOnSuccess, preserveValues, cancelHref, confirmation }: Props) {
  const [state, action, pending] = useActionState(submit, {});
  const [values, setValues] = useState<Record<string, string>>({});
  const formId = useId();
  const t = panelTranslator(locale);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (closeOnSuccess && state.success) form.current?.closest("dialog")?.close();
  }, [closeOnSuccess, state]);
  const save = <button className={`button ${operation.method === "DELETE" ? "secondary" : "primary"}`} disabled={pending}>{t(pending ? "عم يتم الحفظ…" : operation.label)}</button>;
  return (
    <form className="panel-form" action={action} ref={form}>
      {(operation.fields ?? []).map((field) => {
        const { key, label, type, optionalOnEdit, required } = field;
        const value = getField(defaults, key);
        const error = state.errors?.[key];
        const defaultValue = value == null ? "" : String(value);
        if (type === "hidden") return <input key={key} type="hidden" name={key} value={defaultValue} />;
        const options = type === "branch" ? branches : field.options;
        const labelId = formId + "-" + key;
        const inputValue = (initial: string) => preserveValues ? {
          value: values[key] ?? initial,
          onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
            const value = event.currentTarget.value;
            setValues((previous) => ({ ...previous, [key]: value }));
          },
        } : { defaultValue: initial };
        const common = { name: key, required: required && !(optionalOnEdit && operation.record), "aria-invalid": !!error,
          "aria-labelledby": labelId, "aria-describedby": error ? labelId + "-error" : undefined };
        return <label key={key}><span id={labelId}>{t(label)}</span>
          {type === "boolean" ? (
            <select {...common} {...inputValue(value == null ? "" : value === false || value === 0 || value === "0" ? "0" : "1")}>
              <option value="">{t("اختر")}</option><option value="1">{t("نعم")}</option><option value="0">{t("لا")}</option>
            </select>
          ) : options ? (
            <select {...common} {...inputValue(defaultValue)}>
              <option value="">{t("اختر")}</option>{options.map(([id, title]) => <option value={id} key={id}>{type === "branch" || field.literalOptions ? title : t(title)}</option>)}
            </select>
          ) : type === "textarea" ? (
            <textarea {...common} {...inputValue(defaultValue)} rows={2} />
          ) : type === "file" ? (
            <input {...common} type="file" accept="image/png,image/jpeg,image/webp" />
          ) : (
            <input {...common} type={!type || ["integer", "decimal"].includes(type) ? "text" : type}
              inputMode={type === "integer" ? "numeric" : type === "decimal" ? "decimal" : undefined}
              pattern={field.pattern ?? (type === "integer" ? "\\d+" : type === "decimal" ? "\\d+(\\.\\d+)?" : undefined)}
              minLength={field.minLength} maxLength={field.maxLength} placeholder={field.placeholder}
              {...inputValue(type === "password" ? "" : type === "date" ? defaultValue.slice(0, 10) : defaultValue)}
              autoComplete={type === "password" ? "new-password" : undefined} dir={["email", "tel", "password"].includes(type ?? "") || key === "slug" ? "ltr" : "auto"} />
          )}
          {error && <span id={labelId + "-error"} className="panel-field-error" role="alert">{error.map(t).join(" ")}</span>}
        </label>;
      })}
      {operation.confirm && <label className="panel-confirm"><input type="checkbox" name="confirm" value="yes" required /> {confirmation ?? t("أؤكد تنفيذ هالإجراء بالسياق المعروض")}</label>}
      {state.error && <p className="notice error" role="alert">{t(state.error)}</p>}
      {state.errors && Object.entries(state.errors).filter(([key]) => !operation.fields?.some((field) => field.key === key))
        .map(([key, errors]) => <p key={key} className="notice error" role="alert">{errors.map(t).join(" ")}</p>)}
      {state.success && <p className="notice success" role="status">{state.data?.simulation ? `${t(state.data.status === "paid" ? "نجاح تجريبي" : "فشل تجريبي")} · ${state.data.reference}` : t(state.success)}</p>}
      {cancelHref ? <div className="owner-form-actions">
        {save}
        <Link className="button secondary" href={cancelHref} scroll={false}>{t("إلغاء")}</Link>
      </div> : save}
    </form>
  );
}
