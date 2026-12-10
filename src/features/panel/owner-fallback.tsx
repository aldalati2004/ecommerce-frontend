"use client";

import Link from "next/link";
import { panelTranslator } from "./panel-language";

function LocalizedText({ text }: { text: string }) {
  return <><span lang="ar">{text}</span><span lang="en">{panelTranslator("en")(text)}</span></>;
}

export function OwnerFallback({ reset }: { reset?: () => void }) {
  return <main className="panel-login owner-panel-fallback"><div className="panel-card panel-login-card">
    <h1><LocalizedText text={reset ? "تعذّر فتح لوحة الإدارة" : "الصفحة غير متاحة"} /></h1>
    {reset ? <button className="button primary" onClick={reset}><LocalizedText text="إعادة المحاولة" /></button> : <>
      <p><LocalizedText text="هالمسار خارج نطاق حسابك أو السجل غير موجود." /></p>
      <Link href="/panel/owner" className="text-link"><LocalizedText text="كل المتاجر" /></Link>
    </>}
  </div></main>;
}
