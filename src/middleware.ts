// Convenience gate: sends anonymous visitors to /login. NOT the security boundary -
// every Server Action re-checks the user and role (src/lib/rbac.ts).
import NextAuth from "next-auth";
import { authConfig } from "@/lib/auth.config";

export default NextAuth(authConfig).auth;

export const config = {
  // run on everything except Next internals, API auth routes and static images
  matcher: ["/((?!api/auth|api/cron|privacy|_next/static|_next/image|img|favicon.ico).*)"],
};
