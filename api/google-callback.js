// Google sends the person back here after they choose their account. There is no sign-in on this
// request, so nothing is read or written: the one-time code is handed to the app page, which is
// signed in and finishes the exchange itself.
export function GET(request) {
  const u = new URL(request.url), code = u.searchParams.get("code") || "", state = u.searchParams.get("state") || "";
  const err = u.searchParams.get("error") || "";
  const q = new URLSearchParams(err ? { error: err } : { code, state });
  return new Response(null, { status: 302, headers: { Location: `/app#google?${q}`, "Cache-Control": "no-store" } });
}
