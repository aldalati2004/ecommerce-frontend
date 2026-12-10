"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import type { ShopLocale } from "@/shared/i18n/locale";
import { accountCopy } from "./copy";

export function AccountRetry({ locale }: { locale: ShopLocale }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const copy = accountCopy(locale);
  return <button type="button" className="button secondary" disabled={pending}
    onClick={() => start(() => router.refresh())}>{pending ? copy.saving : copy.retry}</button>;
}
