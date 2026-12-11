export type ErrorPayload = {
  message?: string;
  code?: string;
  verification_email?: string;
  errors?: Record<string, string[]>;
};

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function retryAfter(value: string | null, now = Date.now()): number | undefined {
  if (!value) return;
  const timestamp = /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value);
  return Number.isFinite(timestamp) ? Math.max(now, timestamp) : undefined;
}

export function errorPayload(value: unknown): ErrorPayload {
  if (!isRecord(value)) return {};
  const errors: Record<string, string[]> = {};
  if (isRecord(value.errors)) {
    for (const [field, messages] of Object.entries(value.errors)) {
      if (Array.isArray(messages) && messages.every((message) => typeof message === "string")) errors[field] = messages;
    }
  }
  return {
    message: typeof value.message === "string" ? value.message : undefined,
    code: typeof value.code === "string" ? value.code : undefined,
    verification_email: typeof value.verification_email === "string" ? value.verification_email : undefined,
    errors,
  };
}

export class LaravelError extends Error {
  constructor(public status: number, public payload: ErrorPayload = {}, public retryAt?: number, public timedOut = false) {
    super(status >= 400 && status < 500 ? payload.message ?? "Request rejected" : "Service unavailable");
  }
}
