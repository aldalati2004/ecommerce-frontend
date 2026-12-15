"use client";

import { useEffect, useState } from "react";
import { selectionNotice } from "./selection";

export function SelectionTime({ until, ar, replaced }: { until: number; ar: boolean; replaced: boolean }) {
  const [minutes, setMinutes] = useState<number>();
  useEffect(() => {
    const update = () => setMinutes(Math.max(0, Math.ceil((until - Date.now()) / 60000)));
    const timer = window.setInterval(update, 1000);
    update();
    return () => window.clearInterval(timer);
  }, [until]);

  if (minutes === 0) return <p role="alert">{selectionNotice("expired", ar ? "ar" : "en")}</p>;
  return <p>
    {replaced && <strong>{ar ? "استُبدل الاختيار السابق. " : "Previous selection replaced. "}</strong>}
    {ar ? "تُضاف القطع عند دخول الزبون. نحفظ آخر اختيار فقط لمدة 30 دقيقة. أي اختيار جديد يحلّ محلّه."
      : "Sign in as a customer to add this item. Only the latest selection is saved for 30 minutes. A new selection replaces it."}
    {minutes !== undefined && minutes < 30 && <span> {ar ? `المتبقي نحو ${minutes} د.` : `About ${minutes} min left.`}</span>}
  </p>;
}
