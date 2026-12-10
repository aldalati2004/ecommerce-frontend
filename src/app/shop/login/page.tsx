import { redirect } from "next/navigation";
import { Suspense } from "react";

async function RedirectLogin({ searchParams }: { searchParams: Promise<{ verified?: string }> }) {
  return redirect((await searchParams).verified === "1" ? "/login?verified=1" : "/login");
}

export default function LoginPage({ searchParams }: { searchParams: Promise<{ verified?: string }> }) {
  return <Suspense><RedirectLogin searchParams={searchParams} /></Suspense>;
}
