import { staffCookie } from "@/features/auth/session";
import { clearExpiredSession } from "@/features/auth/session-expired";

export const GET = clearExpiredSession(staffCookie);
