"use client";

import { OwnerFallback } from "@/features/panel/owner-fallback";

export default function OwnerError({ reset }: { reset: () => void }) {
  return <OwnerFallback reset={reset} />;
}
