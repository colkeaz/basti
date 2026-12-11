import { NextResponse, type NextRequest } from "next/server";

export function proxy(request: NextRequest) {
  if (process.env.BASTI_LOCAL_RELEASE !== "1") return NextResponse.next();
  const host = request.headers.get("host");
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (host !== "127.0.0.1:3000" || (origin && origin !== "http://127.0.0.1:3000") ||
    site === "cross-site" || site === "same-site") {
    return new NextResponse("Open Basti at http://127.0.0.1:3000.", { status: 403 });
  }
  return NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
