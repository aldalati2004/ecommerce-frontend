import { expireSession } from "@/features/auth/session-expired";
import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { panelSessionCookie, staffCookie } from "@/features/auth/session";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { getShopLocale } from "@/shared/i18n/current-locale";
import { ownerSession, type ManagedStore } from "./owner-session";
import { managerSession } from "./session";
import type { Branch, Manager } from "./types";
import type { Area, Module, Operation, Scope } from "./operations-model";

type StaffWorkspace = {
  user: Manager["user"];
  permissions: string[];
  store: Branch;
  branches: Branch[];
  workspace: "branch-manager" | "accountant" | "cashier";
};

const staffLabels = { "branch-manager": "مدير الفرع", accountant: "محاسب الفرع", cashier: "الكاشير" };

export async function staffSession() {
  const token = (await cookies()).get(staffCookie)?.value;
  if (!token) redirect("/login");
  try {
    const staff = await laravel<StaffWorkspace>("admin/staff-workspace", { token });
    return { token, staff };
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(staffCookie);
    if (error instanceof LaravelError && error.status === 403) redirect("/login?denied=1");
    throw error;
  }
}

type Identity = {
  branchManager?: boolean;
  token: string; user: Manager["user"]; label: string;
  stores: (Branch & { branches: Branch[] })[]; permissions: string[]; visaSandbox: boolean;
};

async function operationIdentity(area: Area): Promise<Identity> {
  if (area === "owner") {
    const { owner, token } = await ownerSession();
    const stores = await laravel<ManagedStore[]>("admin/stores", { token });
    return { token, user: owner.user, label: "السوبر أدمن", stores, permissions: [], visaSandbox: !!owner.visa_sandbox };
  }
  if (area === "manager") {
    const { manager, token } = await managerSession();
    return { token, user: manager.user, label: "مدير المتجر", stores: [{ ...manager.store, branches: manager.branches }], permissions: manager.permissions, visaSandbox: !!manager.visa_sandbox };
  }
  const { staff, token } = await staffSession();
  return { token, user: staff.user, label: staffLabels[staff.workspace], branchManager: staff.workspace === "branch-manager", stores: [{ ...staff.store, branches: staff.branches }], permissions: staff.permissions, visaSandbox: false };
}

export async function operationsContext(area: Area, requested: Partial<Scope>) {
  let identity: Identity;
  const locale = await getShopLocale();
  try {
    identity = await operationIdentity(area);
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(panelSessionCookie[area]);
    throw error;
  }
  const store = requested.store ? identity.stores.find(({ slug }) => slug === requested.store) : identity.stores[0];
  if (!store) notFound();
  const branch = requested.branch
    ? store.branches.find(({ slug }) => slug === requested.branch)
    : store.branches.find(({ slug }) => slug === "main") ?? store.branches[0];
  if (!branch) notFound();
  return { ...identity, area, locale, store, branch, scope: { store: store.slug, branch: branch.slug } };
}

export type OperationsContext = Awaited<ReturnType<typeof operationsContext>>;

export function allowed(context: OperationsContext, rule: Pick<Module | Operation, "ownerOnly" | "staffAllowed" | "permission">) {
  if (context.area === "owner") return true;
  if (rule.ownerOnly || (context.area === "staff" && !rule.staffAllowed)) return false;
  return !rule.permission || context.permissions.includes(rule.permission);
}

export function resourcePath(path: string, context: OperationsContext, { id, sub, target }: { id?: number; sub?: number; target?: number } = {}) {
  const values = { id, sub, target, store: context.store.id };
  return path.replace(/:(id|sub|target|store)/g, (_, key: keyof typeof values) => {
    const value = values[key];
    if (!value || !Number.isSafeInteger(value) || value < 1) notFound();
    return String(value);
  });
}
