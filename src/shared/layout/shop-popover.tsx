"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function ShopPopover({ className, summary, children, closeOnChange }: {
  className: string; summary: ReactNode; children: ReactNode; closeOnChange?: boolean;
}) {
  const details = useRef<HTMLDetailsElement>(null);
  const trigger = useRef<HTMLElement>(null);
  function close() { if (details.current?.open) details.current.open = false; }

  useEffect(() => {
    function dismiss(event: Event) {
      if (event.target instanceof Node && !details.current?.contains(event.target)) close();
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, []);

  return <details ref={details} className={"shop-popover " + className}
    onKeyDown={(event) => {
      if (event.key === "Escape" && details.current?.open) {
        event.preventDefault();
        close();
        trigger.current?.focus();
      }
    }}
    onClick={(event) => { if (event.target instanceof Element && event.target.closest("a")) close(); }}
    onChange={closeOnChange ? close : undefined}>
    <summary ref={(node) => { trigger.current = node; }}>{summary}</summary>
    <div className="shop-popover-body">{children}</div>
  </details>;
}
