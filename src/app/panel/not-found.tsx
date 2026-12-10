import Link from "next/link";

export default function PanelNotFound() {
  return <main className="panel-login"><div className="panel-card panel-login-card">
    <h1>الصفحة غير متاحة</h1>
    <p>هالمسار خارج نطاق حسابك أو السجل غير موجود.</p>
    <Link href="/login" className="text-link">صفحة تسجيل الدخول</Link>
  </div></main>;
}
