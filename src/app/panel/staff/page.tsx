import { OperationsScreen } from "@/features/panel/operations";

export default function StaffOperations({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return <OperationsScreen area="staff" searchParams={searchParams} />;
}
