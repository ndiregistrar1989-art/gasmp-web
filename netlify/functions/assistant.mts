declare const Netlify: { env: { get(name: string): string | undefined } };
const FAQ: Array<{ match: RegExp; answer: string }> = [
  { match: /^(hi|hey|hello|yo|sup|good morning|good afternoon|good evening)[!. ]*$/i, answer: "Hey! Welcome to GASMP. What are you trying to do today — join the Minecraft server, check ranks, create an account, browse the Store, or get help?" },
  { match: /\b(join|connect|server|ip|address|minecraft|java)\b/i, answer: "To join GASMP, launch Minecraft Java Edition, open Multiplayer, choose Add Server, and enter gasmp.srein.fun. Save it, select GASMP, then connect. The homepage Tutorial section has a video and voice walkthrough." },
  { match: /\b(rank|star|stars|rookie|bronze|silver|gold|platinum|diamond|master|legend|mmr)\b/i, answer: "Arena career-star milestones are Rookie 10, Bronze 50, Silver 120, Gold 220, Platinum 350, Diamond 520, Master 750, Grandmaster 1,050, Champion 1,450, and Legend 2,000 stars. Survival ranks and Arena ranks are separate. Open /arena to see your live progression." },
  { match: /\b(sign.?up|register|account|login|log in|sign in|password)\b/i, answer: "Use the Sign in or Create account buttons on the homepage. Registration needs an email, a 3–24 character username (letters, numbers, underscores), and a password of at least 10 characters. New accounts continue through player setup in the Arena." },
  { match: /\b(profile|avatar|picture|pfp|minecraft name|ign)\b/i, answer: "Sign in to the GASMP Arena to edit your player profile. You can set your display name, avatar, bio, Minecraft username, region and other player details. Your existing Arena account stores your profile and progression." },
  { match: /\b(store|shop|crate|crates|key|keys|cosmetic|cosmetics|furniture|supporter|purchase|buy|price|payment)\b/i, answer: "The Store section previews supporter ranks, crates, keys, cosmetics and furniture. Purchases are coordinated through official GASMP Discord tickets. Ask staff to confirm current prices, availability and fulfilment before paying; the site does not promise automatic delivery." },
  { match: /\b(staff|moderator|admin|owner|report|rule|rules|cheat|hacker|abuse|support)\b/i, answer: "For player reports, urgent help or account issues, contact GASMP staff in the official Discord: https://discord.gg/kENq5wwWjZ. Staff-only match review and moderation tools are protected inside the Arena and require an approved role. Never share your password." },
  { match: /\b(tutorial|guide|skin|skinsrestorer|video|voice)\b/i, answer: "Open the Tutorial section on the homepage. It includes the join video, written steps, browser voice narration and a link to the SkinRestorer uploader." },
  { match: /\b(discord|community|event|friend|lobby|match|arena|pvp)\b/i, answer: "Join the official GASMP Discord at https://discord.gg/kENq5wwWjZ for announcements and support. For ranked PvP, profiles, matches, leaderboards, community lobbies and staff workflows, open the GASMP Arena." }
];
const systemPrompt = "You are the GASMP Network website helper. Be friendly and concise. Use only these verified facts: Java survival server address gasmp.srein.fun; account registration requires email, a 3–24 character username using letters/numbers/underscores, and password >=10 characters; Arena career-star milestones: Rookie 10, Bronze 50, Silver 120, Gold 220, Platinum 350, Diamond 520, Master 750, Grandmaster 1050, Champion 1450, Legend 2000; survival ranks and Arena ranks are separate; Arena accounts, profiles, leaderboards, player progression, matches and staff workflows use the existing Cloudflare Worker and D1 database; purchases are coordinated through official Discord tickets and staff must confirm current prices and availability; official Discord https://discord.gg/kENq5wwWjZ; staff tools require an approved role. Never invent live player counts, server status, ping, prices, item rewards, drop rates, rules or account details. Never ask for passwords, tokens or private information. For urgent or account-specific requests, direct the player to official Discord or the Arena.";
function guideAnswer(q: string): string {
  const item = FAQ.find(row => row.match.test(q));
  return item?.answer || "I don't have a verified answer for that yet. Try asking about joining, Arena ranks, creating an account, profiles, the store, tutorials or staff support. For account-specific help, contact official GASMP Discord: https://discord.gg/kENq5wwWjZ.";
}
export default async (request: Request) => {
  if (request.method !== "POST") return Response.json({ error: "Method not allowed." }, { status: 405 });
  let body: { question?: unknown; history?: unknown };
  try { body = await request.json(); } catch { return Response.json({ error: "Send a question in JSON." }, { status: 400 }); }
  const question = String(body.question ?? "").trim().slice(0, 600);
  if (!question) return Response.json({ error: "Type a question first." }, { status: 400 });
  const fallback = guideAnswer(question);
  let key = "";
  try { key = Netlify.env.get("OPENAI_API_KEY") || ""; } catch { key = ""; }
  if (!key) return Response.json({ answer: fallback, mode: "guide" });
  const history = Array.isArray(body.history) ? body.history.slice(-8) : [];
  const input = history.map((item: any) => ({ role: item?.role === "assistant" ? "assistant" : "user", content: String(item?.content || "").slice(0, 600) })).filter((item: any) => item.content);
  if (!input.length || input[input.length - 1]?.content !== question) input.push({ role: "user", content: question });
  try {
    const upstream = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + key },
      body: JSON.stringify({ model: "gpt-6.2-sol", instructions: systemPrompt, input, max_output_tokens: 420 })
    });
    if (!upstream.ok) return Response.json({ answer: fallback, mode: "guide" });
    const payload = await upstream.json();
    const outputText = Array.isArray(payload?.output)
      ? payload.output.filter((item: any) => item?.type === "message").flatMap((item: any) => Array.isArray(item.content) ? item.content : []).filter((part: any) => part?.type === "output_text").map((part: any) => part.text).join("\n")
      : "";
    const answer = String(payload?.output_text || outputText || "").trim();
    return Response.json({ answer: answer.slice(0, 1800) || fallback, mode: answer ? "ai" : "guide" });
  } catch {
    return Response.json({ answer: fallback, mode: "guide" });
  }
};