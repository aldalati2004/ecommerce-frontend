import { redirect } from "next/navigation";
import { authPath } from "@/features/store-context/navigation";
import { Suspense } from "react";

async function RedirectLogin({ searchParams }: { searchParams: Promise<{ verified?: string; continue?: string; add?: string; selection?: string }> }) {
  const query = await searchParams;
  return redirect(authPath("/login", query.continue, query.add === "1" && (query.selection || true), query.verified === "1" ? { verified: "1" } : {}));
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ verified?: string; continue?: string; add?: string; selection?: string }> }) {
  return <Suspense><RedirectLogin searchParams={searchParams} /></Suspense>;
}
