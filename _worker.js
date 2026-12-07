const RANK_ORIGIN = "https://rank-gasmp.pages.dev";
const ARENA_THEME = "\n:root{\n  --a:#c8f169;--a2:#9b8cff;--bg:#080b0a;--line:#29362f;\n  --muted:#9aa89f;--text:#eef5ef;--surface:#101915;\n  --surface2:#15211a;--surface3:#1b2a20;--shadow:0 24px 68px #0008;\n  --radius:18px\n}\nbody{\n  color:var(--text)!important;\n  font-family:\"Space Grotesk\",system-ui,sans-serif!important;\n  background:\n    radial-gradient(ellipse at 12% -8%,#c8f16918,transparent 34%),\n    radial-gradient(ellipse at 90% 17%,#9b8cff12,transparent 31%),\n    linear-gradient(145deg,#080b0a,#0d1510 55%,#080b0a)!important;\n  background-attachment:fixed!important\n}\nbody:before{\n  opacity:.18!important;\n  background-image:linear-gradient(#d9f0dc0b 1px,transparent 1px),linear-gradient(90deg,#d9f0dc0b 1px,transparent 1px)!important;\n  background-size:52px 52px!important\n}\n.arena-header{\n  border:1px solid #c8f1692a!important;border-radius:16px!important;\n  background:#0a120eea!important;box-shadow:0 14px 45px #0007!important\n}\n.brand .logo{\n  border:1px solid #c8f16960!important;border-radius:11px!important;\n  background:linear-gradient(145deg,#d7f99b,#8eb94e)!important;\n  color:#121b0c!important;box-shadow:0 8px 22px #c8f16927!important\n}\n.brand-copy small{color:#8fa18f!important}\n.arena-nav>button,.nav-more>button{font-family:\"Space Grotesk\",sans-serif!important}\n.arena-nav>button:hover,.nav-more>button:hover{color:#eff8e8!important}\n.arena-nav>button.active,.nav-more>button[aria-expanded=\"true\"]{\n  border-color:#c8f16958!important;\n  background:linear-gradient(120deg,#c8f1691e,#9b8cff10)!important;\n  color:#f5ffe9!important\n}\n.nav-more-menu{\n  border-color:#c8f16930!important;background:#0e1711f7!important\n}\n.nav-more-menu button:hover,.nav-more-menu button.active{\n  background:#c8f16917!important;border-color:#c8f16937!important;color:#f5ffe9!important\n}\n.account-chip{\n  border-color:#c8f16925!important;background:#ffffff05!important;color:#e7f0e7!important\n}\n.account-chip .avatar{\n  border-color:#c8f16950!important;background:linear-gradient(145deg,#c8f169,#6d9b47)!important;color:#14200e!important\n}\n.hero{\n  border:1px solid #c8f1693b!important;border-radius:22px!important;\n  background:radial-gradient(ellipse at 92% 0%,#c8f16920,transparent 42%),linear-gradient(115deg,#121d15,#101a14 58%,#11191a)!important\n}\n.hero:before{\n  background:radial-gradient(circle,#c8f1692b,#9b8cff10 44%,transparent 70%)!important\n}\n.hero:after{color:#c8f16916!important}\n.hero>.pill,.pill{\n  border-color:#c8f16948!important;background:#c8f16912!important;color:#d9f59d!important\n}\n.hero h1 em{color:var(--a)!important}\n.eyebrow{color:#c8f169!important}\n.card,.metric-card,.leaderboard-surface,.leaderboard-toolbar,.podium-card,\n.staff-tabs,.auth-box,.auth-pitch{\n  border-color:#c5e5c21c!important;\n  background:linear-gradient(145deg,#152119fa,#0d1510f9)!important;\n  box-shadow:0 16px 44px #0004!important\n}\n.card h2,.card h3,.section-heading h2,.leaderboard-summary h3,.auth-box h2{\n  color:#edf6eb!important\n}\n.card:hover{border-color:#c8f16955!important}\n.item,.quick-link,.staff-control-grid>div{\n  border-color:#c5e5c21c!important;background:#ffffff05!important\n}\n.item:hover,.quick-link:hover{\n  border-color:#c8f16943!important;background:#c8f1690b!important\n}\n.metric-card strong{color:#f1f7ec!important}\n.metric-icon,.quick-link>span{\n  border-color:#c8f1693d!important;background:#c8f16912!important;color:#d7f59a!important\n}\n.status-dot{color:#9fe4c8!important}.status-dot:before{\n  background:#71d9bd!important;box-shadow:0 0 11px #71d9bd\n}\n.dash-welcome{\n  border-color:#c8f1693e!important;\n  background:radial-gradient(circle at 100% 0%,#c8f1691c,transparent 45%),linear-gradient(115deg,#18261a,#0e1711)!important\n}\n.dash-rank-orb{\n  border-color:#c8f16945!important;background:linear-gradient(145deg,#243320,#152019)!important\n}\n.dash-rank-orb strong,.progress-caption span{color:#d5f88e!important}\n.bar{background:#ffffff16!important}\n.bar i{background:linear-gradient(90deg,#a7d65d,#d8f58f 55%,#9b8cff)!important}\n.rank-step.completed span{\n  border-color:#71d9bd55!important;background:#71d9bd16!important;color:#8fe8c9!important\n}\n.rank-step.current span{\n  border-color:#d7f99b!important;background:#c8f169!important;color:#11190d!important;\n  box-shadow:0 0 22px #c8f16935!important\n}\n.podium-card{\n  background:linear-gradient(150deg,#1b2a20,#101915)!important\n}\n.podium-card.podium-1{\n  border-color:#c8f16975!important;\n  background:linear-gradient(150deg,#3243237a,#142017)!important;\n  box-shadow:0 12px 35px #c8f16912!important\n}\n.podium-crown,.table-position{color:#d7f99b!important}\n.podium-avatar{border-color:#c8f16970!important}\n.podium-tier,.rank-chip{\n  border-color:#c8f16945!important;background:#c8f16912!important;color:#d8f39d!important\n}\n.lb-table-wrap,table{border-color:#c5e5c21c!important}\n.lb-table th,th{background:#1b2a20!important;color:#b9cdb6!important}\n.lb-table td,td{border-color:#c5e5c214!important;color:#dce9dc!important}\n.lb-table tbody tr:hover,tr:hover td{background:#c8f1690d!important}\n.staff-tabs button.active{\n  background:#c8f16917!important;border-color:#c8f16942!important;color:#edfade!important\n}\n.staff-selected{border-color:#c8f16932!important;background:#101b14!important}\nbutton{\n  border-color:#c5e5c225!important;border-radius:10px!important;\n  background:linear-gradient(145deg,#203026,#152119)!important;color:#e4eee3!important\n}\nbutton:hover{border-color:#c8f16975!important}\nbutton.primary,button.primary:hover,button.primary:focus,\n.auth-tabs button.primary{\n  background:linear-gradient(115deg,#d8f58f,#a6d65b)!important;\n  border-color:#e3ffa8!important;color:#12200c!important;\n  box-shadow:0 8px 24px #c8f16925,inset 0 1px #fff8!important\n}\ninput,textarea,select,.auth-box input,#authform input{\n  border-color:#c5e5c225!important;border-radius:10px!important;\n  background:#09110c!important;color:#edf5ec!important\n}\ninput:focus,textarea:focus,select:focus,.auth-box input:focus,#authform input:focus{\n  border-color:#c8f169!important;box-shadow:0 0 0 4px #c8f16918!important\n}\nlabel,.auth-box label{color:#c7d6c5!important}\ninput::placeholder,textarea::placeholder{color:#718174!important}\n.auth-pitch{\n  border-color:#c8f16942!important;\n  background:radial-gradient(ellipse at 90% 0%,#c8f1691f,transparent 42%),linear-gradient(145deg,#1a291c,#101a13 68%,#111c18)!important\n}\n.auth-pitch:after{color:#c8f16917!important}\n.auth-pitch h1 span{color:#d8f58f!important}\n.auth-pitch .step>b{\n  border-color:#c8f16945!important;background:#c8f16916!important;color:#ddf8a8!important\n}\n.auth-tabs{border-color:#c5e5c220!important;background:#09110c!important}\n.auth-tabs button{color:#9ead9b!important}\n.auth-tabs button.primary{color:#12200c!important}\n.auth-foot{border-color:#ffffff16!important;color:#92a58f!important}\n.auth-message:not(:empty){\n  border-color:#ff879033!important;background:#ff87900b!important;color:#ffb0b5!important\n}\n.profile-head>.avatar{border-color:#c8f16970!important}\n.toast{border-color:#c8f1695a!important;background:#101b14f7!important}\n.arena-scroll-progress{background:linear-gradient(90deg,#c8f169,#9b8cff)!important;box-shadow:0 0 15px #c8f16954!important}\n.arena-back-top{\n  border-color:#c8f16955!important;background:#101a14ee!important;color:#d8f59b!important\n}\nbutton:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{\n  outline:2px solid #d8f59b!important\n}\nbody.theme-light .arena-header{border-color:#ced9cf!important}\nbody.theme-light .card,body.theme-light .metric-card,body.theme-light .leaderboard-toolbar,\nbody.theme-light .leaderboard-surface,body.theme-light .staff-tabs,body.theme-light .auth-box{\n  background:linear-gradient(145deg,#fff,#f3f7f1)!important;border-color:#d4dfd2!important;color:#18251c!important\n}\nbody.theme-light .card h2,body.theme-light .metric-card strong,body.theme-light .section-heading h2,\nbody.theme-light .leaderboard-summary h3,body.theme-light .auth-box h2{color:#18251c!important}\nbody.theme-light .item,body.theme-light .quick-link,body.theme-light .staff-control-grid>div{\n  background:#f1f5ef!important;border-color:#dce5d8!important\n}\nbody.theme-light input,body.theme-light textarea,body.theme-light select{\n  background:#fff!important;color:#152318!important;border-color:#c8d7c3!important\n}\nbody.theme-light label,body.theme-light .auth-box label{color:#425647!important}\nbody.theme-light .dash-welcome{\n  background:radial-gradient(circle at 100% 0%,#c8f16920,transparent 45%),linear-gradient(115deg,#fff,#f0f5ec)!important;border-color:#d4e5b2!important\n}\nbody.theme-light .dash-rank-orb{background:linear-gradient(145deg,#f8ffed,#e9f0e3)!important;border-color:#d8e8bd!important}\nbody.theme-light .dash-rank-orb strong{color:#658b34!important}\n@media(max-width:760px){\n  .arena-header{border-radius:14px!important}\n  .arena-nav{scrollbar-width:none}\n  .card{border-radius:15px!important}\n}\n";
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };

function json(data, status=200) { return new Response(JSON.stringify(data), {status, headers:JSON_HEADERS}); }

async function proxyRequest(request, targetUrl, injectArenaTheme=false) {
  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("content-length");
  headers.delete("accept-encoding");
  const method = request.method.toUpperCase();
  const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer();
  const upstream = await fetch(targetUrl, {method, headers, body, redirect:"manual"});
  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.delete("content-length");
  responseHeaders.delete("content-encoding");
  responseHeaders.delete("transfer-encoding");
  responseHeaders.set("cache-control", "no-store");
  let responseBody = upstream.body;
  const contentType = responseHeaders.get("content-type") || "";
  if (injectArenaTheme && method === "GET" && contentType.includes("text/html")) {
    const source = await upstream.text();
    const injection = '<style id="gasmp-unified-arena-theme">' + ARENA_THEME + '</style>';
    responseBody = source.includes("</head>")
      ? source.replace("</head>", injection + "</head>")
      : source.replace("<body", injection + "<body");
    responseHeaders.set("content-type", "text/html; charset=utf-8");
  }
  if (method === "HEAD" || upstream.status === 204 || upstream.status === 304) responseBody = null;
  return new Response(responseBody, {status:upstream.status, statusText:upstream.statusText, headers:responseHeaders});
}

function helperAnswer(question) {
  const q = String(question || "").trim();
  if (/^(hi|hey|hello|yo|sup|good morning|good afternoon|good evening)[!. ]*$/i.test(q))
    return "Hey! Welcome to GASMP. What are you trying to do today — join the Minecraft server, check ranks, create an account, browse the Store, or get help?";
  if (/\b(join|connect|server|ip|address|minecraft|java)\b/i.test(q))
    return "To join GASMP, open Minecraft Java Edition → Multiplayer → Add Server. Enter gasmp.srein.fun as the server address, save it, then connect. The Play and Tutorials pages also have a video and voice walkthrough.";
  if (/\b(rank|star|stars|rookie|bronze|silver|gold|platinum|diamond|master|legend|mmr)\b/i.test(q))
    return "Arena career-star milestones are Rookie 10, Bronze 50, Silver 120, Gold 220, Platinum 350, Diamond 520, Master 750, Grandmaster 1,050, Champion 1,450 and Legend 2,000 stars. Survival ranks are separate. See the Ranks page for both.";
  if (/\b(sign.?up|register|account|login|log in|sign in|password)\b/i.test(q))
    return "Use Sign in or Sign up in the top navigation. Registration requires an email, a 3–24 character username using letters, numbers or underscores, and a password at least 10 characters long. New accounts complete player setup in Arena.";
  if (/\b(profile|avatar|picture|pfp|minecraft name|ign)\b/i.test(q))
    return "Open Profile and sign in to view your player identity and stats. Use the Arena to edit your avatar, display name, bio, Minecraft name and other profile details.";
  if (/\b(store|shop|crate|crates|key|keys|cosmetic|cosmetics|furniture|supporter|purchase|buy|price|payment)\b/i.test(q))
    return "The Store page shows supporter ranks, crates, keys, cosmetics and furniture. Purchases are handled through official GASMP Discord tickets. Ask staff to confirm current prices and availability before paying.";
  if (/\b(staff|moderator|admin|owner|report|rules|cheat|hacker|abuse|support)\b/i.test(q))
    return "For player reports, account issues or support, contact the official GASMP Discord: https://discord.gg/kENq5wwWjZ. Staff moderation tools require an approved role in Arena. Never share your password.";
  if (/\b(tutorial|guide|skin|skinsrestorer|video|voice)\b/i.test(q))
    return "Open Tutorials for the archived join video, written connection steps, voice narration and the SkinRestorer upload guide.";
  if (/\b(discord|community|event|friend|lobby|match|arena|pvp)\b/i.test(q))
    return "Join the official GASMP Discord at https://discord.gg/kENq5wwWjZ. Open the Arena for ranked matches, player profiles, leaderboards and community lobbies.";
  return "I don't have a verified answer for that yet. Ask about joining, Arena ranks, accounts, profiles, the Store, tutorials or staff support. For account-specific help, contact official GASMP Discord: https://discord.gg/kENq5wwWjZ.";
}

export default {
  async fetch(request, env) {
    const incoming = new URL(request.url);
    const path = incoming.pathname;
    try {
      // Ensure the Pages apex always resolves the published homepage asset.
      if ((path === "/" || path === "/index.html") && request.method === "GET") {
        const homepage = new Request(new URL("/index.html" + incoming.search, request.url), request);
        return await env.ASSETS.fetch(homepage);
      }
      if (path === "/assistant" && request.method === "POST") {
        let payload;
        try { payload = await request.json(); } catch { return json({error:"Send a question in JSON."},400); }
        const question = String(payload?.question || "").trim().slice(0,600);
        if (!question) return json({error:"Type a question first."},400);
        return json({answer:helperAnswer(question),mode:"guide"});
      }

      if (path === "/api" || path.startsWith("/api/") || path === "/overlay" || path.startsWith("/overlay/")) {
        const destination = new URL(incoming.pathname + incoming.search, RANK_ORIGIN);
        return await proxyRequest(request, destination, false);
      }

      if (path === "/arena" || path.startsWith("/arena/")) {
        const suffix = path === "/arena" ? "/" : path.slice("/arena".length);
        const destination = new URL(suffix + incoming.search, RANK_ORIGIN);
        return await proxyRequest(request, destination, true);
      }

      if (path.startsWith("/assets/tutorials/")) {
        const fileName = path.slice("/assets/tutorials/".length);
        const allowed = new Set(["gasmp-join-guide.mp4", "gasmp-skin-guide.mp4"]);
        if (!allowed.has(fileName)) return new Response("Not found", {status:404});
        const mediaUrl = "https://raw.githubusercontent.com/ndiregistrar1989-art/gasmp-web/main/recovery/legacy/GASMP-Website-Repo/assets/tutorials/" + fileName;
        const mediaHeaders = new Headers(request.headers);
        mediaHeaders.delete("host");
        const media = await fetch(new Request(mediaUrl, {method:request.method, headers:mediaHeaders, redirect:"follow"}));
        const outHeaders = new Headers(media.headers);
        outHeaders.set("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
        return new Response(media.body, {status:media.status, statusText:media.statusText, headers:outHeaders});
      }

      const cleanPages = {
        "/play":"/play.html",
        "/ranks":"/ranks.html",
        "/store":"/store.html",
        "/tutorial":"/tutorial.html",
        "/community":"/community.html",
        "/staff":"/staff.html",
        "/profile":"/profile.html"
      };
      const assetPath = cleanPages[path];
      if (assetPath && request.method === "GET") {
        const assetRequest = new Request(new URL(assetPath + incoming.search, request.url), request);
        return await env.ASSETS.fetch(assetRequest);
      }
      return await env.ASSETS.fetch(request);
    } catch (error) {
      console.error("GASMP Cloudflare Pages request failed:", String(error));
      return json({error:"GASMP is temporarily unavailable. Please try again."},502);
    }
  }
};