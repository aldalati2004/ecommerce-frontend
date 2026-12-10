export type Area = "owner" | "manager" | "staff";
export type Scope = { store: string; branch: string };
export type Row = Record<string, unknown>;
export type Option = readonly [value: string, label: string];
export type Field = {
  key: string; label: string; type?: string; options?: readonly Option[];
  literalOptions?: boolean;
  required?: boolean; optionalOnEdit?: boolean; editOnly?: boolean; nullable?: boolean;
  maxLength?: number; minLength?: number; pattern?: string; placeholder?: string;
};
export type Operation = {
  method: "POST" | "PUT" | "PATCH" | "DELETE"; path: string; permission?: string;
  label: string; fields?: Field[]; confirm?: boolean; fixed?: Record<string, unknown>;
  ownerOnly?: boolean; staffAllowed?: boolean; record?: boolean; result?: boolean;
};
export type Module = {
  title: string; group: string; scope: "platform" | "store" | "branch"; permission?: string;
  ownerOnly?: boolean; staffAllowed?: boolean; list?: string; show?: string; id?: string;
  columns?: readonly Option[]; detail?: readonly Option[]; filters?: readonly Option[]; sorts?: readonly Option[];
  actions?: Record<string, Operation>;
};

export const areaPaths: Record<Area, string> = { owner: "/panel/owner/operations", manager: "/panel/operations", staff: "/panel/staff" };

export function getField(row: Row, path: string): unknown {
  return path.split(".").reduce<unknown>((value, key) =>
    value && typeof value === "object" ? (value as Row)[key] : undefined, row);
}
