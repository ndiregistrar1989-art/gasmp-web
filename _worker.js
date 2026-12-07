const UPSTREAM = "https://65b05146.rank-gasmp.pages.dev";
const RAW = "https://raw.githubusercontent.com/ndiregistrar1989-art/gasmp-web/main/";
const LEGACY_ASSETS = "recovery/legacy/GASMP-Website-Repo/assets/";

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    const path = incoming.pathname;

    if (path === "/.netlify/functions/assistant") {
      return Response.json({
        mode: "guide",
        answer: "The live GASMP Helper is running in guide mode on Cloudflare. For questions outside its built-in answers, contact staff through the official Discord: https://discord.gg/kENq5wwWjZ."
      });
    }

    if (path === "/arena" || path.startsWith("/arena/") || path.startsWith("/api/") || path === "/api" || path.startsWith("/overlay/")) {
      const suffix = path === "/arena" ? "/" : path.startsWith("/arena/") ? path.slice(6) : path;
      const target = new URL(suffix + incoming.search, UPSTREAM);
      const headers = new Headers(request.headers);
      headers.delete("host");
      headers.delete("content-length");
      headers.delete("accept-encoding");
      return fetch(new Request(target, { method: request.method, headers, body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body, redirect: "manual" }));
    }

    if (path.startsWith("/assets/")) {
      const relative = path.slice("/assets/".length);
      const rootAsset = ["gasmp-hero.webp", "gasmp-market.webp"].includes(relative);
      const target = RAW + (rootAsset ? "assets/" : LEGACY_ASSETS) + relative.split("/").map(encodeURIComponent).join("/");
      const response = await fetch(target, { cf: { cacheTtl: 86400, cacheEverything: true } });
      if (!response.ok) return new Response("Asset not found", { status: response.status });
      const headers = new Headers(response.headers);
      headers.set("cache-control", "public, max-age=86400, s-maxage=604800");
      headers.set("access-control-allow-origin", "*");
      return new Response(response.body, { status: response.status, headers });
    }

    return env.ASSETS.fetch(request);
  }
};
