"use client";

export default function PanelError({ reset }: { reset: () => void }) {
  return <main className="panel-login"><div className="panel-card panel-login-card">
    <h1>تعذّر فتح لوحة الإدارة</h1>
    <button className="button primary" onClick={reset}>إعادة المحاولة</button>
  </div></main>;
}
