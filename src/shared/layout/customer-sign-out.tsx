"use client";

import { useState } from "react";
import { endCustomerSession, signOut } from "@/features/cart/actions";
import type { ShopScope } from "@/shared/api/laravel";

export function CustomerSignOut({ scope, label, errorLabel }: { scope?: ShopScope; label: string; errorLabel: string }) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  return <form action={signOut} className="header-sign-out" onSubmit={async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setFailed(false);
    try {
      window.location.replace(await endCustomerSession(form));
    } catch {
      setFailed(true);
      setPending(false);
    }
  }}>
    <input type="hidden" name="store" value={scope?.store ?? ""} />
    <input type="hidden" name="branch" value={scope?.branch ?? ""} />
    <button className="header-link" disabled={pending}>{label}</button>
    {failed && <p className="account-field-error" role="alert">{errorLabel}</p>}
  </form>;
}
