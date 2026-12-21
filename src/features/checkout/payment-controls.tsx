"use client";

import { createContext, startTransition, useCallback, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import Image from "next/image";
import { unstable_rethrow, useRouter } from "next/navigation";
import type { ShopScope } from "@/shared/api/laravel";
import { retryAfter } from "@/shared/api/http-error";
import type { ShopLocale } from "@/shared/i18n/locale";
import { authPath } from "@/features/store-context/navigation";
import { useRetryDelay } from "@/features/auth/use-retry-delay";
import { accountCopy } from "@/features/account/copy";
import { customerShopHref } from "@/features/account/navigation";
import { readPaymentRevision, sendTransferReference, type ReferenceResult } from "./actions";
import { checkoutCopy, moneyLabel } from "./copy";
import { observeOriginal, referenceOutcome, referenceReadInterval, type UncertainReference } from "./payment-state";

type Snapshot = {
  missing: boolean; revision: string; sham: boolean; poll: boolean;
  previous: string | null; editable: boolean;
};
type Draft = { previous: string | null; value: string; open: boolean };
type Phase = "idle" | "poll" | "manual" | "applying" | "sending";
type PaymentProps = { scope: ShopScope; orderId: number; snapshot: Snapshot };

async function readReference(scope: ShopScope, orderId: number) {
  const url = customerShopHref(scope, "/orders/" + orderId + "/reference-status");
  const response = await fetch(url, { cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000) });
  if (response.status === 401) {
    const cleanup = response.headers.get("Location");
    const order = customerShopHref(scope, "/orders/" + orderId);
    const href = cleanup?.startsWith("/shop/session-expired?") ? cleanup : authPath("/login", order, false, { expired: "1" });
    return { kind: "expired", href } as const;
  }
  if (response.status === 403) return { kind: "denied" } as const;
  if (response.status === 409) return { kind: "conflict" } as const;
  if (response.status === 429) {
    return { kind: "limited", until: retryAfter(response.headers.get("Retry-After")) ?? Date.now() + 4000 } as const;
  }
  if (!response.ok) return null;
  const state = await response.json();
  if (typeof state?.editable !== "boolean" || (state.reference !== null && typeof state.reference !== "string")) return null;
  return { kind: "ready", reference: state.reference as string | null, editable: state.editable as boolean } as const;
}

function usePaymentRead({ scope, orderId, snapshot }: PaymentProps, onExpired: (href: string) => void) {
  const router = useRouter();
  const [draft, setDraft] = useState<Draft | "conflict" | null>(null);
  const [result, setResult] = useState<ReferenceResult>({});
  const [uncertain, setUncertain] = useState<UncertainReference | null>(null);
  const [failed, setFailed] = useState(false);
  const [readBlock, setReadBlock] = useState<"denied" | number>();
  const limited = useRetryDelay(typeof readBlock === "number" ? readBlock : undefined);
  const [offline, setOffline] = useState(false);
  const [phase, setPhase] = useState<Phase>("idle");
  const [queued, setQueued] = useState(false);
  const [applied, setApplied] = useState(snapshot);
  const sending = useRef(false);
  const waiting = useRetryDelay(result.retryAt);
  const { missing, sham, poll, previous, editable } = snapshot;
  const editing = draft && draft !== "conflict" ? draft : null;

  // A new server render, even one with the same revision, completes router.refresh().
  // Keep the draft and its original reference across both kinds of missing data.
  if (applied !== snapshot) {
    setApplied(snapshot);
    setFailed(false);
    if (phase !== "sending") setPhase("idle");
    if (uncertain) {
      const outcome = missing ? "unresolved" : referenceOutcome(uncertain, previous, editable);
      if (outcome === "unresolved") {
        setUncertain({ ...uncertain, firstSeen: null, retryReady: false });
      } else {
        setUncertain(null);
        setResult({});
        setDraft(outcome === "conflict" ? "conflict" : null);
      }
    } else if (editing && !missing && phase !== "sending" && (!editable || editing.previous !== previous)) {
      setDraft("conflict");
    }
  }
  if (phase === "idle" && queued) {
    setQueued(false);
    setPhase(missing && !uncertain ? "applying" : "manual");
  }

  const check = useCallback((manual: boolean) => {
    // The browser's connectivity hint can lag behind recovery. Probe with GET anyway.
    if (limited || (!uncertain && !navigator.onLine)) return;
    if (phase !== "idle" || sending.current) {
      if (manual) setQueued(true);
      return;
    }
    setPhase(missing && !uncertain ? "applying" : manual ? "manual" : "poll");
  }, [phase, missing, uncertain, limited]);

  // One read at a time. Discard a late revision if the page changed in the meantime.
  useEffect(() => {
    if (phase === "applying") {
      router.refresh();
      if (!uncertain) return;
      // The refresh response can also be lost. Leave the recovery controls usable.
      const timer = window.setTimeout(() => {
        setFailed(true);
        setPhase("idle");
      }, 15000);
      return () => window.clearTimeout(timer);
    }
    if (phase !== "manual" && phase !== "poll") return;
    let active = true;
    if (uncertain) {
      void readReference(scope, orderId).catch(() => null).then(state => {
        if (!active) return;
        if (state?.kind === "expired") {
          onExpired(state.href);
          return;
        }
        if (state) setOffline(false);
        setReadBlock(state?.kind === "denied" ? "denied" : state?.kind === "limited" ? state.until : undefined);
        if (state?.kind === "conflict") {
          setUncertain(null);
          setDraft("conflict");
          setPhase("applying");
        } else if (!state || state.kind !== "ready") {
          setQueued(false);
          setFailed(true);
          setUncertain({ ...uncertain, firstSeen: null, retryReady: false });
          setPhase("idle");
        } else if (snapshot.missing || referenceOutcome(uncertain, state.reference, state.editable) !== "unresolved") {
          // Apply the full order, including any staff decision, before unlocking the editor.
          setPhase("applying");
        } else {
          setFailed(false);
          setUncertain(observeOriginal(uncertain, performance.now()));
          setPhase("idle");
        }
      });
      return () => { active = false; };
    }
    void readPaymentRevision(scope, orderId, sham).catch(() => null).then(revision => {
      if (!active) return;
      if (revision !== null && (phase === "manual" || revision !== snapshot.revision)) {
        setPhase("applying");
      } else {
        setFailed(revision === null);
        setPhase("idle");
      }
    });
    return () => { active = false; };
  }, [phase, router, scope, orderId, sham, snapshot, uncertain, onExpired]);

  useEffect(() => {
    const recovering = missing || (sham && failed);
    const disconnect = () => {
      setOffline(true);
      if (uncertain) setUncertain({ ...uncertain, firstSeen: null, retryReady: false });
      // Invalidate an unfinished read, never interrupt or repeat a submission.
      if (phase === "manual" || phase === "poll") setPhase("idle");
    };
    const reconnect = () => {
      setOffline(false);
      check(true);
    };
    const schedule = () => {
      window.clearTimeout(timer);
      if (phase === "idle" && !limited && readBlock !== "denied" && (uncertain || poll || recovering) && !document.hidden) {
        const delay = uncertain
          ? failed || missing ? 4000 : uncertain.firstSeen === null ? 1500 : referenceReadInterval
          : recovering ? 30000 : 12000;
        timer = window.setTimeout(() => check(false), delay);
      }
    };
    let timer: number | undefined;
    schedule();
    if (sham || missing) {
      window.addEventListener("offline", disconnect);
      window.addEventListener("online", reconnect);
    }
    document.addEventListener("visibilitychange", schedule);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("offline", disconnect);
      window.removeEventListener("online", reconnect);
      document.removeEventListener("visibilitychange", schedule);
    };
  }, [poll, check, phase, failed, missing, sham, uncertain, limited, readBlock]);

  const busy = phase !== "idle" || queued || limited;
  const locked = busy || missing || failed || offline || !editable || waiting || draft === "conflict";
  const blocked = locked || !!uncertain;
  const canRetry = !locked && uncertain?.retryReady && uncertain.original === previous && editing?.previous === previous;
  const update = (patch: Partial<Pick<Draft, "open" | "value">>) => {
    setDraft(current => {
      // Closing <details> after a successful save also dispatches a toggle event.
      if (current === "conflict" || (!current && patch.open === false)) return current;
      return { ...(current ?? { previous, value: "", open: false }), ...patch };
    });
  };
  const send = (data: FormData) => {
    if (locked || !navigator.onLine || !editing || sending.current) return;
    const original = editing.previous;
    const attempted = String(data.get("transfer_reference") ?? "").trim().toUpperCase();
    sending.current = true;
    setPhase("sending");
    const finish = (response: ReferenceResult) => {
      sending.current = false;
      if (response.uncertain) {
        setUncertain({ original, attempted, firstSeen: null, retryReady: false });
        setResult({});
        setPhase("idle");
        return;
      }
      setResult(response);
      if (response.saved || response.conflict) {
        // A late first save may have won the race with a deliberate retry.
        if (!uncertain) setDraft(response.conflict ? "conflict" : null);
        setPhase("applying");
      } else {
        setUncertain(null);
        setPhase("idle");
      }
    };
    startTransition(async () => {
      // Timing out only ends our wait. Laravel may still commit the original write.
      let timeout: number | undefined;
      const deadline = new Promise<ReferenceResult>(resolve => {
        timeout = window.setTimeout(() => resolve({ uncertain: true }), 15000);
      });
      let response: ReferenceResult;
      try {
        response = await Promise.race([sendTransferReference(scope, orderId, original, data), deadline]);
      } catch (error) {
        unstable_rethrow(error);
        response = { uncertain: true };
      } finally {
        window.clearTimeout(timeout);
      }
      finish(response);
    });
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!blocked) send(new FormData(event.currentTarget));
  };
  const retry = () => {
    if (!canRetry || !uncertain) return;
    const data = new FormData();
    data.set("transfer_reference", uncertain.attempted);
    send(data);
  };
  return { busy, failed: failed || offline, missing, check, blocked, update, submit, result, editing, editable, previous,
    uncertain, canRetry, retry, denied: readBlock === "denied", limited,
    pending: phase === "sending", conflict: draft === "conflict",
    review: () => { setDraft(null); setResult({}); } };
}

const PaymentRead = createContext<ReturnType<typeof usePaymentRead> | null>(null);

function ActivePaymentRead({ children, onExpired, ...props }: PaymentProps & { children: ReactNode; onExpired: (href: string) => void }) {
  const read = usePaymentRead(props, onExpired);
  return <PaymentRead.Provider value={read}>{children}</PaymentRead.Provider>;
}

export function PaymentReadProvider(props: PaymentProps & { children: ReactNode }) {
  const [exit, setExit] = useState<string>();
  useEffect(() => {
    if (exit) window.location.replace(exit);
  }, [exit]);
  // Unmount the account, draft and all read timers before starting the signed cleanup.
  return exit ? null : <ActivePaymentRead {...props} onExpired={setExit} />;
}

export function PaymentRefresh({ locale }: { locale: ShopLocale }) {
  const copy = checkoutCopy(locale);
  const { missing, busy: pending, failed, check, denied, limited } = useContext(PaymentRead)!;
  if (missing) {
    const account = accountCopy(locale);
    return <button type="button" className="button secondary" disabled={pending}
      onClick={() => check(true)}>{pending ? account.saving : account.retry}</button>;
  }
  return <>
    {failed && <p className="notice error" role="alert">{denied
      ? (locale === "ar" ? "ليس لديك صلاحية لعرض حالة الحوالة." : "You do not have permission to view the transfer status.")
      : limited ? (locale === "ar" ? "انتظر قبل المحاولة مجدداً." : "Wait before retrying.") : locale === "ar"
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

export function TransferForm({ locale }: { locale: ShopLocale }) {
  const copy = checkoutCopy(locale);
  const { missing, busy, failed, editing, editable, previous, conflict, review, pending, result: state,
    blocked, update, submit, uncertain, canRetry, retry, check } = useContext(PaymentRead)!;
  if (conflict) return <div className="notice error" role="alert" data-reference-conflict>
    <p>{copy.referenceConflict}</p>
    {editable && !failed && !busy && <button className="button secondary" type="button" onClick={review}>{copy.reviewReference}</button>}
  </div>;
  if (!editable && !(missing && editing)) return null;

  const expected = editing ? editing.previous : previous;
  const form = <form method="post" onSubmit={submit} className="auth-form payment-reference" aria-busy={pending}>
    <label>{copy.reference}
      <input name="transfer_reference" dir="ltr" autoCapitalize="characters" spellCheck={false} maxLength={100}
        value={editing?.value ?? ""} onFocus={() => update({})} onChange={event => update({ value: event.currentTarget.value })}
        readOnly={blocked} aria-invalid={!!state.error} aria-describedby={state.error ? "reference-error" : undefined} required />
    </label>
    {state.error && <p className="notice error" id="reference-error" role="alert">{state.error}</p>}
    {uncertain ? <>
      <p role="alert" className="notice error" data-reference-uncertain>{copy.referenceUncertain}</p>
      <button type="button" className="button secondary" disabled={busy} onClick={() => check(true)}>{copy.checkReference}</button>
      {canRetry && <button type="button" className="button primary" onClick={retry}>{copy.retryReference}</button>}
    </> : <button type="submit" className="button primary" disabled={blocked}>{pending ? copy.pending : copy.submitReference}</button>}
  </form>;
  if (expected === null) return form;
  const ar = locale === "ar";
  return <details key={expected} className="payment-correction" open={editing?.open ?? false}
    onToggle={event => update({ open: event.currentTarget.open })}>
    <summary>{ar ? "تصحيح رقم الحوالة" : "Correct transfer reference"}</summary>
    <p className="muted">{ar ? "أرسل رقماً جديداً فقط إذا أخطأت في كتابة الرقم السابق. سيحلّ الرقم الجديد محلّه."
      : "Only correct a typing mistake. The new reference will replace your previous one."}</p>
    {form}
  </details>;
}
