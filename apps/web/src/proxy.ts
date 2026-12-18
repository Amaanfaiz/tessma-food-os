import { NextResponse, type NextRequest } from "next/server";
import { previewDecision } from "@/lib/preview-gate";

/**
 * Preview password: when PREVIEW_PASSWORD is set, every page, file and server action asks for it
 * (the browser's own sign-in box). For sharing the prototype on a temporary public link; see docs/demo.md.
 * Not a replacement for staff sign-in, which every staff page and action still checks itself.
 */
export function proxy(request: NextRequest) {
  const decision = previewDecision(process.env.PREVIEW_PASSWORD, request.headers.get("authorization"));
  if (decision === "open") return NextResponse.next();
  if (decision === "allow") {
    const response = NextResponse.next();
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    return response;
  }
  if (decision === "misconfigured") {
    console.error("PREVIEW_PASSWORD is too short, so the site is closed. See .env.example.");
    return new NextResponse("This preview is closed.", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  return new NextResponse("This preview needs a password.", {
    status: 401,
    headers: {
      "WWW-Authenticate": 'Basic realm="Tessma Food OS preview", charset="UTF-8"',
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
