import { expireSession } from "@/features/auth/session-expired";
import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { laravel, LaravelError } from "@/shared/api/laravel";
import { managerCookie } from "@/features/auth/session";
import type { Manager } from "./types";

export async function managerSession() {
  const token = (await cookies()).get(managerCookie)?.value;
  if (!token) redirect("/login");

  try {
    const manager = await laravel<Manager>("admin/manager-session", { token });
    return { token, manager };
  } catch (error) {
    if (error instanceof LaravelError && error.status === 401) await expireSession(managerCookie);
    if (error instanceof LaravelError && error.status === 403) redirect("/login?denied=1");
    throw error;
  }
}
