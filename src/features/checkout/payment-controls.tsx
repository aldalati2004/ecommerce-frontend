"use client";

import { useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { useRetryDelay } from "@/features/auth/use-retry-delay";
import { readPaymentRevision, sendTransferReference, type ReferenceResult } from "./actions";
import { checkoutCopy, moneyLabel } from "./copy";

type PaymentProps = { scope: ShopScope; orderId: number; locale: ShopLocale };

export function PaymentRefresh({ scope, orderId, locale, sham, poll, revision }: PaymentProps & {
  sham: boolean; poll: boolean; revision: string;
}) {
  const copy = checkoutCopy(locale);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);
  const check = useCallback((manual: boolean) => {
    if (busy.current || (!manual && document.hidden)) return;
    busy.current = true;
    start(async () => {
      try {
        const result = await readPaymentRevision(scope, orderId, sham);
        setFailed(result === null);
        if (result !== null && (manual || result !== revision)) router.refresh();
      } catch {
        setFailed(true);
      } finally {
        busy.current = false;
      }
    });
  }, [orderId, revision, router, scope, sham]);

  useEffect(() => {
    if (!poll || pending) return;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => check(false), failed ? 30000 : 12000);
    };
    let timer: number | undefined;
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [poll, check, pending, failed]);

  return <>
    {failed && <p className="notice error" role="alert">{locale === "ar"
      ? "تعذّر التحديث. تظهر آخر حالة معروفة." : "Update failed. Showing the last known status."}</p>}
    <button className="button secondary payment-refresh" type="button" disabled={pending}
      onClick={() => check(true)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M20 5v6h-6M4 19v-6h6M5 9a8 8 0 0 1 15 2M4 13a8 8 0 0 0 15 2" />
      </svg>
      {pending ? copy.pending : copy.refresh}
    </button>
  </>;
}

export function TransferAmount({ amount, currency, locale }: { amount: string; currency: string; locale: ShopLocale }) {
  const [result, setResult] = useState<"copied" | "failed" | null>(null);
  const ar = locale === "ar";
  const value = moneyLabel(amount, currency);
  return <div className="transfer-amount">
    <div>{checkoutCopy(locale).amountDue}<strong><bdi dir="ltr">{value}</bdi></strong></div>
    <button type="button" className="button secondary" onClick={async () => {
      try {
        await navigator.clipboard.writeText(value.split(" ")[0].replaceAll(",", ""));
        setResult("copied");
      } catch { setResult("failed"); }
    }}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="8" y="8" width="12" height="13" rx="2" /><path d="M15 5V3H3v13h2" />
      </svg>
      <span aria-live="polite">{result === "copied" ? (ar ? "تم النسخ" : "Copied") : (ar ? "نسخ المبلغ" : "Copy amount")}</span>
    </button>
    {result === "failed" && <small role="alert">{ar ? "حدّد المبلغ لنسخه يدوياً." : "Select the amount to copy it manually."}</small>}
  </div>;
}

export function ReceivingQr({ src, locale }: { src: string | null; locale: ShopLocale }) {
  const copy = checkoutCopy(locale);
  const ar = locale === "ar";
  const viewer = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const url = src && attempt ? src + "&retry=" + attempt : src;
  if (!url || failed) return <div className="notice error" role="alert">{copy.qrUnavailable}
    {url && <button className="button secondary" type="button" onClick={() => {
      setFailed(false); setAttempt(attempt + 1);
    }}>{ar ? "إعادة المحاولة" : "Retry"}</button>}
  </div>;
  return <>
    <button className="payment-qr" type="button" aria-haspopup="dialog" onClick={() => {
      setExpanded(true);
      viewer.current?.showModal();
    }}>
      <Image unoptimized loading="eager" className="receiving-qr" src={url} width={224} height={224} alt={copy.qr}
        onError={() => setFailed(true)} />
      <span>{ar ? "تكبير الباركود" : "Enlarge QR code"}</span>
    </button>
    <dialog className="payment-viewer" ref={viewer} aria-label={copy.qr} onClose={() => setExpanded(false)}>
      <header><strong>{copy.qr}</strong>
        <button type="button" className="button secondary" onClick={() => viewer.current?.close()}>{ar ? "إغلاق" : "Close"}</button>
      </header>
      {expanded && <Image unoptimized loading="eager" src={url} width={540} height={540} alt={copy.qr}
        onError={() => { viewer.current?.close(); setFailed(true); }} />}
    </dialog>
  </>;
}

export function TransferForm({ scope, orderId, locale, previous, editable }: PaymentProps & {
  previous: string | null; editable: boolean;
}) {
  const copy = checkoutCopy(locale);
  const router = useRouter();
  // Keep the editor mounted when polling replaces a reference or closes the payment.
  // A draft based on null is distinct from a form that has not been opened yet.
  const [edit, setEdit] = useState<{ previous: string | null } | "conflict" | null>(null);
  const begin = () => setEdit(current => current ?? { previous });
  if (edit && edit !== "conflict" && (!editable || edit.previous !== previous)) {
    setEdit("conflict");
  }
  if (edit === "conflict") return <div className="notice error" role="alert" data-reference-conflict>
    <p>{copy.referenceConflict}</p>
    {editable && <button className="button secondary" type="button" onClick={() => setEdit(null)}>{copy.reviewReference}</button>}
  </div>;
  if (!editable) return null;

  const form = <ReferenceInput scope={scope} orderId={orderId} locale={locale}
    expected={edit ? edit.previous : previous} begin={begin} finish={conflict => {
      setEdit(conflict ? "conflict" : null);
      router.refresh();
    }} />;
  if (previous === null) return form;
  const ar = locale === "ar";
  return <details key={previous} className="payment-correction" onToggle={event => { if (event.currentTarget.open) begin(); }}>
    <summary>{ar ? "تصحيح رقم الحوالة" : "Correct transfer reference"}</summary>
    <p className="muted">{ar ? "أرسل رقماً جديداً فقط إذا أخطأت في كتابة الرقم السابق. سيحلّ الرقم الجديد محلّه."
      : "Only correct a typing mistake. The new reference will replace your previous one."}</p>
    {form}
  </details>;
}

function ReferenceInput({ scope, orderId, locale, expected, begin, finish }: PaymentProps & {
  expected: string | null; begin: () => void; finish: (conflict: boolean) => void;
}) {
  const copy = checkoutCopy(locale);
  const [state, submit, pending] = useActionState(async (_: ReferenceResult, data: FormData) => {
    const result = await sendTransferReference(scope, orderId, expected, data);
    if (result.saved || result.conflict) finish(!!result.conflict);
    return result;
  }, {});
  const waiting = useRetryDelay(state.retryAt);
  const [value, setValue] = useState("");
  const blocked = pending || waiting || !!state.uncertain || !!state.saved || !!state.conflict;
  return <form action={submit} className="auth-form payment-reference" aria-busy={pending}>
    <label>{copy.reference}
      <input name="transfer_reference" dir="ltr" autoCapitalize="characters" spellCheck={false} maxLength={100}
        value={value} onFocus={begin} onChange={(event) => { begin(); setValue(event.currentTarget.value); }} readOnly={blocked}
        aria-invalid={!!state.error} aria-describedby={state.error ? "reference-error" : undefined} required />
    </label>
    {state.error && <p className="notice error" id="reference-error" role="alert">{state.error}</p>}
    {state.uncertain
      ? <button type="button" className="button secondary" onClick={() => window.location.reload()}>{copy.refresh}</button>
      : <button type="submit" className="button primary" disabled={blocked}>{pending ? copy.pending : copy.submitReference}</button>}
  </form>;
}
