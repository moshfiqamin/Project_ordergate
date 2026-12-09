// COMMON WORKFLOW 1 - stale session recovery.
// A sign-in cookie can outlive its user (account deleted or deactivated, or the demo database was
// re-seeded). The middleware only sees "a cookie exists", so sending that browser to /login would bounce
// straight back to "/" in an endless loop (Chrome: "page isn't working"). Here we clear the dead cookie
// first, then land on the sign-in page. The app layout redirects here when requireUser() fails.
import { signOut } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET() {
  await signOut({ redirectTo: "/login" });
}
