"use client";

import { useCallback, useEffect, useId, useRef, type ReactNode } from "react";
import type { ShopLocale } from "@/shared/i18n/locale";
import { PanelIcon } from "./display";
import { panelTranslator } from "./panel-language";

type Props = {
  locale: ShopLocale;
  title: string;
  icon: string;
  className: string;
  shortcut?: boolean;
  triggerContent?: ReactNode;
  triggerLabel?: string;
  onOpen?: () => void;
  children: ReactNode;
};

export function OwnerDialog({ locale, title, icon, className, shortcut, triggerContent, triggerLabel, onOpen, children }: Props) {
  const t = panelTranslator(locale);
  const id = useId();
  const modal = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  const open = useCallback(() => {
    if (!modal.current || modal.current.open || !trigger.current?.getClientRects().length) return;
    modal.current.showModal();
    onOpen?.();
  }, [onOpen]);

  useEffect(() => {
    if (!shortcut) return;
    function handleKey(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && (event.code === "KeyK" || event.key.toLowerCase() === "k") && !event.repeat
        && trigger.current?.getClientRects().length && !document.querySelector("dialog[open]")) {
        event.preventDefault();
        open();
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, shortcut]);

  function close() {
    modal.current?.close();
  }

  return <>
    <button ref={trigger} type="button" className={className} aria-haspopup="dialog" aria-label={triggerLabel}
      aria-keyshortcuts={shortcut ? "Control+K Meta+K" : undefined} onClick={open}>
      {triggerContent ?? <><PanelIcon name={icon} /><span>{title}</span></>}{shortcut && <kbd aria-hidden="true">Ctrl K</kbd>}
    </button>
    <dialog ref={modal} className="owner-dialog" aria-labelledby={id} onClose={() => trigger.current?.focus()}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.preventDefault();
        event.stopPropagation();
        close();
      }}
      onClick={(event) => {
        const anchor = event.target instanceof Element && event.target.closest("a[href]");
        if (event.target === event.currentTarget || (anchor && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey)) close();
      }}>
      <div className="owner-dialog-content">
        <header className="owner-dialog-header">
          <h2 id={id}>{title}</h2>
          <button type="button" className="owner-icon-button" aria-label={t("إغلاق")} onClick={close}><PanelIcon name="close" /></button>
        </header>
        {children}
      </div>
    </dialog>
  </>;
}
