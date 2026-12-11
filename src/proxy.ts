import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, WHO_COOKIE, authToken } from "@/lib/authhash";

export async function proxy(request: NextRequest) {
  const auth = request.cookies.get(AUTH_COOKIE)?.value;
  const who = request.cookies.get(WHO_COOKIE)?.value;
  if (auth && who && auth === (await authToken())) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

export const config = {
  // /login and static assets are excluded.
  matcher: ["/((?!login|_next/static|_next/image|favicon\\.ico|.*\\..*).*)"],
};
