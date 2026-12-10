import { AuthScreen } from "@/features/auth/auth-screen";
import type { SearchParams } from "@/features/catalog/catalog";

export default function LoginPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <AuthScreen mode="login" searchParams={searchParams} />;
}
