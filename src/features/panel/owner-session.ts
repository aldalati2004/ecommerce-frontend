import { expireSession } from "@/features/auth/session-expired";
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { customerCookie, managerCookie, ownerCookie } from "@/features/auth/session";
import type { Branch, Manager } from "./types";

export type ManagedStore = Branch & {
  branches: Branch[];
  manager: Manager["user"] | null;
};

export async function ownerSession() {
  const jar = await cookies();
  const token = jar.get(ownerCookie)?.value;
  if (!token) redirect(jar.has(managerCookie) || jar.has(customerCookie) ? "/login?denied=1" : "/login");

  try {
    const owner = await laravel<{ user: Manager["user"]; role: "super_admin"; visa_sandbox?: boolean }>("admin/owner-session", { token });
    return { token, owner };
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(ownerCookie);
    if (error instanceof LaravelError && error.status === 403) redirect("/login?denied=1");
    throw error;
  }
}
