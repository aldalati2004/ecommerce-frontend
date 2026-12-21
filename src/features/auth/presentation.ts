import { latinDigits } from "@/shared/i18n/locale";

export function maskEmail(value?: string) {
  const [name, host] = value?.split("@") ?? [];
  if (!name || !host) return "•••";
  const dot = host.lastIndexOf(".");
  return latinDigits([...name][0] + "•••@" + [...host][0] + "•••" + (dot > 0 ? host.slice(dot) : ""));
}
