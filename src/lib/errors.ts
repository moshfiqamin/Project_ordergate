// Shared error type + the standard result shape every Server Action returns, so forms
// can show field-level messages without try/catch noise in the UI.
import { ZodError } from "zod";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { isNotFoundError } from "next/dist/client/components/not-found";

export class AppError extends Error {
  constructor(
    message: string,
    public code: "FORBIDDEN" | "UNAUTHENTICATED" | "VALIDATION" | "CONFLICT" | "NOT_FOUND" = "VALIDATION",
    public fieldErrors?: Record<string, string>,
  ) {
    super(message);
  }
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** Turn anything thrown inside an action into an ActionResult (never leaks stack traces). */
export function toFailure(e: unknown): { ok: false; error: string; fieldErrors?: Record<string, string> } {
  // redirect()/notFound() work by throwing; they must reach Next.js, not become an error message
  if (isRedirectError(e) || isNotFoundError(e)) throw e;
  if (e instanceof AppError) return { ok: false, error: e.message, fieldErrors: e.fieldErrors };
  if (e instanceof ZodError) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of e.issues) fieldErrors[issue.path.join(".") || "_"] ??= issue.message;
    return { ok: false, error: "Please fix the highlighted fields.", fieldErrors };
  }
  // Postgres CHECK / EXCLUDE violations from the db_guards migration
  const msg = e instanceof Error ? e.message : String(e);
  if (msg.includes("smv_no_overlap")) return { ok: false, error: "That effective date conflicts with an existing SMV version." };
  if (msg.includes("smv_positive")) return { ok: false, error: "SMV must be greater than zero." };
  if (msg.includes("Unique constraint failed")) return { ok: false, error: "That value already exists. It must be unique." };
  console.error("[action error]", e);
  return { ok: false, error: "Something went wrong. Please try again." };
}
