import type { Metadata } from "next";
import { ProtectedHistory } from "@/features/panel/protected-history";
import "./panel.css";
import "./owner/owner.css";
import "./workspace.css";
import "./commerce.css";

export const metadata: Metadata = {
  title: "إدارة المتجر",
  robots: { index: false, follow: false },
};

export default function PanelLayout({ children }: { children: React.ReactNode }) {
  return <div dir="rtl" lang="ar" className="store-panel"><ProtectedHistory />{children}</div>;
}
