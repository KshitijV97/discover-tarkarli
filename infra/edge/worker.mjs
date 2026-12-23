// Puts discovertarkarli.com in front of Cloud Run, whose Mumbai region has no free custom domains.
// It only forwards: no caching, no logging, no data kept.
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.hostname.startsWith("www.")) {
      url.hostname = url.hostname.slice(4);
      return Response.redirect(url.toString(), 308);
    }
    const target = new URL(url.pathname + url.search, env.ORIGIN);
    const headers = new Headers(request.headers);
    // Sign-in, passkeys and tap counting need the address and visitor the browser really used.
    headers.set("x-forwarded-host", url.host);
    headers.set("x-forwarded-proto", "https");
    headers.set("x-forwarded-for", request.headers.get("cf-connecting-ip") ?? "");
    const res = await fetch(new Request(new Request(target, request), { headers, redirect: "manual" }));
    const location = res.headers.get("location");
    if (!location?.startsWith(target.origin)) return res;
    const out = new Response(res.body, res); // never send a visitor to the run.app address
    out.headers.set("location", url.origin + location.slice(target.origin.length));
    return out;
  },
};
