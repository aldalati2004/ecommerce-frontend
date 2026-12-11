"use client";

import { useActionState } from "react";
import { useRetryDelay } from "@/features/auth/use-retry-delay";
import type { ShopScope } from "@/shared/api/laravel";
import { markCustomerNotifications, type AccountState } from "./actions";

export function NotificationRead({ scope, id, label }: { scope: ShopScope; id: number | null; label: string }) {
  const [state, submit, pending] = useActionState<AccountState>(() => markCustomerNotifications(scope, id), {});
  const retrying = useRetryDelay(state.retryAt);
  return <form action={submit}>
    <button className="button secondary" disabled={pending || retrying}>{pending ? "…" : label}</button>
    {state.error && <p role="alert" className="notice error">{state.error}</p>}
  </form>;
}
