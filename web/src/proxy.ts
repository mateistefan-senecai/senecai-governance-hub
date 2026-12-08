import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import authConfig from "@/lib/auth.config";
import { APP_ORIGIN, LANDING_SOURCE } from "@/lib/site";

// The old production address; everything there moves to actum.senecai.eu. Preview
// deployments have their own *.vercel.app hosts and are not redirected.
const OLD_HOST = "senecai-governance-hub.vercel.app";

// Uses the edge-safe config only (no Credentials provider, no Prisma
// import) — Proxy (formerly Middleware, renamed in Next.js 16) runs in
// the Edge runtime and can only validate the existing session
// cookie/JWT, not query the database.
const { auth } = NextAuth(authConfig);

export default auth((req) => {
  if (req.headers.get("host") === OLD_HOST) {
    return NextResponse.redirect(new URL(req.nextUrl.pathname + req.nextUrl.search, APP_ORIGIN), 308);
  }
  const isLoggedIn = !!req.auth;
  const pathname = req.nextUrl.pathname;
  const isAuthRoute = pathname.startsWith("/login");
  // "/" shows signed-out visitors the landing page (fetched from the SenecAI website,
  // see src/lib/site.ts; "/ro" is its Romanian version) and sends signed-in visitors to
  // /home, which routes them by role.
  // "/request-demo" is the landing page's form, public here; so is "/feedback", the
  // questionnaire sent to pilot users after a demo. "/invite/<token>" is where an
  // invitation link lands, before the invitee has an account; the password
  // reset pages serve someone who cannot sign in.
  const isPublicRoute =
    pathname === "/" ||
    pathname === "/ro" ||
    pathname === "/security" ||
    pathname === "/request-demo" ||
    pathname === "/feedback" ||
    pathname.startsWith("/invite/") ||
    pathname === "/forgot-password" ||
    pathname.startsWith("/reset-password/") ||
    isAuthRoute;

  if (pathname === "/ro") {
    return NextResponse.rewrite(`${LANDING_SOURCE}/ro`);
  }
  // The Security & data page, maintained with the landing page on the SenecAI website.
  if (pathname === "/security") {
    return NextResponse.rewrite(`${LANDING_SOURCE}/security`);
  }
  if (!isLoggedIn && pathname === "/") {
    return NextResponse.rewrite(LANDING_SOURCE);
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
  // Note: paths excluded here (api/auth, static files) are not redirected from OLD_HOST;
  // they only serve pages that already run on the new address.
  // "images" excluded too — public/images/* (the logo) must load for signed-out
  // visitors on /login and /request-demo; so are the landing page's files ("assets",
  // "apple-touch-icon.png", passed through in next.config.ts).
  matcher: ["/((?!api/auth|_next/static|_next/image|images|assets/|apple-touch-icon.png|favicon.ico).*)"],
};
