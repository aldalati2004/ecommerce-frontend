import { OperationsScreen } from "@/features/panel/operations";

export default function OwnerOperations({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <OperationsScreen area="owner" searchParams={searchParams} />;
}
