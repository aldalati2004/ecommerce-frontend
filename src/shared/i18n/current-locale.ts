import "server-only";
import { cookies } from "next/headers";
import { localeCookie, shopLocale } from "./locale";

export async function getShopLocale() {
  return shopLocale((await cookies()).get(localeCookie)?.value);
}
