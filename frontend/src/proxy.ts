import { NextResponse, type NextRequest } from "next/server";

// Must match SESSION_COOKIE in backend/app/core/security.py.
const SESSION_COOKIE = "ab_session";

// Optimistic check only: the API verifies the session on every request.
export function proxy(request: NextRequest) {
  if (request.cookies.has(SESSION_COOKIE)) return NextResponse.next();
  const login = new URL("/login", request.url);
  login.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
