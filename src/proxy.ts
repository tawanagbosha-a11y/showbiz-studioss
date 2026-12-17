import { NextResponse, type NextRequest } from "next/server";

// First, cheap gate for /admin: no admin cookie → sign-in page.
// The real check (valid session, 2FA, idle timeout) runs in every admin page and Server Action.
const OPEN = ["/admin/login", "/admin/2fa", "/admin/setup"];

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const open = OPEN.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (!open && !request.cookies.has("sbz_admin")) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  const res = NextResponse.next();
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("X-Frame-Options", "DENY");
  return res;
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
