"use client";

import Image from "next/image";
import { useState } from "react";

export function ProductThumbnail({ sources = [] }: { sources?: string[] }) {
  const [failed, setFailed] = useState<string[]>([]);
  const src = sources.find(source => !failed.includes(source));
  return <span className="account-order-photo" aria-hidden="true">
    {src ? <Image unoptimized src={src} width={64} height={64} alt="" onError={() => setFailed(old => [...old, src])} />
      : <svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      <path d="m5 14 19-9 19 9-19 9Z" fill="currentColor" fillOpacity=".08" />
      <path d="m5 14 19 9v21L5 34Z" fill="currentColor" fillOpacity=".16" />
      <path d="m43 14-19 9v21l19-10Z" fill="currentColor" fillOpacity=".3" />
      <path d="m13 10 19 9v8l4-2v-8L17 8Z" fill="currentColor" strokeWidth="1" />
      <path d="m10 30 7 3.5" strokeLinecap="round" />
    </svg>}
  </span>;
}
