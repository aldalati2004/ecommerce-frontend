import { AuthScreen } from "@/features/auth/auth-screen";
import type { SearchParams } from "@/features/catalog/catalog";

export default function RegisterPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <AuthScreen mode="register" searchParams={searchParams} />;
}
