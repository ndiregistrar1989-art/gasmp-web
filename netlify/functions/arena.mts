const UPSTREAM = "https://65b05146.rank-gasmp.pages.dev";

const ARENA_THEME = String.raw`
:root{
  --a:#c8f169;--a2:#9b8cff;--bg:#080b0a;--line:#29362f;
  --muted:#9aa89f;--text:#eef5ef;--surface:#101915;
  --surface2:#15211a;--surface3:#1b2a20;--shadow:0 24px 68px #0008;
  --radius:18px
}
body{
  color:var(--text)!important;
  font-family:"Space Grotesk",system-ui,sans-serif!important;
  background:
    radial-gradient(ellipse at 12% -8%,#c8f16918,transparent 34%),
    radial-gradient(ellipse at 90% 17%,#9b8cff12,transparent 31%),
    linear-gradient(145deg,#080b0a,#0d1510 55%,#080b0a)!important;
  background-attachment:fixed!important
}
body:before{
  opacity:.18!important;
  background-image:linear-gradient(#d9f0dc0b 1px,transparent 1px),linear-gradient(90deg,#d9f0dc0b 1px,transparent 1px)!important;
  background-size:52px 52px!important
}
.arena-header{
  border:1px solid #c8f1692a!important;border-radius:16px!important;
  background:#0a120eea!important;box-shadow:0 14px 45px #0007!important
}
.brand .logo{
  border:1px solid #c8f16960!important;border-radius:11px!important;
  background:linear-gradient(145deg,#d7f99b,#8eb94e)!important;
  color:#121b0c!important;box-shadow:0 8px 22px #c8f16927!important
}
.brand-copy small{color:#8fa18f!important}
.arena-nav>button,.nav-more>button{font-family:"Space Grotesk",sans-serif!important}
.arena-nav>button:hover,.nav-more>button:hover{color:#eff8e8!important}
.arena-nav>button.active,.nav-more>button[aria-expanded="true"]{
  border-color:#c8f16958!important;
  background:linear-gradient(120deg,#c8f1691e,#9b8cff10)!important;
  color:#f5ffe9!important
}
.nav-more-menu{
  border-color:#c8f16930!important;background:#0e1711f7!important
}
.nav-more-menu button:hover,.nav-more-menu button.active{
  background:#c8f16917!important;border-color:#c8f16937!important;color:#f5ffe9!important
}
.account-chip{
  border-color:#c8f16925!important;background:#ffffff05!important;color:#e7f0e7!important
}
.account-chip .avatar{
  border-color:#c8f16950!important;background:linear-gradient(145deg,#c8f169,#6d9b47)!important;color:#14200e!important
}
.hero{
  border:1px solid #c8f1693b!important;border-radius:22px!important;
  background:radial-gradient(ellipse at 92% 0%,#c8f16920,transparent 42%),linear-gradient(115deg,#121d15,#101a14 58%,#11191a)!important
}
.hero:before{
  background:radial-gradient(circle,#c8f1692b,#9b8cff10 44%,transparent 70%)!important
}
.hero:after{color:#c8f16916!important}
.hero>.pill,.pill{
  border-color:#c8f16948!important;background:#c8f16912!important;color:#d9f59d!important
}
.hero h1 em{color:var(--a)!important}
.eyebrow{color:#c8f169!important}
.card,.metric-card,.leaderboard-surface,.leaderboard-toolbar,.podium-card,
.staff-tabs,.auth-box,.auth-pitch{
  border-color:#c5e5c21c!important;
  background:linear-gradient(145deg,#152119fa,#0d1510f9)!important;
  box-shadow:0 16px 44px #0004!important
}
.card h2,.card h3,.section-heading h2,.leaderboard-summary h3,.auth-box h2{
  color:#edf6eb!important
}
.card:hover{border-color:#c8f16955!important}
.item,.quick-link,.staff-control-grid>div{
  border-color:#c5e5c21c!important;background:#ffffff05!important
}
.item:hover,.quick-link:hover{
  border-color:#c8f16943!important;background:#c8f1690b!important
}
.metric-card strong{color:#f1f7ec!important}
.metric-icon,.quick-link>span{
  border-color:#c8f1693d!important;background:#c8f16912!important;color:#d7f59a!important
}
.status-dot{color:#9fe4c8!important}.status-dot:before{
  background:#71d9bd!important;box-shadow:0 0 11px #71d9bd
}
.dash-welcome{
  border-color:#c8f1693e!important;
  background:radial-gradient(circle at 100% 0%,#c8f1691c,transparent 45%),linear-gradient(115deg,#18261a,#0e1711)!important
}
.dash-rank-orb{
  border-color:#c8f16945!important;background:linear-gradient(145deg,#243320,#152019)!important
}
.dash-rank-orb strong,.progress-caption span{color:#d5f88e!important}
.bar{background:#ffffff16!important}
.bar i{background:linear-gradient(90deg,#a7d65d,#d8f58f 55%,#9b8cff)!important}
.rank-step.completed span{
  border-color:#71d9bd55!important;background:#71d9bd16!important;color:#8fe8c9!important
}
.rank-step.current span{
  border-color:#d7f99b!important;background:#c8f169!important;color:#11190d!important;
  box-shadow:0 0 22px #c8f16935!important
}
.podium-card{
  background:linear-gradient(150deg,#1b2a20,#101915)!important
}
.podium-card.podium-1{
  border-color:#c8f16975!important;
  background:linear-gradient(150deg,#3243237a,#142017)!important;
  box-shadow:0 12px 35px #c8f16912!important
}
.podium-crown,.table-position{color:#d7f99b!important}
.podium-avatar{border-color:#c8f16970!important}
.podium-tier,.rank-chip{
  border-color:#c8f16945!important;background:#c8f16912!important;color:#d8f39d!important
}
.lb-table-wrap,table{border-color:#c5e5c21c!important}
.lb-table th,th{background:#1b2a20!important;color:#b9cdb6!important}
.lb-table td,td{border-color:#c5e5c214!important;color:#dce9dc!important}
.lb-table tbody tr:hover,tr:hover td{background:#c8f1690d!important}
.staff-tabs button.active{
  background:#c8f16917!important;border-color:#c8f16942!important;color:#edfade!important
}
.staff-selected{border-color:#c8f16932!important;background:#101b14!important}
button{
  border-color:#c5e5c225!important;border-radius:10px!important;
  background:linear-gradient(145deg,#203026,#152119)!important;color:#e4eee3!important
}
button:hover{border-color:#c8f16975!important}
button.primary,button.primary:hover,button.primary:focus,
.auth-tabs button.primary{
  background:linear-gradient(115deg,#d8f58f,#a6d65b)!important;
  border-color:#e3ffa8!important;color:#12200c!important;
  box-shadow:0 8px 24px #c8f16925,inset 0 1px #fff8!important
}
input,textarea,select,.auth-box input,#authform input{
  border-color:#c5e5c225!important;border-radius:10px!important;
  background:#09110c!important;color:#edf5ec!important
}
input:focus,textarea:focus,select:focus,.auth-box input:focus,#authform input:focus{
  border-color:#c8f169!important;box-shadow:0 0 0 4px #c8f16918!important
}
label,.auth-box label{color:#c7d6c5!important}
input::placeholder,textarea::placeholder{color:#718174!important}
.auth-pitch{
  border-color:#c8f16942!important;
  background:radial-gradient(ellipse at 90% 0%,#c8f1691f,transparent 42%),linear-gradient(145deg,#1a291c,#101a13 68%,#111c18)!important
}
.auth-pitch:after{color:#c8f16917!important}
.auth-pitch h1 span{color:#d8f58f!important}
.auth-pitch .step>b{
  border-color:#c8f16945!important;background:#c8f16916!important;color:#ddf8a8!important
}
.auth-tabs{border-color:#c5e5c220!important;background:#09110c!important}
.auth-tabs button{color:#9ead9b!important}
.auth-tabs button.primary{color:#12200c!important}
.auth-foot{border-color:#ffffff16!important;color:#92a58f!important}
.auth-message:not(:empty){
  border-color:#ff879033!important;background:#ff87900b!important;color:#ffb0b5!important
}
.profile-head>.avatar{border-color:#c8f16970!important}
.toast{border-color:#c8f1695a!important;background:#101b14f7!important}
.arena-scroll-progress{background:linear-gradient(90deg,#c8f169,#9b8cff)!important;box-shadow:0 0 15px #c8f16954!important}
.arena-back-top{
  border-color:#c8f16955!important;background:#101a14ee!important;color:#d8f59b!important
}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{
  outline:2px solid #d8f59b!important
}
body.theme-light .arena-header{border-color:#ced9cf!important}
body.theme-light .card,body.theme-light .metric-card,body.theme-light .leaderboard-toolbar,
body.theme-light .leaderboard-surface,body.theme-light .staff-tabs,body.theme-light .auth-box{
  background:linear-gradient(145deg,#fff,#f3f7f1)!important;border-color:#d4dfd2!important;color:#18251c!important
}
body.theme-light .card h2,body.theme-light .metric-card strong,body.theme-light .section-heading h2,
body.theme-light .leaderboard-summary h3,body.theme-light .auth-box h2{color:#18251c!important}
body.theme-light .item,body.theme-light .quick-link,body.theme-light .staff-control-grid>div{
  background:#f1f5ef!important;border-color:#dce5d8!important
}
body.theme-light input,body.theme-light textarea,body.theme-light select{
  background:#fff!important;color:#152318!important;border-color:#c8d7c3!important
}
body.theme-light label,body.theme-light .auth-box label{color:#425647!important}
body.theme-light .dash-welcome{
  background:radial-gradient(circle at 100% 0%,#c8f16920,transparent 45%),linear-gradient(115deg,#fff,#f0f5ec)!important;border-color:#d4e5b2!important
}
body.theme-light .dash-rank-orb{background:linear-gradient(145deg,#f8ffed,#e9f0e3)!important;border-color:#d8e8bd!important}
body.theme-light .dash-rank-orb strong{color:#658b34!important}
@media(max-width:760px){
  .arena-header{border-radius:14px!important}
  .arena-nav{scrollbar-width:none}
  .card{border-radius:15px!important}
}
`;

export default async (request: Request) => {
  const incoming = new URL(request.url);
  const suffix = incoming.pathname === "/arena" ? "/" : incoming.pathname.slice("/arena".length) || "/";
  const target = new URL(suffix, UPSTREAM);
  target.search = incoming.search;

  const headers = new Headers(request.headers);
  headers.delete("host");
  headers.delete("content-length");
  headers.delete("accept-encoding");

  try {
    const method = request.method.toUpperCase();
    const body = method === "GET" || method === "HEAD" ? undefined : await request.arrayBuffer();
    const upstream = await fetch(target, { method, headers, body, redirect: "manual" });
    const responseHeaders = new Headers(upstream.headers);
    responseHeaders.delete("content-length");
    responseHeaders.delete("content-encoding");
    responseHeaders.delete("transfer-encoding");
    responseHeaders.set("cache-control", "no-store");

    let responseBody: BodyInit | null = upstream.body;
    const contentType = responseHeaders.get("content-type") || "";
    if (method === "GET" && contentType.includes("text/html")) {
      const source = await upstream.text();
      const injection = `<style id="gasmp-unified-arena-theme">${ARENA_THEME}</style>`;
      const themed = source.includes("</head>")
        ? source.replace("</head>", injection + "</head>")
        : source.replace("<body", injection + "<body");
      responseBody = themed;
      responseHeaders.set("content-type", "text/html; charset=utf-8");
    }
    if (method === "HEAD" || upstream.status === 204 || upstream.status === 304) {
      responseBody = null;
    }
    return new Response(responseBody, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders
    });
  } catch (error) {
    console.error("GASMP Arena proxy failed:", String(error));
    return Response.json({ error: "GASMP Arena is temporarily unavailable. Please try again." }, { status: 502 });
  }
};

export const config = {
  path: ["/arena", "/arena/*"]
};
