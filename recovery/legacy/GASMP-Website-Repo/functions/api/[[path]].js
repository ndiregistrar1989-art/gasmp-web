const json = (data, status=200, headers={}) => new Response(JSON.stringify(data), {status, headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store',...headers}});
const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const randomToken = (n=32) => { const a=new Uint8Array(n); crypto.getRandomValues(a); return b64url(a); };
const sha = async value => b64url(await crypto.subtle.digest('SHA-256', enc.encode(value)));
const cookie = (request, name) => (request.headers.get('Cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1);
const setCookie = (value, maxAge) => `gasmp_session=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
const clearCookie = 'gasmp_session=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
const siteOrigin = env => (env.SITE_URL || 'https://store-gasmp.pages.dev').replace(/\/$/,'');
const redirect = url => new Response(null,{status:302,headers:{Location:url,'Cache-Control':'no-store'}});
const safeRedirect = value => typeof value==='string' && value.startsWith('/') && !value.startsWith('//') ? value : '/#community';

async function currentUser(request, env) {
  const token=cookie(request,'gasmp_session'); if(!token) return null;
  const hash=await sha(token);
  const row=await env.DB.prepare(`SELECT u.id,u.username,u.avatar_url,u.provider,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?`).bind(hash,Math.floor(Date.now()/1000)).first();
  return row || null;
}
function sameOrigin(request, env) {
  const origin=request.headers.get('Origin');
  return !origin || origin===new URL(siteOrigin(env)).origin;
}
async function rateLimit(env, key, max=5, windowSeconds=60) {
  const now=Math.floor(Date.now()/1000), old=await env.DB.prepare('SELECT count,window_start FROM rate_limits WHERE key=?').bind(key).first();
  if(old && now-old.window_start<windowSeconds && old.count>=max) return false;
  if(!old || now-old.window_start>=windowSeconds) await env.DB.prepare('INSERT OR REPLACE INTO rate_limits(key,count,window_start) VALUES(?,?,?)').bind(key,1,now).run();
  else await env.DB.prepare('UPDATE rate_limits SET count=count+1 WHERE key=?').bind(key).run();
  return true;
}
async function authStart(provider, request, env) {
  if(provider!=='discord') return json({error:'Unsupported provider'},404);
  const clientId=env.DISCORD_CLIENT_ID;
  if(!clientId) return redirect('/?auth_error=oauth_not_configured#community');
  const state=randomToken(32), verifier=randomToken(48), challenge=await sha(verifier);
  const target=safeRedirect(new URL(request.url).searchParams.get('return'));
  await env.DB.prepare('INSERT INTO oauth_states(state_hash,provider,verifier,redirect_to,expires_at) VALUES(?,?,?,?,?)').bind(await sha(state),provider,verifier,target,Math.floor(Date.now()/1000)+600).run();
  const callback=`${siteOrigin(env)}/api/auth/discord/callback`;
  const params=new URLSearchParams({client_id:clientId,redirect_uri:callback,response_type:'code',scope:'identify email',state,code_challenge:challenge,code_challenge_method:'S256'});
  const url='https://discord.com/oauth2/authorize';
  return redirect(`${url}?${params}`);
}
async function authCallback(provider, request, env) {
  if(provider!=='discord') return json({error:'Unsupported provider'},404);
  const u=new URL(request.url), state=u.searchParams.get('state'), code=u.searchParams.get('code');
  if(!state||!code) return redirect('/?auth_error=missing_code#community');
  const stateHash=await sha(state), saved=await env.DB.prepare('SELECT * FROM oauth_states WHERE state_hash=? AND provider=? AND expires_at>?').bind(stateHash,provider,Math.floor(Date.now()/1000)).first();
  if(!saved) return redirect('/?auth_error=invalid_state#community');
  await env.DB.prepare('DELETE FROM oauth_states WHERE state_hash=?').bind(stateHash).run();
  const clientId=env.DISCORD_CLIENT_ID;
  const clientSecret=env.DISCORD_CLIENT_SECRET;
  if(!clientId||!clientSecret) return redirect('/?auth_error=oauth_not_configured#community');
  const callback=`${siteOrigin(env)}/api/auth/discord/callback`;
  const tokenResponse=await fetch('https://discord.com/api/oauth2/token',{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,grant_type:'authorization_code',code,redirect_uri:callback,code_verifier:saved.verifier})});
  if(!tokenResponse.ok) return redirect('/?auth_error=token_exchange#community');
  const tokens=await tokenResponse.json();
  const profileResponse=await fetch('https://discord.com/api/users/@me',{headers:{Authorization:`Bearer ${tokens.access_token}`}});
  if(!profileResponse.ok) return redirect('/?auth_error=profile_fetch#community');
  const profile=await profileResponse.json();
  const providerId=String(profile.id||'');
  if(!providerId) return redirect('/?auth_error=invalid_profile#community');
  const username=String(profile.global_name||profile.username||'Player').slice(0,64);
  const avatar=profile.avatar?`https://cdn.discordapp.com/avatars/${providerId}/${profile.avatar}.png?size=128`:null;
  const id=`${provider}:${providerId}`;
  await env.DB.prepare(`INSERT INTO users(id,provider,provider_id,username,avatar_url,email) VALUES(?,?,?,?,?,?) ON CONFLICT(provider,provider_id) DO UPDATE SET username=excluded.username,avatar_url=excluded.avatar_url,email=excluded.email`).bind(id,provider,providerId,username,avatar,profile.email||null).run();
  const token=randomToken(40), tokenHash=await sha(token), expiry=Math.floor(Date.now()/1000)+60*60*24*30;
  await env.DB.prepare('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)').bind(tokenHash,id,expiry).run();
  return redirect(`${siteOrigin(env)}${saved.redirect_to}`).then(r=>{const h=new Headers(r.headers);h.append('Set-Cookie',setCookie(token,60*60*24*30));return new Response(null,{status:302,headers:h});});
}
export async function onRequest({request,env}) {
  try {
    const url=new URL(request.url), path=url.pathname.replace(/^\/api\/?/,'').split('/').filter(Boolean);
    if(path[0]==='health' && request.method==='GET') return json({ok:true,functions:true,d1Bound:!!env.DB,discordOAuthConfigured:!!(env.DISCORD_CLIENT_ID&&env.DISCORD_CLIENT_SECRET)});
    if(!env.DB) return json({error:'Community database binding is missing'},503);
    if(request.method==='OPTIONS') return new Response(null,{status:204,headers:{'Access-Control-Allow-Methods':'GET,POST,DELETE,OPTIONS','Access-Control-Allow-Headers':'Content-Type'}});

    if(path[0]==='auth' && path.length===2 && request.method==='GET') return authStart(path[1],request,env);
    if(path[0]==='auth' && path.length===3 && path[2]==='callback' && request.method==='GET') return authCallback(path[1],request,env);
    if(path[0]==='me' && request.method==='GET') return json({user:await currentUser(request,env)});
    if(path[0]==='logout' && request.method==='POST') {
      if(!sameOrigin(request,env)) return json({error:'Origin check failed'},403);
      const token=cookie(request,'gasmp_session'); if(token) await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(await sha(token)).run();
      return json({ok:true},200,{'Set-Cookie':clearCookie});
    }
    if(path[0]==='comments' && path.length===1 && request.method==='GET') {
      const rows=await env.DB.prepare(`SELECT c.id,c.parent_id,c.body,c.created_at,u.username,u.avatar_url,(SELECT COUNT(*) FROM comment_reactions r WHERE r.comment_id=c.id) AS likes FROM comments c JOIN users u ON u.id=c.user_id WHERE c.status='visible' ORDER BY c.created_at DESC LIMIT 100`).all();
      return json({comments:rows.results||[]});
    }
    if(path[0]==='comments' && path.length===1 && request.method==='POST') {
      if(!sameOrigin(request,env)) return json({error:'Origin check failed'},403);
      const user=await currentUser(request,env); if(!user) return json({error:'Sign in before commenting.'},401);
      if(!await rateLimit(env,`comment:${user.id}`,5,60)) return json({error:'Slow down and try again in a minute.'},429);
      const body=await request.json().catch(()=>({})), text=String(body.body||'').trim(), parent=body.parentId?Number(body.parentId):null;
      if(text.length<1||text.length>1200) return json({error:'Comments must be between 1 and 1200 characters.'},400);
      if(parent){const p=await env.DB.prepare("SELECT id FROM comments WHERE id=? AND status='visible'").bind(parent).first();if(!p)return json({error:'Reply target not found.'},404);}
      const result=await env.DB.prepare("INSERT INTO comments(user_id,parent_id,body) VALUES(?,?,?)").bind(user.id,parent,text).run();
      return json({ok:true,id:result.meta?.last_row_id},201);
    }
    if(path[0]==='comments' && path.length===3 && path[2]==='like' && request.method==='POST') {
      if(!sameOrigin(request,env)) return json({error:'Origin check failed'},403);
      const user=await currentUser(request,env); if(!user) return json({error:'Sign in to react.'},401);
      const id=Number(path[1]); if(!Number.isSafeInteger(id)) return json({error:'Invalid comment.'},400);
      const exists=await env.DB.prepare('SELECT 1 AS ok FROM comment_reactions WHERE comment_id=? AND user_id=?').bind(id,user.id).first();
      if(exists) await env.DB.prepare('DELETE FROM comment_reactions WHERE comment_id=? AND user_id=?').bind(id,user.id).run();
      else await env.DB.prepare("INSERT OR IGNORE INTO comment_reactions(comment_id,user_id,reaction) VALUES(?,?,'heart')").bind(id,user.id).run();
      return json({ok:true});
    }
    return json({error:'Not found'},404);
  } catch(error) {
    return json({error:'Server error. Please try again later.'},500);
  }
}