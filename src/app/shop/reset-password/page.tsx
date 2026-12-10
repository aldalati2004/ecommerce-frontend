import { AuthScreen } from "@/features/auth/auth-screen";
import type { SearchParams } from "@/features/catalog/catalog";

export default function ResetPassword({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <AuthScreen mode="reset" searchParams={searchParams} />;
}
