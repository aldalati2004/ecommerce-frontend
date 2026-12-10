"use client";

import { useActionState, useEffect, useState, useTransition } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import type { ShopScope } from "@/shared/api/laravel";
import type { ShopLocale } from "@/shared/i18n/locale";
import { sendTransferReference } from "./actions";
import { checkoutCopy } from "./copy";

export function PaymentRefresh({ locale }: { locale: ShopLocale }) {
  const { refresh } = checkoutCopy(locale);
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 7000);
    return () => window.clearInterval(timer);
  }, [router]);
  return (
    <button className="button secondary" type="button" disabled={pending}
      onClick={() => startTransition(() => router.refresh())}>{refresh}</button>
  );
}

export function TransferForm({ scope, orderId, locale, qrSrc }: {
  scope: ShopScope; orderId: number; locale: ShopLocale; qrSrc: string | null;
}) {
  const copy = checkoutCopy(locale);
  const [formState, submit, pending] = useActionState(sendTransferReference.bind(null, scope, orderId), {});
  const [imageFailed, setImageFailed] = useState(false);
  return (
    <>
      {qrSrc && !imageFailed ? (
        <>
          <p>{copy.scan}</p>
          <Image unoptimized className="receiving-qr" src={qrSrc} width={224} height={224} alt={copy.qr}
            onError={() => setImageFailed(true)} />
        </>
      ) : <p className="notice error" role="alert">{copy.qrUnavailable}</p>}
      <form action={submit} className="auth-form">
        <label>{copy.reference}
          <input name="transfer_reference" dir="ltr" autoCapitalize="characters" spellCheck={false} maxLength={100} required />
        </label>
        {formState.error && <p className="notice error" role="alert">{formState.error}</p>}
        <button type="submit" className="button primary" disabled={pending}>{pending ? copy.pending : copy.submitReference}</button>
      </form>
    </>
  );
}
