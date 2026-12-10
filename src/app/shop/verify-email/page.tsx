import { AuthScreen } from "@/features/auth/auth-screen";
import type { SearchParams } from "@/features/catalog/catalog";

export default function VerifyEmailPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <AuthScreen mode="verify" searchParams={searchParams} />;
}
