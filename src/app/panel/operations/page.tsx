import { OperationsScreen } from "@/features/panel/operations";

export default function StoreOperations({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <OperationsScreen area="manager" searchParams={searchParams} />;
}
