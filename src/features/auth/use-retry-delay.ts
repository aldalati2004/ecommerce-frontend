"use client";

import { useEffect, useState } from "react";

export function useRetryDelay(retryAt?: number) {
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (retryAt === undefined) return;
    const timer = window.setTimeout(() => setElapsed(retryAt), Math.min(2_147_483_647, Math.max(0, retryAt - Date.now())));
    return () => window.clearTimeout(timer);
  }, [retryAt]);
  return retryAt !== undefined && elapsed < retryAt;
}
