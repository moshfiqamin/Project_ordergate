"use server";
// =============================================================================
// COMMON WORKFLOW 1 - Login and Logout (server actions).
// loginAction runs on the server: it asks Auth.js to verify email + password (see
// lib/auth.ts). Logout ends the session cookie so the old session cannot be reused.
// =============================================================================
import { AuthError } from "next-auth";
import { signIn, signOut } from "@/lib/auth";

export type LoginState = { error?: string };

export async function loginAction(_prev: LoginState, form: FormData): Promise<LoginState> {
  try {
    await signIn("credentials", {
      email: String(form.get("email") ?? ""),
      password: String(form.get("password") ?? ""),
      redirectTo: "/",
    });
    return {};
  } catch (e) {
    // Only a bad-credentials AuthError becomes a message. A successful sign-in works by
    // THROWING a redirect, which must be re-thrown so Next.js can perform it.
    if (e instanceof AuthError) return { error: "Email or password is incorrect, or the account is deactivated." };
    throw e;
  }
}

export async function logoutAction() {
  await signOut({ redirectTo: "/login" });
}
