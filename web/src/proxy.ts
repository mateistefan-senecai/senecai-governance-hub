import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import authConfig from "@/lib/auth.config";
import { LANDING_URL } from "@/lib/site";

// Uses the edge-safe config only (no Credentials provider, no Prisma
// import) — Proxy (formerly Middleware, renamed in Next.js 16) runs in
// the Edge runtime and can only validate the existing session
// cookie/JWT, not query the database.
const { auth } = NextAuth(authConfig);

export default auth((req) => {
  const isLoggedIn = !!req.auth;
  const pathname = req.nextUrl.pathname;
  const isAuthRoute = pathname.startsWith("/login");
  // "/" sends signed-out visitors to the landing page on senecai.eu (LANDING_URL) and
  // signed-in visitors to /home, which routes them by role.
  // "/request-demo" is the landing page's form, public here. "/invite/<token>" is where an
  // invitation link lands, before the invitee has an account; the password
  // reset pages serve someone who cannot sign in.
  const isPublicRoute =
    pathname === "/" ||
    pathname === "/request-demo" ||
    pathname.startsWith("/invite/") ||
    pathname === "/forgot-password" ||
    pathname.startsWith("/reset-password/") ||
    isAuthRoute;

  if (!isLoggedIn && pathname === "/") {
    return NextResponse.redirect(LANDING_URL);
  }

  if (!isLoggedIn && !isPublicRoute) {
    const url = new URL("/login", req.nextUrl.origin);
    url.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(url);
  }

  if (isLoggedIn && (pathname === "/" || isAuthRoute)) {
    return NextResponse.redirect(new URL("/home", req.nextUrl.origin));
  }

  return NextResponse.next();
});

export const config = {
  // "images" excluded too — public/images/* (the logo) must load for signed-out
  // visitors on /login and /request-demo.
  matcher: ["/((?!api/auth|_next/static|_next/image|images|favicon.ico).*)"],
};
