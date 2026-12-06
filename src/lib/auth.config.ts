// Edge-safe half of the Auth.js config. middleware.ts imports THIS file only, because
// middleware runs on the Edge runtime where bcryptjs and Prisma are not available.
import type { NextAuthConfig } from "next-auth";

export const authConfig = {
  pages: { signIn: "/login" },
  session: { strategy: "jwt", maxAge: 60 * 60 * 8 }, // 8 hour working shift
  providers: [], // real providers are added in auth.ts (Node runtime)
  callbacks: {
    // Used by middleware: anonymous visitors are bounced to /login.
    authorized({ auth, request }) {
      const isLogin = request.nextUrl.pathname.startsWith("/login");
      const loggedIn = !!auth?.user;
      if (isLogin) return loggedIn ? Response.redirect(new URL("/", request.nextUrl)) : true;
      return loggedIn;
    },
  },
} satisfies NextAuthConfig;
