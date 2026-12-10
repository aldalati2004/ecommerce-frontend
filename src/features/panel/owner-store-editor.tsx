"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
import { PanelIcon } from "./display";

export function StoreEditorFrame({ title, icon, closeLabel, closeHref, children }: {
  title: string; icon: string; closeLabel: string; closeHref: string; children: ReactNode;
}) {
  const router = useRouter();
  const editor = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const dialog = editor.current;
    if (!dialog) return;
    const small = window.matchMedia("(max-width: 760px)");
    function sync() {
      if (!dialog) return;
      if (small.matches && !dialog.matches(":modal")) {
        dialog.close();
        dialog.showModal();
      } else if (!small.matches && dialog.matches(":modal")) {
        dialog.close();
        dialog.setAttribute("open", "");
      }
      heading.current?.focus({ preventScroll: true });
    }
    sync();
    small.addEventListener("change", sync);
    return () => small.removeEventListener("change", sync);
  }, []);

  function close() {
    router.push(closeHref, { scroll: false });
  }

  return <dialog open ref={editor} id="store-management" className="owner-card owner-editor owner-store-editor" aria-labelledby="store-management-title"
    onCancel={(event) => { event.preventDefault(); close(); }}
    onKeyDown={(event) => {
      if (event.key === "Escape" && !event.currentTarget.matches(":modal")) {
        event.preventDefault();
        close();
      }
    }}>
    <header className="owner-card-heading">
      <h2 tabIndex={-1} ref={heading} id="store-management-title"><span className="owner-editor-icon"><PanelIcon name={icon} /></span>{title}</h2>
      <Link href={closeHref} scroll={false} className="owner-row-button" aria-label={closeLabel} title={closeLabel}><PanelIcon name="close" /></Link>
    </header>
    {children}
  </dialog>;
}

export function StoreDirectoryFocus() {
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const target = location.hash.slice(1);
      if (target.startsWith("store-action-")) document.getElementById(target)?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  return null;
}
