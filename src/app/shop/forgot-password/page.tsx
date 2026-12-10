import { AuthScreen } from "@/features/auth/auth-screen";
import type { SearchParams } from "@/features/catalog/catalog";

export default function ForgotPassword({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <AuthScreen mode="forgot" searchParams={searchParams} />;
}
