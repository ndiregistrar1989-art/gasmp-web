const J=(x,s=200,h={})=>new Response(JSON.stringify(x),{status:s,headers:Object.assign({"content-type":"application/json","cache-control":"no-store"},h)});
const id=()=>crypto.randomUUID(),te=new TextEncoder(),hex=b=>Array.from(new Uint8Array(b)).map(x=>x.toString(16).padStart(2,"0")).join("");
const H=async x=>hex(await crypto.subtle.digest("SHA-256",te.encode(x))),R=()=>hex(crypto.getRandomValues(new Uint8Array(32))),V=(x,n)=>String(x||"").trim().slice(0,n);
const P=async(p,s)=>{let k=await crypto.subtle.importKey("raw",te.encode(p),"PBKDF2",false,["deriveBits"]);return hex(await crypto.subtle.deriveBits({name:"PBKDF2",salt:te.encode(s),iterations:100000,hash:"SHA-256"},k,256));};
const token=r=>{const part=(r.headers.get("Cookie")||"").split(";").map(x=>x.trim()).find(x=>x.startsWith("gasmp_session="));return part?part.slice("gasmp_session=".length):"";};
const sessionCookie=(r,value,maxAge=2592000)=>{const expires=new Date(Date.now()+maxAge*1000).toUTCString(),secure=new URL(r.url).protocol==="https:"?"; Secure":"";return "gasmp_session="+value+"; Path=/; HttpOnly; SameSite=Lax; Max-Age="+maxAge+"; Expires="+expires+secure;};
async function me(r,e){let t=token(r);if(!t)return null;let user=await e.DB.prepare("SELECT u.id,u.email,u.username,u.minecraft_name,u.role,u.points,u.mmr,u.career_stars,u.wins,u.losses,u.points,u.mmr,p.display_name,p.avatar_url,p.bio,p.accent,p.discord_tag,p.age_range,p.gender,p.region,p.main_class,p.player_tag,p.server_name,p.onboarding_complete FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN profiles p ON p.user_id=u.id LEFT JOIN user_account_controls ac ON ac.user_id=u.id WHERE s.token_hash=? AND s.expires_at>? AND COALESCE(ac.status,'ACTIVE')='ACTIVE'").bind(await H(t),Math.floor(Date.now()/1000)).first();if(user&&await e.DB.prepare("SELECT 1 FROM developer_accounts WHERE user_id=?").bind(user.id).first())user.role="developer";return user;}
async function rotateSeason(e){
let active=await e.DB.prepare("SELECT * FROM seasons WHERE status='ACTIVE' LIMIT 1").first();
if(!active||Date.parse(active.ends_at)>Date.now())return active;
let tiers=(await e.DB.prepare("SELECT id,code,label,sort_order FROM rank_tiers ORDER BY sort_order").all()).results;
if(!tiers.length)return active;
let players=(await e.DB.prepare("SELECT pr.user_id,pr.tier_id,pr.division,pr.stars,t.code,t.label,u.wins,u.losses,u.mmr FROM player_ranks pr JOIN rank_tiers t ON t.id=pr.tier_id JOIN users u ON u.id=pr.user_id").all()).results;
players.sort((a,b)=>tiers.findIndex(t=>t.id===b.tier_id)-tiers.findIndex(t=>t.id===a.tier_id)||b.stars-a.stars||b.mmr-a.mmr||b.wins-a.wins);let nextId=id(),now=new Date(),start=now.toISOString(),end=new Date(now.getTime()+90*86400000).toISOString(),ops=[
e.DB.prepare("UPDATE seasons SET status='ENDED' WHERE id=? AND status='ACTIVE'").bind(active.id),
e.DB.prepare("INSERT INTO seasons(id,name,starts_at,ends_at,status,reset_min,reset_max) VALUES(?,?,?,?, 'ACTIVE',3,6)").bind(nextId,"Season "+(Number(String(active.name).match(/\d+/)?.[0]||1)+1),start,end)
];
for(let pos=0;pos<players.length;pos++){let p=players[pos];
let oldIndex=tiers.findIndex(t=>t.id===p.tier_id),drop=3+Math.floor(Math.random()*4),target=Math.max(0,oldIndex-drop),tier=tiers[target]||tiers[0];
ops.push(e.DB.prepare("INSERT INTO season_history(id,season_id,user_id,final_tier,final_division,final_stars,reset_divisions,final_rank_position,final_mmr) VALUES(?,?,?,?,?,?,?,?,?)").bind(id(),active.id,p.user_id,p.label,1,p.stars,drop,pos+1,p.mmr));
ops.push(e.DB.prepare("UPDATE player_ranks SET tier_id=?,division=1,stars=0,season_id=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").bind(tier.id,nextId,p.user_id));
ops.push(e.DB.prepare("INSERT INTO notifications(id,user_id,type,title,body) VALUES(?,?,'SEASON_RESET','New season started',?)").bind(id(),p.user_id,"Your rank was reset by "+drop+" tiers. Your new placement is "+tier.label+"."));
}
try{await e.DB.batch(ops);return await e.DB.prepare("SELECT * FROM seasons WHERE id=?").bind(nextId).first();}
catch(err){let current=await e.DB.prepare("SELECT * FROM seasons WHERE status='ACTIVE' LIMIT 1").first();if(current)return current;throw err;}
}

async function queueCommunityLobby(e,lobbyId,announcement=false){
 const lobby=await e.DB.prepare("SELECT l.*,u.username host FROM community_lobbies l JOIN users u ON u.id=l.host_id WHERE l.id=?").bind(lobbyId).first();
 if(!lobby)return;
 const members=await e.DB.prepare("SELECT u.username FROM community_lobby_members lm JOIN users u ON u.id=lm.user_id WHERE lm.lobby_id=? ORDER BY lm.joined_at").bind(lobbyId).all();
 const claim=await e.DB.prepare("SELECT c.status,c.reward_points,u.username winner FROM community_lobby_reward_claims c JOIN users u ON u.id=c.winner_id WHERE c.lobby_id=? ORDER BY c.created_at DESC LIMIT 1").bind(lobbyId).first();
 const payload={lobby_id:lobby.id,code:lobby.code,title:lobby.title,mode:lobby.mode,description:lobby.description,host:lobby.host,max_players:lobby.max_players,player_count:(members.results||[]).length,players:(members.results||[]).map(x=>x.username),access:lobby.access,reward_points:lobby.reward_points,status:lobby.status,reward_claim_status:claim?.status||null,reward_winner:claim?.winner||null,created_at:lobby.created_at,announcement:!!announcement,url:"https://rank-gasmp.pages.dev/?page=matches&lobby="+encodeURIComponent(lobby.id)};
 const eventType="LOBBY_UPSERT_"+String(lobby.revision||1).padStart(6,"0");
 await e.DB.prepare("INSERT OR IGNORE INTO discord_outbox(id,event_type,reference_id,payload_json) VALUES(?,?,?,?)").bind(id(),eventType,lobby.id,JSON.stringify(payload)).run();
}
async function submitCommunityLobbyWinner(e,lobbyId,hostId,winnerUsername){
 const lobby=await e.DB.prepare("SELECT id,host_id,code,reward_points,status FROM community_lobbies WHERE id=?").bind(lobbyId).first();
 if(!lobby)return {error:"Lobby not found.",status:404};
 if(lobby.host_id!==hostId)return {error:"Only the lobby host can submit the winner.",status:403};
 if(lobby.status!=="OPEN")return {error:"This lobby is already closed.",status:409};
 const count=await e.DB.prepare("SELECT COUNT(*) n FROM community_lobby_members WHERE lobby_id=?").bind(lobbyId).first();
 if(Number(count?.n||0)<2)return {error:"At least two players must join before a reward can be submitted.",status:400};
 const winner=await e.DB.prepare("SELECT id,username FROM users WHERE username=? COLLATE NOCASE").bind(V(winnerUsername,24)).first();
 if(!winner)return {error:"Winner account not found.",status:404};
 const member=await e.DB.prepare("SELECT 1 FROM community_lobby_members WHERE lobby_id=? AND user_id=?").bind(lobbyId,winner.id).first();
 if(!member)return {error:"The winner must be a member of this lobby.",status:400};
 const claimId=id();
 await e.DB.batch([
  e.DB.prepare("INSERT INTO community_lobby_reward_claims(id,lobby_id,winner_id,submitted_by,reward_points) VALUES(?,?,?,?,?)").bind(claimId,lobbyId,winner.id,hostId,lobby.reward_points),
  e.DB.prepare("UPDATE community_lobbies SET status='CLOSED',closed_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=? AND status='OPEN'").bind(lobbyId),
  e.DB.prepare("INSERT INTO staff_notifications(id,type,reference_id,title,body) VALUES(?,'LOBBY_REWARD',?,'Community lobby bounty review',?)").bind(id(),claimId,"Lobby "+lobby.code+" · winner @"+winner.username+" · "+lobby.reward_points+" points")
 ]);
 await queueCommunityLobby(e,lobbyId,false);
 return {ok:true,claim_id:claimId,winner:winner.username,reward_points:Number(lobby.reward_points),status:"PENDING"};
}
async function changeCommunityLobby(e,lobbyId,action,userId){
 const lobby=await e.DB.prepare("SELECT * FROM community_lobbies WHERE id=?").bind(lobbyId).first();
 if(!lobby)return {error:"Lobby not found.",status:404};
 if(lobby.status!=="OPEN")return {error:"This lobby is already closed.",status:409};
 if(action==="join"){
  if(lobby.host_id===userId)return {error:"You are already the host of this lobby.",status:409};
  if(lobby.access==="PRIVATE"){
   const invite=await e.DB.prepare("SELECT 1 FROM community_lobby_invites WHERE lobby_id=? AND user_id=?").bind(lobbyId,userId).first();
   if(!invite)return {error:"This is a private lobby. You are not on the invite list.",status:403};
  }
  const existing=await e.DB.prepare("SELECT 1 FROM community_lobby_members WHERE lobby_id=? AND user_id=?").bind(lobbyId,userId).first();
  if(existing)return {ok:true,already_joined:true};
  const inserted=await e.DB.prepare("INSERT OR IGNORE INTO community_lobby_members(lobby_id,user_id) SELECT ?,? WHERE (SELECT COUNT(*) FROM community_lobby_members WHERE lobby_id=?) < ? AND EXISTS(SELECT 1 FROM community_lobbies WHERE id=? AND status='OPEN')").bind(lobbyId,userId,lobbyId,Number(lobby.max_players),lobbyId).run();
  if(!inserted.meta?.changes){
   const stillMember=await e.DB.prepare("SELECT 1 FROM community_lobby_members WHERE lobby_id=? AND user_id=?").bind(lobbyId,userId).first();
   if(stillMember)return {ok:true,already_joined:true};
   return {error:"This lobby is full or has just been closed.",status:409};
  }
 }else if(action==="leave"){
  if(lobby.host_id===userId)return {error:"The host cannot leave their own lobby. Use Close lobby instead.",status:400};
  const result=await e.DB.prepare("DELETE FROM community_lobby_members WHERE lobby_id=? AND user_id=?").bind(lobbyId,userId).run();
  if(!result.meta?.changes)return {error:"You are not in this lobby.",status:404};
 }else if(action==="close"){
  const actor=await e.DB.prepare("SELECT role FROM users WHERE id=?").bind(userId).first();
  if(lobby.host_id!==userId&&!["helper","moderator","admin","owner","developer"].includes(actor?.role))return {error:"Only the host or staff can close this lobby.",status:403};
  await e.DB.prepare("UPDATE community_lobbies SET status='CLOSED',closed_at=CURRENT_TIMESTAMP,revision=revision+1 WHERE id=? AND status='OPEN'").bind(lobbyId).run();
  await queueCommunityLobby(e,lobbyId,false);
  return {ok:true,status:"CLOSED"};
 }else return {error:"Unsupported lobby action.",status:400};
 await e.DB.prepare("UPDATE community_lobbies SET revision=revision+1 WHERE id=?").bind(lobbyId).run();
 await queueCommunityLobby(e,lobbyId,false);
 const count=await e.DB.prepare("SELECT COUNT(*) n FROM community_lobby_members WHERE lobby_id=?").bind(lobbyId).first();
 return {ok:true,player_count:Number(count?.n||0),status:"OPEN"};
}
async function api(r,e){let p=new URL(r.url).pathname,m=r.method,b=async()=>{try{return await r.json()}catch{return {}}};
if(p==="/api/health")return J({ok:true,service:"GASMP Arena"});
let discordLobbyRoute=p.match(/^\/api\/integrations\/discord\/lobbies\/([a-f0-9-]+)\/(join|leave|close|finish)$/);
if(discordLobbyRoute&&m==="POST"){
 const syncSecret=String(e.DISCORD_SYNC_SECRET||"");
 if(!syncSecret||r.headers.get("Authorization")!==("Bearer "+syncSecret))return J({error:"Unauthorized."},401);
 const x=await b(),username=V(x.username,24);
 if(!/^[A-Za-z0-9_]{3,24}$/.test(username))return J({error:"Enter your GASMP website username."},400);
 const identityValues=(Array.isArray(x.discord_identity)?x.discord_identity:[x.discord_identity]).map(v=>String(v||"").trim().toLowerCase()).filter(Boolean);
 const linked=await e.DB.prepare("SELECT u.id,p.discord_tag FROM users u JOIN profiles p ON p.user_id=u.id WHERE u.username=? COLLATE NOCASE").bind(username).first();
 if(!linked)return J({error:"GASMP website account not found."},404);
 if(!identityValues.includes(String(linked.discord_tag||"").trim().toLowerCase()))return J({error:"Your GASMP profile Discord field must match your Discord username before using lobby buttons."},403);
 const result=discordLobbyRoute[2]==="finish"?await submitCommunityLobbyWinner(e,discordLobbyRoute[1],linked.id,x.winner_username):await changeCommunityLobby(e,discordLobbyRoute[1],discordLobbyRoute[2],linked.id);
 return result.error?J({error:result.error},result.status):J(result);
}
const syncSecret=String(e.DISCORD_SYNC_SECRET||"");
const syncAuthorized=!!syncSecret&&r.headers.get("Authorization")===("Bearer "+syncSecret);
if((p==="/api/integrations/discord/events"||p==="/api/integrations/discord/ack")&&!syncSecret)return J({error:"Discord sync is not configured."},503);
if(p==="/api/integrations/discord/events"&&m==="GET"){
 if(!syncAuthorized)return J({error:"Unauthorized."},401);
 await e.DB.prepare("UPDATE discord_outbox SET status='PENDING',claimed_at=NULL WHERE status='PROCESSING' AND claimed_at < datetime('now','-2 minutes')").run();
 const botVersion=Math.max(1,Number(r.headers.get("X-GASMP-BOT-VERSION")||"1")||1);
 let q=await e.DB.prepare("UPDATE discord_outbox SET status='PROCESSING',claimed_at=CURRENT_TIMESTAMP,attempts=attempts+1 WHERE id IN (SELECT id FROM discord_outbox WHERE status='PENDING' AND attempts<6 AND (substr(event_type,1,13)<>'LOBBY_UPSERT_' OR ? >= 2) ORDER BY created_at LIMIT 10) RETURNING id,event_type,reference_id,payload_json,attempts,created_at").bind(botVersion).all();
 return J({events:q.results||[]});
}
if(p==="/api/integrations/discord/ack"&&m==="POST"){
 if(!syncAuthorized)return J({error:"Unauthorized."},401);
 let x=await b(),eventId=String(x.event_id||"").slice(0,64);
 if(!eventId)return J({error:"event_id is required."},400);
 let event=await e.DB.prepare("SELECT id,attempts FROM discord_outbox WHERE id=?").bind(eventId).first();
 if(!event)return J({error:"Outbox event not found."},404);
 if(x.success===true){
  await e.DB.prepare("UPDATE discord_outbox SET status='SENT',delivered_at=CURRENT_TIMESTAMP,discord_channel_id=?,discord_message_id=?,last_error=NULL WHERE id=?").bind(String(x.channel_id||"").slice(0,32)||null,String(x.message_id||"").slice(0,32)||null,eventId).run();
 }else{
  await e.DB.prepare("UPDATE discord_outbox SET status=CASE WHEN attempts>=6 THEN 'FAILED' ELSE 'PENDING' END,claimed_at=NULL,last_error=? WHERE id=?").bind(String(x.error||"Discord delivery failed").slice(0,500),eventId).run();
 }
 return J({ok:true});
}
if(p==="/api/ranks"&&m==="GET"){let a=await e.DB.prepare("SELECT t.code,t.label,t.sort_order,t.stars_per_division AS stars_required,(SELECT SUM(x.stars_per_division) FROM rank_tiers x WHERE x.sort_order<=t.sort_order) AS total_stars_required,t.badge_color FROM rank_tiers t ORDER BY t.sort_order").all(),s=await rotateSeason(e);return J({ranks:a.results,season:s});}
if(p==="/api/register"&&m==="POST"){
 try{
  const x=await b(),email=V(x.email,160).toLowerCase(),username=V(x.username,24),password=String(x.password||"");
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return J({error:"Enter a valid email address."},400);
  if(!/^[A-Za-z0-9_]{3,24}$/.test(username))return J({error:"Username must be 3–24 letters, numbers or underscores."},400);
  if(password.length<10||password.length>256)return J({error:"Password must be between 10 and 256 characters."},400);
  if(await e.DB.prepare("SELECT id FROM users WHERE email=? COLLATE NOCASE OR username=? COLLATE NOCASE").bind(email,username).first())return J({error:"Email or username already exists."},409);
  const userId=id(),salt=R(),passwordHash=await P(password,salt),session=R(),expires=Math.floor(Date.now()/1000)+2592000;
  const tier=await e.DB.prepare("SELECT id FROM rank_tiers ORDER BY sort_order LIMIT 1").first();
  const statements=[
   e.DB.prepare("INSERT INTO users(id,email,username,password_hash,salt) VALUES(?,?,?,?,?)").bind(userId,email,username,passwordHash,salt),
   e.DB.prepare("INSERT INTO profiles(user_id,display_name) VALUES(?,?)").bind(userId,username),
   e.DB.prepare("INSERT INTO wallets(user_id,balance) VALUES(?,0)").bind(userId)
  ];
  if(tier)statements.push(e.DB.prepare("INSERT INTO player_ranks(user_id,tier_id,division,stars,season_id) VALUES(?,?,1,0,(SELECT id FROM seasons WHERE status='ACTIVE' LIMIT 1))").bind(userId,tier.id));
  statements.push(e.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await H(session),userId,expires));
  await e.DB.batch(statements);
  return J({ok:true,created:true},201,{"set-cookie":sessionCookie(r,session),"cache-control":"no-store"});
 }catch(err){
  const message=String(err?.message||err||"");
  console.error("GASMP registration failed",message);
  if(/UNIQUE constraint failed/i.test(message))return J({error:"Email or username already exists."},409);
  return J({error:"Account creation failed. Please try again.",code:"REGISTER_FAILED"},500);
 }
}

if(p==="/api/password/forgot"&&m==="POST"){
 try{
  if(!e.RESEND_API_KEY)return J({error:"Password reset email is not configured yet. Please contact GASMP staff."},503);
  const x=await b(),email=V(x.email,160).toLowerCase(),now=Math.floor(Date.now()/1000);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return J({error:"Enter a valid email address."},400);
  const user=await e.DB.prepare("SELECT id,email FROM users WHERE email=? COLLATE NOCASE").bind(email).first();
  const ip=V(r.headers.get("CF-Connecting-IP")||"unknown",80);
  const rateKeys=[await H("email:"+email),await H("ip:"+ip)];
  for(let i=0;i<rateKeys.length;i++){
   const key=rateKeys[i];
   await e.DB.prepare("INSERT INTO password_reset_rate_limits(key,window_started_at,count) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN password_reset_rate_limits.window_started_at<=? THEN 1 ELSE password_reset_rate_limits.count+1 END,window_started_at=CASE WHEN password_reset_rate_limits.window_started_at<=? THEN excluded.window_started_at ELSE password_reset_rate_limits.window_started_at END").bind(key,now,now-3600,now-3600).run();
   const row=await e.DB.prepare("SELECT count FROM password_reset_rate_limits WHERE key=?").bind(key).first();
   if(Number(row?.count||0)>(i===0?3:10))return J({ok:true,message:"If an account exists for that email, a reset code will be sent shortly."});
  }
  if(user){
   let raw;do{raw=crypto.getRandomValues(new Uint32Array(1))[0];}while(raw>=4294000000);
   const code=String(raw%1000000).padStart(6,"0"),expires=now+600,resetId=id();
   const key=await crypto.subtle.importKey("raw",te.encode(e.RESEND_API_KEY),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
   const signature=hex(await crypto.subtle.sign("HMAC",key,te.encode(user.id+":"+code+":"+expires)));
   await e.DB.batch([
    e.DB.prepare("DELETE FROM password_reset_codes WHERE user_id=?").bind(user.id),
    e.DB.prepare("INSERT INTO password_reset_codes(id,user_id,code_hash,expires_at,attempts,created_at) VALUES(?,?,?,?,0,?)").bind(resetId,user.id,signature,expires,now)
   ]);
   const sent=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"authorization":"Bearer "+e.RESEND_API_KEY,"content-type":"application/json"},body:JSON.stringify({from:"GASMP <no-reply@mail.gasmp.srein.fun>",to:[user.email],subject:"Your GASMP password reset code",text:"Your GASMP password reset code is "+code+". It expires in 10 minutes. If you did not request this, ignore this email.",html:"<div style='font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:28px;background:#101915;color:#eef5ef;border-radius:16px'><h1 style='color:#c8f169'>GASMP</h1><p>Use this one-time code to reset your password:</p><div style='font-size:32px;letter-spacing:8px;font-weight:800;padding:18px;background:#1b2a20;border-radius:12px;text-align:center'>"+code+"</div><p>This code expires in <b>10 minutes</b> and can only be used once.</p><p style='color:#9aa89f;font-size:12px'>If you did not request this, you can safely ignore this email.</p></div>"})});
   if(!sent.ok){
    await e.DB.prepare("DELETE FROM password_reset_codes WHERE id=?").bind(resetId).run();
    console.error("GASMP password reset email failed",sent.status);
    return J({error:"Password reset email could not be sent. Please try again later."},503);
   }
  }
  return J({ok:true,message:"If an account exists for that email, a reset code will be sent shortly."});
 }catch(err){console.error("GASMP password reset request failed",String(err?.message||err||""));return J({error:"Password reset is temporarily unavailable. Please try again."},503);}
}
if(p==="/api/password/reset"&&m==="POST"){
 try{
  const x=await b(),email=V(x.email,160).toLowerCase(),code=V(x.code,6),password=String(x.password||""),now=Math.floor(Date.now()/1000);
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!/^\d{6}$/.test(code))return J({error:"The reset code is invalid or expired."},400);
  if(password.length<10||password.length>256)return J({error:"Password must be between 10 and 256 characters."},400);
  if(!e.RESEND_API_KEY)return J({error:"Password reset is not configured yet."},503);
  const user=await e.DB.prepare("SELECT id FROM users WHERE email=? COLLATE NOCASE").bind(email).first();
  if(!user)return J({error:"The reset code is invalid or expired."},400);
  const reset=await e.DB.prepare("SELECT id,code_hash,expires_at,attempts FROM password_reset_codes WHERE user_id=? AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1").bind(user.id).first();
  if(!reset||Number(reset.expires_at)<=now||Number(reset.attempts)>=5)return J({error:"The reset code is invalid or expired."},400);
  const key=await crypto.subtle.importKey("raw",te.encode(e.RESEND_API_KEY),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  const signature=hex(await crypto.subtle.sign("HMAC",key,te.encode(user.id+":"+code+":"+reset.expires_at)));
  if(signature!==reset.code_hash){
   await e.DB.prepare("UPDATE password_reset_codes SET attempts=attempts+1,consumed_at=CASE WHEN attempts+1>=5 THEN ? ELSE consumed_at END WHERE id=? AND consumed_at IS NULL").bind(now,reset.id).run();
   return J({error:"The reset code is invalid or expired."},400);
  }
  const consumed=await e.DB.prepare("UPDATE password_reset_codes SET consumed_at=? WHERE id=? AND consumed_at IS NULL AND expires_at>? AND attempts<5").bind(now,reset.id,now).run();
  if(Number(consumed.meta?.changes||0)!==1)return J({error:"The reset code is invalid or expired."},400);
  const salt=R(),passwordHash=await P(password,salt);
  await e.DB.batch([
   e.DB.prepare("UPDATE users SET password_hash=?,salt=? WHERE id=?").bind(passwordHash,salt,user.id),
   e.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(user.id),
   e.DB.prepare("DELETE FROM password_reset_codes WHERE user_id=?").bind(user.id)
  ]);
  return J({ok:true,message:"Your password has been reset. Sign in with your new password."});
 }catch(err){console.error("GASMP password reset completion failed",String(err?.message||err||""));return J({error:"Password reset is temporarily unavailable. Please try again."},503);}
}

if(p==="/api/login"&&m==="POST"){
 try{
  const x=await b(),login=V(x.login,160),password=String(x.password||"");
  if(!login||!password)return J({error:"Enter your email or username and password."},400);
  if(password.length>256)return J({error:"Incorrect login or password."},401);
  const user=await e.DB.prepare("SELECT id,email,username,password_hash,salt FROM users WHERE (email=? COLLATE NOCASE OR username=? COLLATE NOCASE) AND NOT EXISTS (SELECT 1 FROM user_account_controls ac WHERE ac.user_id=users.id AND ac.status='SUSPENDED')").bind(login,login).first();
  if(!user)return J({error:"Incorrect login or password."},401);
  if(await P(password,user.salt)!==user.password_hash)return J({error:"Incorrect login or password."},401);
  const session=R(),expires=Math.floor(Date.now()/1000)+2592000;
  await e.DB.batch([
   e.DB.prepare("DELETE FROM sessions WHERE expires_at<=?").bind(Math.floor(Date.now()/1000)),
   e.DB.prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)").bind(await H(session),user.id,expires)
  ]);
  return J({ok:true},200,{"set-cookie":sessionCookie(r,session),"cache-control":"no-store"});
 }catch(err){
  console.error("GASMP login failed",String(err?.message||err||""));
  return J({error:"Sign-in is temporarily unavailable. Please try again."},503);
 }
}
if(p==="/api/logout"&&m==="POST"){
 try{
  const current=token(r);
  if(current)await e.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await H(current)).run();
  return J({ok:true},200,{"set-cookie":sessionCookie(r,"",0),"cache-control":"no-store"});
 }catch(err){
  console.error("GASMP logout failed",String(err?.message||err||""));
  return J({error:"Could not sign out. Please try again."},500);
 }
}
if(p==="/api/public/leaderboard"&&m==="GET"){let region=V(new URL(r.url).searchParams.get("region"),30)||"Global",sql="SELECT u.username,p.display_name,t.label rank,r.stars,t.stars_per_division stars_required,u.wins,u.losses,u.points,u.mmr,p.region FROM users u LEFT JOIN profiles p ON p.user_id=u.id LEFT JOIN player_ranks r ON r.user_id=u.id LEFT JOIN rank_tiers t ON t.id=r.tier_id";let q=region==="Global"?await e.DB.prepare(sql+" ORDER BY u.mmr DESC,t.sort_order DESC,r.stars DESC,u.wins DESC LIMIT 10").all():await e.DB.prepare(sql+" WHERE p.region=? ORDER BY u.mmr DESC,t.sort_order DESC,r.stars DESC,u.wins DESC LIMIT 10").bind(region).all();return J({players:q.results,region});}
if(p==="/api/public/player"&&m==="GET"){let name=new URL(r.url).searchParams.get("name"),q=await e.DB.prepare("SELECT u.username,u.minecraft_name,u.wins,u.losses,u.points,u.mmr,p.display_name,p.avatar_url,p.bio,p.region,p.main_class,p.player_tag,p.server_name,t.label rank,t.code rank_code,r.stars,t.stars_per_division stars_required,t.sort_order FROM users u LEFT JOIN profiles p ON p.user_id=u.id LEFT JOIN player_ranks r ON r.user_id=u.id LEFT JOIN rank_tiers t ON t.id=r.tier_id WHERE u.username=? COLLATE NOCASE AND COALESCE(p.visibility,'PUBLIC')='PUBLIC'").bind(V(name,24)).first();if(!q)return J({error:"Player not found."},404);return J({player:q});}
let ov=p.match(/^\/api\/overlay\/([A-Za-z0-9_-]{20,100})$/);if(ov&&m==="GET"){let hash=await H(ov[1]),q=await e.DB.prepare("SELECT u.username,u.wins,u.losses,u.points,u.mmr,t.label rank,t.badge_color,r.stars,t.stars_per_division stars_required FROM stream_tokens s JOIN users u ON u.id=s.user_id LEFT JOIN player_ranks r ON r.user_id=u.id LEFT JOIN rank_tiers t ON t.id=r.tier_id WHERE s.token_hash=?").bind(hash).first();return q?J({player:q}):J({error:"Invalid overlay token."},404);}
let u=await me(r,e);if(p==="/api/me"&&m==="GET"){if(!u)return J({user:null});let q=await e.DB.prepare("SELECT t.label,t.code,t.badge_color,r.stars,t.stars_per_division AS stars_required,t.sort_order FROM player_ranks r JOIN rank_tiers t ON t.id=r.tier_id WHERE r.user_id=?").bind(u.id).first();return J({user:u,rank:q});}if(!u)return J({error:"Sign in required."},401);if(!u.onboarding_complete&&p!=="/api/setup")return J({error:"Complete player setup first."},403);
if(p==="/api/lobbies"&&m==="GET"){
 const rows=await e.DB.prepare("SELECT l.*,h.username host,(SELECT COUNT(*) FROM community_lobby_members lm WHERE lm.lobby_id=l.id) player_count,EXISTS(SELECT 1 FROM community_lobby_members lm WHERE lm.lobby_id=l.id AND lm.user_id=?) joined,EXISTS(SELECT 1 FROM community_lobby_invites li WHERE li.lobby_id=l.id AND li.user_id=?) invited FROM community_lobbies l JOIN users h ON h.id=l.host_id WHERE l.status='OPEN' AND (l.access='PUBLIC' OR l.host_id=? OR EXISTS(SELECT 1 FROM community_lobby_invites li WHERE li.lobby_id=l.id AND li.user_id=?)) ORDER BY l.created_at DESC LIMIT 60").bind(u.id,u.id,u.id,u.id).all();
 const list=rows.results||[],ids=list.map(x=>x.id);
 let members=[];
 if(ids.length){members=(await e.DB.prepare("SELECT lm.lobby_id,u.username FROM community_lobby_members lm JOIN users u ON u.id=lm.user_id WHERE lm.lobby_id IN ("+ids.map(()=>"?").join(",")+") ORDER BY lm.joined_at").bind(...ids).all()).results||[];}
 const byLobby={};for(const x of members)(byLobby[x.lobby_id]??=[]).push(x.username);
 return J({lobbies:list.map(x=>({...x,is_host:x.host_id===u.id,players:byLobby[x.id]||[],can_join:x.status==="OPEN"&&x.host_id!==u.id&&!x.joined&&Number(x.player_count)<Number(x.max_players)&&(x.access==="PUBLIC"||x.invited)}))});
}
if(p==="/api/lobbies"&&m==="POST"){
 const x=await b(),title=V(x.title,64),mode=V(x.mode||"Classic",32),description=V(x.description,280),maxPlayers=Math.max(2,Math.min(32,Math.floor(Number(x.max_players)||8))),access=x.access==="PRIVATE"?"PRIVATE":"PUBLIC";
 if(title.length<3)return J({error:"Lobby title must contain at least 3 characters."},400);
 const inviteNames=(Array.isArray(x.invited_usernames)?x.invited_usernames:String(x.invited_usernames||"").split(",")).map(v=>V(v,24)).filter(Boolean);
 const uniqueNames=[...new Set(inviteNames.map(v=>v.toLowerCase()))].map(v=>inviteNames.find(n=>n.toLowerCase()===v));
 if(access==="PRIVATE"&&!uniqueNames.length)return J({error:"Add at least one invited GASMP username for a private lobby."},400);
 if(uniqueNames.length>Math.min(20,maxPlayers-1))return J({error:"Invite no more than 20 players or the available lobby slots."},400);
 const invites=[];
 for(const name of uniqueNames){const target=await e.DB.prepare("SELECT id,username FROM users WHERE username=? COLLATE NOCASE").bind(name).first();if(!target)return J({error:"GASMP user not found: "+name},404);if(target.id===u.id)return J({error:"You are already the host; do not invite yourself."},400);invites.push(target);}
 const lobbyId=id(),code=R().replace(/[^A-Za-z0-9]/g,"").slice(0,6).toUpperCase(),reward=[25,50,75,100,150][crypto.getRandomValues(new Uint8Array(1))[0]%5];
 const ops=[e.DB.prepare("INSERT INTO community_lobbies(id,code,host_id,title,mode,description,max_players,access,reward_points,status,revision) VALUES(?,?,?,?,?,?,?,?,?,'OPEN',1)").bind(lobbyId,code,u.id,title,mode,description,maxPlayers,access,reward),e.DB.prepare("INSERT INTO community_lobby_members(lobby_id,user_id) VALUES(?,?)").bind(lobbyId,u.id)];
 for(const target of invites)ops.push(e.DB.prepare("INSERT INTO community_lobby_invites(lobby_id,user_id) VALUES(?,?)").bind(lobbyId,target.id));
 await e.DB.batch(ops);await queueCommunityLobby(e,lobbyId,true);
 return J({ok:true,id:lobbyId,code,access,reward_points:reward,max_players:maxPlayers},201);
}
let lobbyAction=p.match(/^\/api\/lobbies\/([a-f0-9-]+)\/(join|leave|close|finish)$/);
if(lobbyAction&&m==="POST"){const x=await b(),result=lobbyAction[2]==="finish"?await submitCommunityLobbyWinner(e,lobbyAction[1],u.id,x.winner_username):await changeCommunityLobby(e,lobbyAction[1],lobbyAction[2],u.id);return result.error?J({error:result.error},result.status):J(result);}

if(p==="/api/setup"&&m==="POST"){if(u.onboarding_complete)return J({error:"Player setup is already complete."},409);let x=await b(),age=V(x.age_range,16),gender=V(x.gender,32),ign=V(x.ign,32),discord=V(x.discord_tag,80);if(!["13-15","16-17","18+","PREFER_NOT"].includes(age))return J({error:"Choose an age range or prefer not to say."},400);if(gender&&!["Woman","Man","Non-binary","Self-describe","PREFER_NOT"].includes(gender))return J({error:"Choose a valid gender option."},400);if(!/^[A-Za-z0-9_]{1,32}$/.test(ign))return J({error:"Enter a valid Minecraft username."},400);await e.DB.batch([e.DB.prepare("UPDATE profiles SET age_range=?,gender=?,discord_tag=?,onboarding_complete=1,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").bind(age,gender||null,discord||null,u.id),e.DB.prepare("UPDATE users SET minecraft_name=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(ign,u.id)]);return J({ok:true});}
if(p==="/api/avatar"&&m==="POST"){let x=await b(),data=String(x.data_url||"");if(!data.startsWith("data:image/")||!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(data)||data.length>245000)return J({error:"Profile picture upload is too large. Choose a smaller image."},400);await e.DB.prepare("UPDATE profiles SET avatar_url=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").bind(data,u.id).run();return J({ok:true,avatar_url:data});}
if(p==="/api/avatar"&&m==="DELETE"){await e.DB.prepare("UPDATE profiles SET avatar_url=NULL,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").bind(u.id).run();return J({ok:true});}
if(p==="/api/profile"&&m==="PATCH"){let x=await b(),region=["Asia","Europe","North America","South America","India","Oceania","Africa"].includes(x.region)?x.region:"Asia",cls=V(x.main_class||"Unspecified",40);await e.DB.prepare("INSERT INTO profiles(user_id,display_name,bio,accent,region,main_class,player_tag,server_name) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET display_name=excluded.display_name,bio=excluded.bio,accent=excluded.accent,region=excluded.region,main_class=excluded.main_class,player_tag=excluded.player_tag,server_name=excluded.server_name,updated_at=CURRENT_TIMESTAMP").bind(u.id,V(x.display_name||u.username,32),V(x.bio,240),/^#[0-9a-fA-F]{6}$/.test(x.accent)?x.accent:"#8b5cf6",region,cls,V(x.player_tag,24),V(x.server_name||"GASMP",40)).run();let discord=V(x.discord_tag,80);if(discord&&discord!==u.discord_tag){let pending=await e.DB.prepare("SELECT id FROM account_change_requests WHERE user_id=? AND field='discord_tag' AND status='PENDING'").bind(u.id).first();if(!pending)await e.DB.prepare("INSERT INTO account_change_requests(id,user_id,field,old_value,new_value,reason) VALUES(?,?,'discord_tag',?,?,'Player requested Discord account change')").bind(id(),u.id,u.discord_tag||"",discord).run();}return J({ok:true,discord_change_requested:!!(discord&&discord!==u.discord_tag)});}
if(p==="/api/leaderboard"&&m==="GET"){let z=new URL(r.url).searchParams,region=z.get("region"),mode=z.get("mode"),cls=z.get("class"),server=z.get("server"),season=z.get("season"),sql="SELECT u.id,u.username,u.wins,u.losses,u.points,u.career_stars,p.display_name,p.avatar_url,p.region,p.main_class,p.server_name,t.label rank,t.code rank_code,r.stars,t.stars_per_division stars_required,t.sort_order,ROUND(100.0*u.wins/NULLIF(u.wins+u.losses,0),1) win_rate,u.mmr mmr FROM users u LEFT JOIN profiles p ON p.user_id=u.id LEFT JOIN player_ranks r ON r.user_id=u.id LEFT JOIN rank_tiers t ON t.id=r.tier_id WHERE COALESCE(p.visibility,'PUBLIC')='PUBLIC'";let args=[];if(region&&region!=="Global"){sql+=" AND p.region=?";args.push(region);}if(cls){sql+=" AND p.main_class=?";args.push(cls);}if(server){sql+=" AND p.server_name=?";args.push(server);}if(season){sql+=" AND r.season_id=?";args.push(season);}sql+=" ORDER BY u.mmr DESC,t.sort_order DESC,r.stars DESC,u.wins DESC LIMIT 100";let q=await e.DB.prepare(sql).bind(...args).all();if(mode){let wins=await e.DB.prepare("SELECT mr.winner_id,COUNT(*) n FROM match_results mr JOIN match_rooms m ON m.id=mr.room_id WHERE m.mode=? AND mr.verified_at IS NOT NULL GROUP BY mr.winner_id").bind(mode).all(),map=Object.fromEntries(wins.results.map(v=>[v.winner_id,v.n]));q.results=q.results.map(v=>({...v,mode_wins:map[v.id]||0})) .sort((a,b)=>b.mode_wins-a.mode_wins||b.mmr-a.mmr);}return J({players:q.results,filters:{region:region||"Global",mode:mode||"All",class:cls||"All"}});}
if(p==="/api/rank-distribution"&&m==="GET"){let q=await e.DB.prepare("SELECT t.code,t.label,t.badge_color,COUNT(pr.user_id) players FROM rank_tiers t LEFT JOIN player_ranks pr ON pr.tier_id=t.id GROUP BY t.id ORDER BY t.sort_order").all(),total=q.results.reduce((a,v)=>a+v.players,0);return J({tiers:q.results.map(v=>({...v,percentage:total?Math.round(v.players*1000/total)/10:0})),total});}
if(p==="/api/seasons"&&m==="GET"){let q=await e.DB.prepare("SELECT id,name,starts_at,ends_at,status FROM seasons ORDER BY starts_at DESC LIMIT 30").all();return J({seasons:q.results});}
if(p==="/api/seasons/archive"&&m==="GET"){let season=new URL(r.url).searchParams.get("id"),q=await e.DB.prepare("SELECT h.user_id,u.username,h.final_tier rank,h.final_stars stars,h.final_rank_position position,h.final_mmr mmr FROM season_history h JOIN users u ON u.id=h.user_id WHERE h.season_id=? ORDER BY h.final_rank_position ASC,h.final_mmr DESC LIMIT 100").bind(V(season,64)).all();return J({players:q.results});}
if(p==="/api/promotions"&&m==="GET"){let q=await e.DB.prepare("SELECT p.from_tier,p.to_tier,p.created_at,u.username FROM rank_promo_events p JOIN users u ON u.id=p.user_id ORDER BY p.created_at DESC LIMIT 15").all();return J({promotions:q.results});}
if(p==="/api/search"&&m==="GET"){let term=V(new URL(r.url).searchParams.get("q"),40);if(term.length<2)return J({players:[]});let pattern="%"+term+"%",q=await e.DB.prepare("SELECT u.id,u.username,u.minecraft_name,p.display_name,p.player_tag,t.label rank,t.badge_color FROM users u LEFT JOIN profiles p ON p.user_id=u.id LEFT JOIN player_ranks r ON r.user_id=u.id LEFT JOIN rank_tiers t ON t.id=r.tier_id WHERE (u.username LIKE ? OR p.display_name LIKE ? OR p.player_tag LIKE ? OR u.minecraft_name LIKE ? OR u.id LIKE ?) AND COALESCE(p.visibility,'PUBLIC')='PUBLIC' ORDER BY u.username LIMIT 10").bind(pattern,pattern,pattern,pattern,pattern).all();return J({players:q.results});}
let playerRoute=p.match(/^\/api\/players\/([A-Za-z0-9_]{3,24})$/);if(playerRoute&&m==="GET"){let name=playerRoute[1],player=await e.DB.prepare("SELECT u.id,u.username,u.minecraft_name,u.wins,u.losses,u.points,u.mmr,p.display_name,p.avatar_url,p.bio,p.region,p.main_class,p.player_tag,p.server_name,r.tier_id,t.label rank,t.code rank_code,t.badge_color,r.stars,t.stars_per_division stars_required,t.sort_order FROM users u LEFT JOIN profiles p ON p.user_id=u.id LEFT JOIN player_ranks r ON r.user_id=u.id LEFT JOIN rank_tiers t ON t.id=r.tier_id WHERE u.username=? COLLATE NOCASE AND COALESCE(p.visibility,'PUBLIC')='PUBLIC'").bind(name).first();if(!player)return J({error:"Player not found."},404);let matches=await e.DB.prepare("SELECT mr.id,m.code,m.mode,mr.winner_id,mr.duration_seconds,mr.winner_kills,mr.winner_deaths,mr.loser_kills,mr.loser_deaths,mr.winner_accuracy,mr.loser_accuracy,mr.winner_objective,mr.loser_objective,mr.created_at,u.username winner,CASE WHEN m.created_by=? THEN opp.username ELSE creator.username END opponent FROM match_results mr JOIN match_rooms m ON m.id=mr.room_id LEFT JOIN users u ON u.id=mr.winner_id JOIN users creator ON creator.id=m.created_by LEFT JOIN users opp ON opp.id=m.opponent_id WHERE (m.created_by=? OR m.opponent_id=?) AND mr.verified_at IS NOT NULL ORDER BY mr.created_at DESC LIMIT 30").bind(player.id,player.id,player.id).all(),events=await e.DB.prepare("SELECT re.stars_delta,re.stars_after,re.reason,re.created_at,re.mmr_after progress,t.label rank FROM rank_events re LEFT JOIN rank_tiers t ON t.id=re.tier_id WHERE re.user_id=? ORDER BY re.created_at DESC LIMIT 60").bind(player.id).all(),comments=await e.DB.prepare("SELECT c.id,c.body,c.created_at,u.username FROM profile_comments c JOIN users u ON u.id=c.author_id WHERE c.profile_user_id=? ORDER BY c.created_at DESC LIMIT 30").bind(player.id).all(),creator=await e.DB.prepare("SELECT platform,channel_url,verified,description FROM creator_profiles WHERE user_id=?").bind(player.id).first();let w=matches.results.filter(m=>m.winner_id===player.id).length,l=matches.results.length-w,k=matches.results.reduce((a,m)=>a+(m.winner_id===player.id?m.winner_kills:m.loser_kills),0),d=matches.results.reduce((a,m)=>a+(m.winner_id===player.id?m.winner_deaths:m.loser_deaths),0),accuracy=matches.results.length?matches.results.reduce((a,m)=>a+(m.winner_id===player.id?m.winner_accuracy||0:m.loser_accuracy||0),0)/matches.results.length:0,objective=matches.results.length?matches.results.reduce((a,m)=>a+(m.winner_id===player.id?m.winner_objective||0:m.loser_objective||0),0)/matches.results.length:0,classStats=await e.DB.prepare("SELECT cls class,COUNT(*) games,ROUND(100.0*SUM(win)/COUNT(*),1) win_rate FROM (SELECT winner_class cls,1 win FROM match_results WHERE winner_id=? AND verified_at IS NOT NULL AND winner_class IS NOT NULL UNION ALL SELECT loser_class cls,0 win FROM match_results mr JOIN match_rooms m ON m.id=mr.room_id WHERE (m.created_by=? OR m.opponent_id=?) AND mr.winner_id<>? AND mr.verified_at IS NOT NULL AND loser_class IS NOT NULL) GROUP BY cls ORDER BY games DESC LIMIT 5").bind(player.id,player.id,player.id,player.id).all(),weaponStats=await e.DB.prepare("SELECT mr.weapon,COUNT(*) games,ROUND(100.0*SUM(CASE WHEN mr.winner_id=? THEN 1 ELSE 0 END)/COUNT(*),1) win_rate FROM match_results mr JOIN match_rooms m ON m.id=mr.room_id WHERE (m.created_by=? OR m.opponent_id=?) AND mr.verified_at IS NOT NULL AND mr.weapon IS NOT NULL GROUP BY mr.weapon ORDER BY games DESC LIMIT 5").bind(player.id,player.id,player.id).all(),rankAverage=await e.DB.prepare("SELECT AVG(CASE WHEN mr.winner_id=u.id THEN COALESCE(mr.winner_accuracy,0) ELSE COALESCE(mr.loser_accuracy,0) END) accuracy,AVG(CASE WHEN mr.winner_id=u.id THEN COALESCE(mr.winner_objective,0) ELSE COALESCE(mr.loser_objective,0) END) objective,AVG(CASE WHEN mr.winner_id=u.id THEN 100.0 ELSE 0.0 END) win_rate,AVG(100.0/(1+CASE WHEN mr.winner_id=u.id THEN mr.winner_deaths ELSE mr.loser_deaths END)) survival FROM users u JOIN player_ranks pr ON pr.user_id=u.id JOIN match_rooms m ON (m.created_by=u.id OR m.opponent_id=u.id) JOIN match_results mr ON mr.room_id=m.id AND mr.verified_at IS NOT NULL WHERE pr.tier_id=?").bind(player.tier_id).first();return J({player,rankAverage,stats:{matches:matches.results.length,win_rate:matches.results.length?Math.round(w*1000/matches.results.length)/10:0,kills:k,deaths:d,kd:d?Math.round(k/d*100)/100:k,accuracy:Math.round(accuracy*10)/10,objective:Math.round(objective*10)/10,survival:matches.results.length?Math.round(matches.results.length*1000/(matches.results.length+d))/10:0},classStats:classStats.results,weaponStats:weaponStats.results,matches:matches.results,events:events.results,comments:comments.results,creator});}
if(p==="/api/compare"&&m==="GET"){let z=new URL(r.url).searchParams,a=V(z.get("a"),24),bb=V(z.get("b"),24);let rows=await e.DB.prepare("SELECT u.username,u.wins,u.losses,u.points,u.mmr,p.region,p.main_class,t.label rank,r.stars,t.stars_per_division stars_required,ROUND(100.0*u.wins/NULLIF(u.wins+u.losses,0),1) win_rate FROM users u LEFT JOIN profiles p ON p.user_id=u.id LEFT JOIN player_ranks r ON r.user_id=u.id LEFT JOIN rank_tiers t ON t.id=r.tier_id WHERE u.username IN (?,?) COLLATE NOCASE").bind(a,bb).all();return J({players:rows.results});}
if(p==="/api/live-match"&&m==="GET"){let code=V(new URL(r.url).searchParams.get("code"),16),room=await e.DB.prepare("SELECT id,code,mode,status,created_at FROM match_rooms WHERE code=? COLLATE NOCASE AND status IN ('STAFF_PINGED','ACCEPTED','IN_PROGRESS','UNDER_REVIEW')").bind(code).first();if(!room)return J({error:"No active lobby found."},404);let players=await e.DB.prepare("SELECT u.username,u.wins,u.losses,u.mmr,ROUND(100.0*u.wins/NULLIF(u.wins+u.losses,0),1) win_rate,t.label rank,r.stars,t.stars_per_division stars_required,p.region,p.main_class FROM match_participants mp JOIN users u ON u.id=mp.user_id LEFT JOIN player_ranks r ON r.user_id=u.id LEFT JOIN rank_tiers t ON t.id=r.tier_id LEFT JOIN profiles p ON p.user_id=u.id WHERE mp.room_id=?").bind(room.id).all();return J({room,players:players.results});}
if(p==="/api/lfg"&&m==="GET"){let q=await e.DB.prepare("SELECT l.*,u.username,t.label rank FROM lfg_posts l JOIN users u ON u.id=l.user_id LEFT JOIN player_ranks r ON r.user_id=u.id LEFT JOIN rank_tiers t ON t.id=r.tier_id WHERE l.status='OPEN' ORDER BY l.created_at DESC LIMIT 60").all();return J({posts:q.results});}
if(p==="/api/lfg"&&m==="POST"){let x=await b(),region=["Asia","Europe","North America","South America","India","Oceania","Africa"].includes(x.region)?x.region:"Asia";let pid=id();await e.DB.prepare("INSERT INTO lfg_posts(id,user_id,region,mode,required_rank,role,description) VALUES(?,?,?,?,?,?,?)").bind(pid,u.id,region,V(x.mode||"Any",40),V(x.required_rank||"Any",40),V(x.role||"Any",40),V(x.description,300)).run();return J({ok:true,id:pid},201);}
if(p==="/api/clans"&&m==="GET"){let q=await e.DB.prepare("SELECT c.id,c.name,c.tag,c.description,u.username owner,(SELECT COUNT(*) FROM clan_members cm WHERE cm.clan_id=c.id) members,(SELECT COALESCE(SUM(us.wins),0) FROM clan_members cm JOIN users us ON us.id=cm.user_id WHERE cm.clan_id=c.id) wins FROM clans c JOIN users u ON u.id=c.owner_id ORDER BY wins DESC,members DESC LIMIT 50").all();return J({clans:q.results});}
if(p==="/api/clans"&&m==="POST"){let x=await b(),name=V(x.name,40),tag=V(x.tag,6).toUpperCase();if(name.length<3||tag.length<2)return J({error:"Clan name needs 3+ characters and tag 2–6 characters."},400);let cid=id();try{await e.DB.batch([e.DB.prepare("INSERT INTO clans(id,name,tag,owner_id,description) VALUES(?,?,?,?,?)").bind(cid,name,tag,u.id,V(x.description,300)),e.DB.prepare("INSERT INTO clan_members(clan_id,user_id,role) VALUES(?,?,'owner')").bind(cid,u.id)]);return J({ok:true,id:cid},201);}catch{return J({error:"Clan name or tag is already taken, or you already belong to a clan."},409);}}
let cj=p.match(/^\/api\/clans\/([a-f0-9-]+)\/join$/);if(cj&&m==="POST"){try{await e.DB.prepare("INSERT INTO clan_members(clan_id,user_id) VALUES(?,?)").bind(cj[1],u.id).run();return J({ok:true},201);}catch{return J({error:"Already in a clan or clan not found."},409);}}
if(p==="/api/patch-notes"&&m==="GET"){let q=await e.DB.prepare("SELECT n.id,n.title,n.version,n.body,n.created_at,u.username author FROM patch_notes n LEFT JOIN users u ON u.id=n.author_id WHERE n.published=1 ORDER BY n.created_at DESC LIMIT 50").all();return J({notes:q.results});}
if(p==="/api/patch-notes"&&m==="POST"){if(!["owner","admin","moderator"].includes(u.role))return J({error:"Moderator or higher required."},403);let x=await b(),nid=id();await e.DB.prepare("INSERT INTO patch_notes(id,title,version,body,author_id) VALUES(?,?,?,?,?)").bind(nid,V(x.title,100),V(x.version,30),V(x.body,5000),u.id).run();return J({ok:true,id:nid},201);}
if(p==="/api/meta"&&m==="GET"){let q=await e.DB.prepare("SELECT m.mode,COUNT(*) matches,COUNT(DISTINCT mr.winner_id) players FROM match_rooms m JOIN match_results mr ON mr.room_id=m.id WHERE mr.verified_at IS NOT NULL GROUP BY m.mode ORDER BY matches DESC").all(),classes=await e.DB.prepare("SELECT cls class,COUNT(*) matches,SUM(win) wins,ROUND(100.0*SUM(win)/COUNT(*),1) win_rate FROM (SELECT winner_class cls,1 win FROM match_results WHERE verified_at IS NOT NULL AND winner_class IS NOT NULL UNION ALL SELECT loser_class cls,0 win FROM match_results WHERE verified_at IS NOT NULL AND loser_class IS NOT NULL) GROUP BY cls ORDER BY win_rate DESC,matches DESC").all(),weapons=await e.DB.prepare("SELECT weapon,COUNT(*) matches FROM match_results WHERE verified_at IS NOT NULL AND weapon IS NOT NULL GROUP BY weapon ORDER BY matches DESC LIMIT 20").all();return J({modes:q.results,classes:classes.results,weapons:weapons.results,notice:"Meta rankings use verified match data only."});}
if(p==="/api/synergy"&&m==="GET"){let q=await e.DB.prepare("SELECT u.username,COUNT(*) games,SUM(CASE WHEN mr.winner_id=? THEN 1 ELSE 0 END) wins,ROUND(100.0*SUM(CASE WHEN mr.winner_id=? THEN 1 ELSE 0 END)/COUNT(*),1) win_rate FROM friendships f JOIN users u ON u.id=CASE WHEN f.requester_id=? THEN f.addressee_id ELSE f.requester_id END JOIN match_participants a ON a.user_id=? JOIN match_participants b ON b.room_id=a.room_id AND b.user_id=u.id JOIN match_results mr ON mr.room_id=a.room_id WHERE f.status='accepted' AND (f.requester_id=? OR f.addressee_id=?) AND mr.verified_at IS NOT NULL GROUP BY u.id ORDER BY win_rate DESC,games DESC LIMIT 20").bind(u.id,u.id,u.id,u.id,u.id,u.id).all();return J({teammates:q.results});}
if(p==="/api/creators"&&m==="GET"){let q=await e.DB.prepare("SELECT c.platform,c.channel_url,c.verified,c.description,u.username,p.display_name,t.label rank FROM creator_profiles c JOIN users u ON u.id=c.user_id LEFT JOIN profiles p ON p.user_id=u.id LEFT JOIN player_ranks r ON r.user_id=u.id LEFT JOIN rank_tiers t ON t.id=r.tier_id ORDER BY c.verified DESC,u.username").all();return J({creators:q.results});}
if(p==="/api/creator-profile"&&m==="POST"){let x=await b(),platform=V(x.platform,20),url=V(x.channel_url,300);if(!["Twitch","YouTube","TikTok"].includes(platform)||!/^https:\/\//.test(url))return J({error:"Choose a supported platform and a valid HTTPS channel URL."},400);await e.DB.prepare("INSERT INTO creator_profiles(user_id,platform,channel_url,description) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET platform=excluded.platform,channel_url=excluded.channel_url,description=excluded.description").bind(u.id,platform,url,V(x.description,300)).run();return J({ok:true,verification_pending:true});}
if(p==="/api/store"&&m==="GET"){let q=await e.DB.prepare("SELECT id,code,name,price_cents,currency,perks_json,limited_until,preview_url FROM rank_products WHERE active=1 ORDER BY price_cents").all();return J({products:q.results});}
if(p==="/api/store/orders"&&m==="POST"){let x=await b(),product=await e.DB.prepare("SELECT id FROM rank_products WHERE id=? AND active=1").bind(V(x.product_id,64)).first(),ign=V(x.target_ign,32);if(!product||!/^[A-Za-z0-9_]{1,32}$/.test(ign))return J({error:"Choose an available rank and enter a valid Minecraft username."},400);let gift=V(x.gift_username,24)||null;if(gift&&!await e.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE").bind(gift).first())return J({error:"Gift recipient username was not found."},404);let oid=id();await e.DB.prepare("INSERT INTO rank_orders(id,buyer_id,product_id,target_ign,gift_username,status) VALUES(?,?,?,?,?,'pending')").bind(oid,u.id,product.id,ign,gift).run();return J({ok:true,order_id:oid,status:"pending",message:"Order request recorded. Payment and automatic rank delivery are not connected yet."},201);}
if(p==="/api/stream-token"&&m==="POST"){let raw=R()+R(),hash=await H(raw);await e.DB.prepare("INSERT INTO stream_tokens(id,user_id,token_hash) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET token_hash=excluded.token_hash,created_at=CURRENT_TIMESTAMP").bind(id(),u.id,hash).run();return J({ok:true,url:new URL(r.url).origin+"/overlay/"+raw});}
if(p==="/api/profile-comments"&&m==="POST"){let x=await b(),target=await e.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE").bind(V(x.username,24)).first(),body=V(x.body,500);if(!target||target.id===u.id||!body)return J({error:"Choose another player and enter a comment."},400);await e.DB.prepare("INSERT INTO profile_comments(id,profile_user_id,author_id,body) VALUES(?,?,?,?)").bind(id(),target.id,u.id,body).run();return J({ok:true},201);}
if(p==="/api/matches"&&m==="GET"){let q=await e.DB.prepare("SELECT m.id,m.code,m.mode,m.format,m.status,m.created_at,u.username creator FROM match_rooms m JOIN users u ON u.id=m.created_by WHERE m.status IN ('OPEN','STAFF_PINGED','ACCEPTED','IN_PROGRESS','UNDER_REVIEW') ORDER BY m.created_at DESC LIMIT 50").all();return J({matches:q.results});}
if(p==="/api/matches"&&m==="POST"){
 let x=await b(),op=V(x.opponent,24),target=op?await e.DB.prepare("SELECT id,username FROM users WHERE username=? COLLATE NOCASE").bind(op).first():null;
 if(!op)return J({error:"Choose an opponent to create a ranked room."},400);
 if(!target)return J({error:"Opponent not found."},404);
 if(target.id===u.id)return J({error:"You cannot challenge yourself."},400);
 let mid=id(),code=R().slice(0,6).toUpperCase(),mode=V(x.mode||"Classic",32),format=["BO1","BO3","BO5"].includes(x.format)?x.format:"BO1";
 await e.DB.prepare("INSERT INTO match_rooms(id,code,created_by,opponent_id,mode,format,status) VALUES(?,?,?,?,?,?,'STAFF_PINGED')").bind(mid,code,u.id,target.id,mode,format).run();
 await e.DB.prepare("INSERT INTO match_participants(room_id,user_id,team) VALUES(?,?,'A')").bind(mid,u.id).run();
 await e.DB.prepare("INSERT INTO match_participants(room_id,user_id,team) VALUES(?,?,'B')").bind(mid,target.id).run();
 await e.DB.prepare("INSERT INTO staff_notifications(id,type,reference_id,title,body) VALUES(?,'MATCH_ROOM',?,'New PvP room',?)").bind(id(),mid,u.username+" created room "+code).run();
 let payload={match_id:mid,code,mode,format,status:"STAFF_PINGED",creator:u.username,opponent:target.username,created_at:new Date().toISOString(),url:"https://rank-gasmp.pages.dev/"};
 try{await e.DB.prepare("INSERT OR IGNORE INTO discord_outbox(id,event_type,reference_id,payload_json) VALUES(?,?,?,?)").bind(id(),"MATCH_CREATED",mid,JSON.stringify(payload)).run();}
 catch(err){console.error("GASMP Discord outbox enqueue failed",err);}
 return J({id:mid,code,status:"STAFF_PINGED",discord_sync:"queued"},201);
}
if(p==="/api/feed"&&m==="GET"){let q=await e.DB.prepare("SELECT p.id,p.caption,p.created_at,u.username,pr.display_name,(SELECT COUNT(*) FROM reactions r WHERE r.post_id=p.id) likes,EXISTS(SELECT 1 FROM reactions r WHERE r.post_id=p.id AND r.user_id=?) liked FROM posts p JOIN users u ON u.id=p.user_id LEFT JOIN profiles pr ON pr.user_id=u.id WHERE p.visibility='public' ORDER BY p.created_at DESC LIMIT 50").bind(u.id).all();return J({posts:q.results});}
if(p==="/api/posts"&&m==="POST"){let x=await b(),c=V(x.caption,1200);if(!c)return J({error:"Post cannot be empty."},400);await e.DB.prepare("INSERT INTO posts(id,user_id,caption) VALUES(?,?,?)").bind(id(),u.id,c).run();return J({ok:true},201);}
let lk=p.match(/^\/api\/posts\/([a-f0-9-]+)\/like$/);if(lk&&m==="POST"){let old=await e.DB.prepare("SELECT post_id FROM reactions WHERE post_id=? AND user_id=?").bind(lk[1],u.id).first();if(old)await e.DB.prepare("DELETE FROM reactions WHERE post_id=? AND user_id=?").bind(lk[1],u.id).run();else await e.DB.prepare("INSERT INTO reactions(post_id,user_id) VALUES(?,?)").bind(lk[1],u.id).run();return J({liked:!old});}
if(p==="/api/friends"&&m==="GET"){let q=await e.DB.prepare("SELECT f.id,f.status,f.requester_id,f.addressee_id,u.username,p.display_name,p.avatar_url FROM friendships f JOIN users u ON u.id=CASE WHEN f.requester_id=? THEN f.addressee_id ELSE f.requester_id END LEFT JOIN profiles p ON p.user_id=u.id WHERE f.requester_id=? OR f.addressee_id=? ORDER BY f.created_at DESC").bind(u.id,u.id,u.id).all();return J({friends:q.results});}
if(p==="/api/friends"&&m==="POST"){let x=await b(),target=await e.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE").bind(V(x.username,24)).first();if(!target||target.id===u.id)return J({error:"Invalid friend."},400);if(await e.DB.prepare("SELECT 1 FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").bind(u.id,target.id,target.id,u.id).first())return J({error:"This friend request cannot be sent."},403);await e.DB.prepare("INSERT OR IGNORE INTO friendships(id,requester_id,addressee_id) VALUES(?,?,?)").bind(id(),u.id,target.id).run();await e.DB.prepare("INSERT INTO notifications(id,user_id,type,title,body,link) VALUES(?,?,'FRIEND_REQUEST','New friend request',?, '/?tab=friends')").bind(id(),target.id,u.username+" sent you a friend request.").run();return J({ok:true},201);}
let fr=p.match(/^\/api\/friends\/([a-f0-9-]+)\/(accept|reject|remove)$/);if(fr&&m==="POST"){let f=await e.DB.prepare("SELECT * FROM friendships WHERE id=?").bind(fr[1]).first();if(!f)return J({error:"Friend request not found."},404);if(fr[2]==="accept"||fr[2]==="reject"){if(f.addressee_id!==u.id||f.status!=="pending")return J({error:"Only the recipient can respond to a pending request."},403);if(fr[2]==="accept")await e.DB.prepare("UPDATE friendships SET status='accepted' WHERE id=?").bind(f.id).run();else await e.DB.prepare("DELETE FROM friendships WHERE id=?").bind(f.id).run();await e.DB.prepare("INSERT INTO notifications(id,user_id,type,title,body) VALUES(?,?,'FRIEND_UPDATE','Friend request update',?)").bind(id(),f.requester_id,u.username+(fr[2]==="accept"?" accepted":" declined")+" your friend request.").run();return J({ok:true});}if(f.requester_id!==u.id&&f.addressee_id!==u.id)return J({error:"Not your friendship."},403);await e.DB.prepare("DELETE FROM friendships WHERE id=?").bind(f.id).run();return J({ok:true});}
if(p==="/api/messages"&&m==="GET"){let peer=await e.DB.prepare("SELECT id,username FROM users WHERE username=? COLLATE NOCASE").bind(V(new URL(r.url).searchParams.get("with"),24)).first();if(!peer||peer.id===u.id)return J({error:"Choose a valid friend."},400);let accepted=await e.DB.prepare("SELECT id FROM friendships WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))").bind(u.id,peer.id,peer.id,u.id).first();if(!accepted)return J({error:"Direct messages are available between accepted friends."},403);if(await e.DB.prepare("SELECT 1 FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").bind(u.id,peer.id,peer.id,u.id).first())return J({error:"Messaging is unavailable."},403);let q=await e.DB.prepare("SELECT d.id,d.sender_id,d.recipient_id,d.body,d.created_at,d.read_at,s.username sender,r.username recipient FROM direct_messages d JOIN users s ON s.id=d.sender_id JOIN users r ON r.id=d.recipient_id WHERE (d.sender_id=? AND d.recipient_id=?) OR (d.sender_id=? AND d.recipient_id=?) ORDER BY d.created_at DESC LIMIT 100").bind(u.id,peer.id,peer.id,u.id).all();await e.DB.prepare("UPDATE direct_messages SET read_at=CURRENT_TIMESTAMP WHERE sender_id=? AND recipient_id=? AND read_at IS NULL").bind(peer.id,u.id).run();return J({messages:q.results.reverse(),friend:peer.username});}
if(p==="/api/messages"&&m==="POST"){let x=await b(),peer=await e.DB.prepare("SELECT id,username FROM users WHERE username=? COLLATE NOCASE").bind(V(x.to,24)).first(),body=V(x.body,2000);if(!peer||peer.id===u.id||!body)return J({error:"Choose a friend and enter a message."},400);let accepted=await e.DB.prepare("SELECT id FROM friendships WHERE status='accepted' AND ((requester_id=? AND addressee_id=?) OR (requester_id=? AND addressee_id=?))").bind(u.id,peer.id,peer.id,u.id).first();if(!accepted)return J({error:"Direct messages are available between accepted friends."},403);if(await e.DB.prepare("SELECT 1 FROM blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)").bind(u.id,peer.id,peer.id,u.id).first())return J({error:"Messaging is unavailable."},403);let mid=id();await e.DB.batch([e.DB.prepare("INSERT INTO direct_messages(id,sender_id,recipient_id,body) VALUES(?,?,?,?)").bind(mid,u.id,peer.id,body),e.DB.prepare("INSERT INTO notifications(id,user_id,type,title,body,link) VALUES(?,?,'DIRECT_MESSAGE','New message',?, '/?tab=friends')").bind(id(),peer.id,"Message from "+u.username)]);return J({ok:true,id:mid},201);}
if(p==="/api/comments"&&m==="POST"){let x=await b(),text=V(x.body,500),post=V(x.post_id,64);if(!text)return J({error:"Comment cannot be empty."},400);await e.DB.prepare("INSERT INTO comments(id,post_id,user_id,body) VALUES(?,?,?,?)").bind(id(),post,u.id,text).run();return J({ok:true},201);}
if(p==="/api/reports"&&m==="POST"){let x=await b();if(!["user","post","comment","match"].includes(x.target_type))return J({error:"Invalid report target."},400);await e.DB.prepare("INSERT INTO reports(id,reporter_id,target_type,target_id,reason,details) VALUES(?,?,?,?,?,?)").bind(id(),u.id,x.target_type,V(x.target_id,64),V(x.reason,80),V(x.details,500)).run();return J({ok:true},201);}
if(p==="/api/shop"&&m==="GET"){let items=await e.DB.prepare("SELECT id,name,description,category,price_points,stock,image_key FROM shop_items WHERE active=1 ORDER BY category,name").all(),orders=await e.DB.prepare("SELECT o.id,o.quantity,o.total_points,o.status,o.minecraft_name,o.staff_note,o.created_at,i.name item_name FROM shop_orders o JOIN shop_items i ON i.id=o.item_id WHERE o.user_id=? ORDER BY o.created_at DESC LIMIT 30").bind(u.id).all(),wallet=await e.DB.prepare("SELECT balance FROM wallets WHERE user_id=?").bind(u.id).first();return J({items:items.results,orders:orders.results,balance:wallet?.balance||0});}
if(p==="/api/shop/orders"&&m==="POST"){let x=await b(),item=await e.DB.prepare("SELECT id,name,price_points FROM shop_items WHERE id=? AND active=1").bind(V(x.item_id,64)).first(),quantity=Math.max(1,Math.min(10,Math.floor(Number(x.quantity)||1))),ign=V(x.minecraft_name||u.minecraft_name,32);if(!item)return J({error:"This shop item is unavailable."},404);if(!/^[A-Za-z0-9_]{1,32}$/.test(ign))return J({error:"Set a valid Minecraft username in your profile first."},400);let oid=id();try{await e.DB.prepare("INSERT INTO shop_orders(id,user_id,item_id,quantity,total_points,minecraft_name) VALUES(?,?,?,?,?,?)").bind(oid,u.id,item.id,quantity,item.price_points*quantity,ign).run();return J({ok:true,order_id:oid,total_points:item.price_points*quantity},201);}catch(err){console.error("GASMP shop order failed",err);return J({error:String(err).includes("SHOP_ORDER_INVALID")?"Not enough points or stock is unavailable.":"Could not place this order."},400);}}
if(p==="/api/settings"&&m==="GET"){let x=await e.DB.prepare("SELECT theme_mode,accent,sound_enabled,contrast_mode FROM user_settings WHERE user_id=?").bind(u.id).first();return J({settings:x||{theme_mode:"dark",accent:"violet",sound_enabled:1,contrast_mode:"normal"}});}
if(p==="/api/settings"&&m==="PATCH"){let x=await b(),theme=["dark","light","system"].includes(x.theme_mode)?x.theme_mode:"dark",contrast=x.contrast_mode==="high"?"high":"normal",accent=(["violet","blue","cyan","red","green","orange","rainbow"].includes(x.accent)||/^#[0-9a-fA-F]{6}$/.test(x.accent))?x.accent:"violet",sound=x.sound_enabled===false?0:1;await e.DB.prepare("INSERT INTO user_settings(user_id,theme_mode,accent,sound_enabled,contrast_mode) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET theme_mode=excluded.theme_mode,accent=excluded.accent,sound_enabled=excluded.sound_enabled,contrast_mode=excluded.contrast_mode,updated_at=CURRENT_TIMESTAMP").bind(u.id,theme,accent,sound,contrast).run();return J({ok:true,settings:{theme_mode:theme,accent,sound_enabled:sound,contrast_mode:contrast}});}
if(p==="/api/notifications"&&m==="GET"){let q=await e.DB.prepare("SELECT id,type,title,body,link,read_at,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 50").bind(u.id).all();return J({notifications:q.results});}
if(p==="/api/notifications/read"&&m==="POST"){let x=await b();if(x.all)await e.DB.prepare("UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE user_id=? AND read_at IS NULL").bind(u.id).run();else await e.DB.prepare("UPDATE notifications SET read_at=CURRENT_TIMESTAMP WHERE id=? AND user_id=?").bind(V(x.id,64),u.id).run();return J({ok:true});}
let isStaff=["helper","moderator","admin","owner","developer"].includes(u.role);

if(p==="/api/staff/overview"&&m==="GET"){
 if(!isStaff)return J({error:"Staff only."},403);
 const queries=await Promise.all([
  e.DB.prepare("SELECT COUNT(*) n FROM users").first(),
  e.DB.prepare("SELECT COUNT(*) n FROM match_results WHERE verified_at IS NOT NULL").first(),
  e.DB.prepare("SELECT COUNT(*) n FROM match_results WHERE verified_at IS NULL").first(),
  e.DB.prepare("SELECT COUNT(*) n FROM community_lobby_reward_claims WHERE status='PENDING'").first(),
  e.DB.prepare("SELECT COUNT(*) n FROM reports WHERE status='OPEN'").first(),
  e.DB.prepare("SELECT COUNT(*) n FROM shop_orders WHERE status IN ('pending','approved')").first(),
  e.DB.prepare("SELECT COUNT(*) n FROM creator_profiles WHERE verified=0").first(),
  e.DB.prepare("SELECT COUNT(*) n FROM community_lobbies WHERE status='OPEN'").first(),
  e.DB.prepare("SELECT COALESCE(SUM(points),0) n FROM users").first()
 ]);
 const keys=["players","verified_matches","pending_matches","pending_lobby_rewards","open_reports","open_shop_orders","creators_to_verify","open_lobbies","points_in_circulation"];
 return J({metrics:Object.fromEntries(keys.map((key,i)=>[key,Number(queries[i]?.n)||0]))});
}
if(p==="/api/staff/audit"&&m==="GET"){
 if(!isStaff)return J({error:"Staff only."},403);
 const rows=await e.DB.prepare("SELECT a.id,a.action,a.target_type,a.target_id,a.detail,a.created_at,u.username actor FROM audit_log a LEFT JOIN users u ON u.id=a.actor_id ORDER BY a.created_at DESC LIMIT 40").all();
 return J({events:rows.results||[]});
}


const canManagePlayers=["owner","admin","developer"].includes(u.role);
if(p==="/api/staff/users/search"&&m==="GET"){
 if(!canManagePlayers)return J({error:"Owner, admin or developer permission required."},403);
 const term=V(new URL(r.url).searchParams.get("q"),48);
 if(term.length<2)return J({error:"Enter at least 2 characters to search."},400);
 const pattern="%"+term+"%";
 const rows=await e.DB.prepare("SELECT u.id,u.email,u.username,COALESCE(ac.status,'ACTIVE') account_status,CASE WHEN EXISTS(SELECT 1 FROM developer_accounts d WHERE d.user_id=u.id) THEN 'developer' ELSE u.role END role,u.mmr,u.career_stars,u.wins,u.losses,p.display_name,p.avatar_url,p.visibility,u.points,t.code rank_code,t.label rank,pr.stars FROM users u LEFT JOIN profiles p ON p.user_id=u.id LEFT JOIN user_account_controls ac ON ac.user_id=u.id LEFT JOIN player_ranks pr ON pr.user_id=u.id LEFT JOIN rank_tiers t ON t.id=pr.tier_id WHERE u.username LIKE ? COLLATE NOCASE OR p.display_name LIKE ? COLLATE NOCASE OR u.minecraft_name LIKE ? COLLATE NOCASE ORDER BY CASE WHEN u.username=? COLLATE NOCASE THEN 0 ELSE 1 END,u.username LIMIT 15").bind(pattern,pattern,pattern,term).all();
 return J({users:rows.results||[]});
}

let staffAccount=p.match(/^\/api\/staff\/users\/([a-f0-9-]+)\/account$/);
if(staffAccount&&m==="POST"){
 if(!canManagePlayers)return J({error:"Owner, admin or developer permission required."},403);
 const x=await b(),target=await e.DB.prepare("SELECT id,username,email,role FROM users WHERE id=?").bind(staffAccount[1]).first();
 if(!target)return J({error:"Player not found."},404);
 const isDeveloper=!!await e.DB.prepare("SELECT 1 FROM developer_accounts WHERE user_id=?").bind(target.id).first();
 if(target.role==="owner")return J({error:"The owner account is protected."},403);
 if((target.role==="admin"||isDeveloper)&&u.role!=="owner")return J({error:"Only the owner can edit staff accounts."},403);
 const username=V(x.username,24),email=V(x.email,160).toLowerCase();
 if(!/^[A-Za-z0-9_]{3,24}$/.test(username))return J({error:"Username must be 3–24 letters, numbers or underscores."},400);
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return J({error:"Enter a valid email address."},400);
 const duplicate=await e.DB.prepare("SELECT id FROM users WHERE id<>? AND (username=? COLLATE NOCASE OR email=? COLLATE NOCASE)").bind(target.id,username,email).first();
 if(duplicate)return J({error:"That username or email is already in use."},409);
 await e.DB.batch([
  e.DB.prepare("UPDATE users SET username=?,email=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(username,email,target.id),
  e.DB.prepare("UPDATE profiles SET display_name=? WHERE user_id=? AND display_name=?").bind(username,target.id,target.username),
  e.DB.prepare("INSERT INTO audit_log(id,actor_id,action,target_type,target_id,detail) VALUES(?,?,'STAFF_ACCOUNT_UPDATE','user',?,?)").bind(id(),u.id,target.id,"Updated account details for @"+target.username)
 ]);
 return J({ok:true,id:target.id,username,email});
}
let staffStatus=p.match(/^\/api\/staff\/users\/([a-f0-9-]+)\/status$/);
if(staffStatus&&m==="POST"){
 if(!canManagePlayers)return J({error:"Owner, admin or developer permission required."},403);
 const x=await b(),target=await e.DB.prepare("SELECT u.id,u.username,u.role,EXISTS(SELECT 1 FROM developer_accounts d WHERE d.user_id=u.id) is_developer FROM users u WHERE u.id=?").bind(staffStatus[1]).first();
 if(!target)return J({error:"Player not found."},404);
 if(target.role==="owner")return J({error:"The owner account is protected."},403);
 if((target.role==="admin"||target.is_developer)&&u.role!=="owner")return J({error:"Only the owner can change staff account access."},403);
 const status=x.suspended===true?"SUSPENDED":"ACTIVE",reason=V(x.reason,240);
 await e.DB.batch([
  e.DB.prepare("INSERT INTO user_account_controls(user_id,status,reason,updated_by,updated_at) VALUES(?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(user_id) DO UPDATE SET status=excluded.status,reason=excluded.reason,updated_by=excluded.updated_by,updated_at=CURRENT_TIMESTAMP").bind(target.id,status,reason,u.id),
  ...(status==="SUSPENDED"?[e.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(target.id)]:[]),
  e.DB.prepare("INSERT INTO audit_log(id,actor_id,action,target_type,target_id,detail) VALUES(?,?,?,?,?,?)").bind(id(),u.id,status==="SUSPENDED"?"STAFF_ACCOUNT_SUSPEND":"STAFF_ACCOUNT_RESTORE","user",target.id,(status==="SUSPENDED"?"Suspended ":"Restored ")+ "@"+target.username+(reason?" · "+reason:""))
 ]);
 return J({ok:true,username:target.username,status});
}

let staffRank=p.match(/^\/api\/staff\/users\/([a-f0-9-]+)\/rank$/);
if(staffRank&&m==="POST"){
 if(!canManagePlayers)return J({error:"Owner, admin or developer permission required."},403);
 const x=await b(),code=V(x.tier_code,32).toUpperCase();
 const target=await e.DB.prepare("SELECT id,username,career_stars,mmr,role FROM users WHERE id=?").bind(staffRank[1]).first();
 if(!target)return J({error:"Player not found."},404);
 if(target.role==="owner"&&u.role!=="owner")return J({error:"Only the owner can edit the owner's rank."},403);
 const tierRows=await e.DB.prepare("SELECT id,code,label,sort_order,stars_per_division FROM rank_tiers ORDER BY sort_order").all(),allTiers=tierRows.results||[];
 const index=allTiers.findIndex(t=>t.code===code);
 if(index<0)return J({error:"Choose a valid rank tier."},400);
 const chosen=allTiers[index],old=await e.DB.prepare("SELECT pr.tier_id,pr.stars,pr.season_id,t.label,t.sort_order FROM player_ranks pr JOIN rank_tiers t ON t.id=pr.tier_id WHERE pr.user_id=?").bind(target.id).first();
 const priorCareer=Number(target.career_stars)||0;
 const localStars=old&&Number(old.tier_id)===Number(chosen.id)?Number(old.stars)||0:0;
 const baseline=allTiers.slice(0,index).reduce((sum,t)=>sum+Number(t.stars_per_division||0),0);
 const careerAfter=Math.max(priorCareer,baseline+localStars);
 const active=await e.DB.prepare("SELECT id FROM seasons WHERE status='ACTIVE' LIMIT 1").first();
 const seasonId=old?.season_id||active?.id||null,delta=careerAfter-priorCareer;
 const ops=[
  e.DB.prepare("INSERT INTO player_ranks(user_id,tier_id,division,stars,season_id) VALUES(?,?,1,?,?) ON CONFLICT(user_id) DO UPDATE SET tier_id=excluded.tier_id,division=1,stars=excluded.stars,season_id=COALESCE(player_ranks.season_id,excluded.season_id),updated_at=CURRENT_TIMESTAMP").bind(target.id,chosen.id,localStars,seasonId),
  e.DB.prepare("UPDATE users SET career_stars=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(careerAfter,target.id),
  e.DB.prepare("INSERT INTO rank_events(id,user_id,season_id,tier_id,stars_delta,stars_after,points_delta,reason,mmr_after) VALUES(?,?,?,?,?,?,0,'STAFF_RANK_OVERRIDE',?)").bind(id(),target.id,seasonId,chosen.id,delta,localStars,Number(target.mmr)||1000),
  e.DB.prepare("INSERT INTO notifications(id,user_id,type,title,body) VALUES(?,?,'STAFF_RANK','Rank updated by staff',?)").bind(id(),target.id,"Your rank was set to "+chosen.label+" by staff."),
  e.DB.prepare("INSERT INTO audit_log(id,actor_id,action,target_type,target_id,detail) VALUES(?,?,'STAFF_RANK_OVERRIDE','user',?,?)").bind(id(),u.id,target.id,"Set @"+target.username+" to "+chosen.label)
 ];
 if(old&&Number(chosen.sort_order)>Number(old.sort_order))ops.push(e.DB.prepare("INSERT INTO rank_promo_events(id,user_id,from_tier,to_tier) VALUES(?,?,?,?)").bind(id(),target.id,old.label,chosen.label));
 await e.DB.batch(ops);
 return J({ok:true,username:target.username,rank:chosen.label,stars:localStars,career_stars:careerAfter});
}
let staffStars=p.match(/^\/api\/staff\/users\/([a-f0-9-]+)\/stars$/);
if(staffStars&&m==="POST"){
 if(!canManagePlayers)return J({error:"Owner, admin or developer permission required."},403);
 const x=await b(),amount=Math.floor(Number(x.stars));
 if(!Number.isSafeInteger(amount)||amount<1||amount>10000)return J({error:"Grant between 1 and 10,000 stars at a time."},400);
 const target=await e.DB.prepare("SELECT id,username,career_stars,mmr,role FROM users WHERE id=?").bind(staffStars[1]).first();
 if(!target)return J({error:"Player not found."},404);
 if(target.role==="owner"&&u.role!=="owner")return J({error:"Only the owner can edit the owner's stars."},403);
 let current=await e.DB.prepare("SELECT pr.tier_id,pr.stars,pr.season_id,t.label,t.code,t.sort_order,t.stars_per_division FROM player_ranks pr JOIN rank_tiers t ON t.id=pr.tier_id WHERE pr.user_id=?").bind(target.id).first();
 const tierRows=await e.DB.prepare("SELECT id,code,label,sort_order,stars_per_division FROM rank_tiers ORDER BY sort_order").all(),allTiers=tierRows.results||[];
 if(!allTiers.length)return J({error:"Rank tiers are not configured."},503);
 if(!current){const first=allTiers[0],active=await e.DB.prepare("SELECT id FROM seasons WHERE status='ACTIVE' LIMIT 1").first();current={tier_id:first.id,stars:0,season_id:active?.id||null,label:first.label,code:first.code,sort_order:first.sort_order,stars_per_division:first.stars_per_division};}
 let index=allTiers.findIndex(t=>Number(t.id)===Number(current.tier_id));
 if(index<0)return J({error:"The player's current rank is invalid. Repair the rank before granting stars."},409);
 let newStars=(Number(current.stars)||0)+amount,promotions=[];
 while(index<allTiers.length-1&&newStars>=Number(allTiers[index].stars_per_division)){
  newStars-=Number(allTiers[index].stars_per_division);
  promotions.push({from:allTiers[index].label,to:allTiers[index+1].label});index++;
 }
 const finalTier=allTiers[index];
 if(index===allTiers.length-1&&newStars>=Number(finalTier.stars_per_division))return J({error:"The requested grant exceeds the maximum Legend star cap."},409);
 const seasonId=current.season_id||null,careerAfter=(Number(target.career_stars)||0)+amount;
 const ops=[
  e.DB.prepare("INSERT INTO player_ranks(user_id,tier_id,division,stars,season_id) VALUES(?,?,1,?,?) ON CONFLICT(user_id) DO UPDATE SET tier_id=excluded.tier_id,division=1,stars=excluded.stars,season_id=COALESCE(player_ranks.season_id,excluded.season_id),updated_at=CURRENT_TIMESTAMP").bind(target.id,finalTier.id,newStars,seasonId),
  e.DB.prepare("UPDATE users SET career_stars=career_stars+?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(amount,target.id),
  e.DB.prepare("INSERT INTO rank_events(id,user_id,season_id,tier_id,stars_delta,stars_after,points_delta,reason,mmr_after) VALUES(?,?,?,?,?,?,0,'STAFF_STAR_GRANT',?)").bind(id(),target.id,seasonId,finalTier.id,amount,newStars,Number(target.mmr)||1000),
  e.DB.prepare("INSERT INTO notifications(id,user_id,type,title,body) VALUES(?,?,'STAFF_STARS','Stars granted by staff',?)").bind(id(),target.id,"Staff granted you "+amount+" stars. Your rank is now "+finalTier.label+"."),
  e.DB.prepare("INSERT INTO audit_log(id,actor_id,action,target_type,target_id,detail) VALUES(?,?,'STAFF_STAR_GRANT','user',?,?)").bind(id(),u.id,target.id,"Granted "+amount+" stars to @"+target.username)
 ];
 for(const promo of promotions)ops.push(e.DB.prepare("INSERT INTO rank_promo_events(id,user_id,from_tier,to_tier) VALUES(?,?,?,?)").bind(id(),target.id,promo.from,promo.to));
 await e.DB.batch(ops);
 return J({ok:true,username:target.username,rank:finalTier.label,stars:newStars,granted:amount,career_stars:careerAfter,promotions});
}

let staffPoints=p.match(/^\/api\/staff\/users\/([a-f0-9-]+)\/points$/);
if(staffPoints&&m==="POST"){
 if(!canManagePlayers)return J({error:"Owner, admin or developer permission required."},403);
 const x=await b(),delta=Math.trunc(Number(x.delta));
 if(!Number.isSafeInteger(delta)||delta===0||Math.abs(delta)>100000)return J({error:"Use a positive or negative adjustment up to 100,000 points."},400);
 const target=await e.DB.prepare("SELECT id,username,points,role FROM users WHERE id=?").bind(staffPoints[1]).first();
 if(!target)return J({error:"Player not found."},404);
 if(target.role==="owner"&&u.role!=="owner")return J({error:"Only the owner can adjust the owner's points."},403);
 await e.DB.prepare("INSERT OR IGNORE INTO wallets(user_id,balance) VALUES(?,?)").bind(target.id,Number(target.points)||0).run();
 const wallet=await e.DB.prepare("SELECT balance FROM wallets WHERE user_id=?").bind(target.id).first();
 if(Number(target.points)+delta<0||Number(wallet?.balance||0)+delta<0)return J({error:"That adjustment would make the player's balance negative."},409);
 await e.DB.batch([
  e.DB.prepare("UPDATE users SET points=points+?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(delta,target.id),
  e.DB.prepare("UPDATE wallets SET balance=balance+?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").bind(delta,target.id),
  e.DB.prepare("INSERT INTO points_ledger(id,user_id,amount,balance_after,reason,reference_type,reference_id,actor_id) SELECT ?,?,?,balance,'STAFF_ADJUSTMENT','staff',?,? FROM wallets WHERE user_id=?").bind(id(),target.id,delta,"manual:"+id(),u.id,target.id),
  e.DB.prepare("INSERT INTO notifications(id,user_id,type,title,body) VALUES(?,?,'STAFF_POINTS','Points balance adjusted',?)").bind(id(),target.id,"Staff adjusted your GASMP points by "+(delta>0?"+":"")+delta+"."),
  e.DB.prepare("INSERT INTO audit_log(id,actor_id,action,target_type,target_id,detail) VALUES(?,?,'STAFF_POINTS_ADJUSTMENT','user',?,?)").bind(id(),u.id,target.id,"Adjusted @"+target.username+" by "+delta+" points")
 ]);
 return J({ok:true,username:target.username,points:Number(target.points)+delta});
}
let staffMmr=p.match(/^\/api\/staff\/users\/([a-f0-9-]+)\/mmr$/);
if(staffMmr&&m==="POST"){
 if(!canManagePlayers)return J({error:"Owner, admin or developer permission required."},403);
 const x=await b(),value=Math.trunc(Number(x.mmr));
 if(!Number.isSafeInteger(value)||value<0||value>5000)return J({error:"MMR must be between 0 and 5,000."},400);
 const target=await e.DB.prepare("SELECT id,username,role,mmr FROM users WHERE id=?").bind(staffMmr[1]).first();
 if(!target)return J({error:"Player not found."},404);
 if(target.role==="owner"&&u.role!=="owner")return J({error:"Only the owner can edit the owner's MMR."},403);
 const rr=await e.DB.prepare("SELECT pr.tier_id,pr.stars,pr.season_id FROM player_ranks pr WHERE pr.user_id=?").bind(target.id).first();
 await e.DB.batch([
  e.DB.prepare("UPDATE users SET mmr=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(value,target.id),
  e.DB.prepare("INSERT INTO rank_events(id,user_id,season_id,tier_id,stars_delta,stars_after,points_delta,reason,mmr_after) VALUES(?,?,?,?,0,?,0,'STAFF_MMR_OVERRIDE',?)").bind(id(),target.id,rr?.season_id||null,rr?.tier_id||null,Number(rr?.stars)||0,value),
  e.DB.prepare("INSERT INTO audit_log(id,actor_id,action,target_type,target_id,detail) VALUES(?,?,'STAFF_MMR_OVERRIDE','user',?,?)").bind(id(),u.id,target.id,"Set @"+target.username+" MMR to "+value)
 ]);
 return J({ok:true,username:target.username,mmr:value});
}
let staffVisibility=p.match(/^\/api\/staff\/users\/([a-f0-9-]+)\/visibility$/);
if(staffVisibility&&m==="POST"){
 if(!canManagePlayers)return J({error:"Owner, admin or developer permission required."},403);
 const x=await b(),visibility=x.visibility==="PRIVATE"?"PRIVATE":"PUBLIC";
 const target=await e.DB.prepare("SELECT id,username,role FROM users WHERE id=?").bind(staffVisibility[1]).first();
 if(!target)return J({error:"Player not found."},404);
 if(target.role==="owner"&&u.role!=="owner")return J({error:"Only the owner can change the owner's visibility."},403);
 await e.DB.prepare("UPDATE profiles SET visibility=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").bind(visibility,target.id).run();
 await e.DB.prepare("INSERT INTO audit_log(id,actor_id,action,target_type,target_id,detail) VALUES(?,?,'STAFF_PROFILE_VISIBILITY','user',?,?)").bind(id(),u.id,target.id,"Set @"+target.username+" profile to "+visibility);
 return J({ok:true,username:target.username,visibility});
}

let staffDelete=p.match(/^\/api\/staff\/users\/([a-f0-9-]+)$/);
if(staffDelete&&m==="DELETE"){
 if(u.role!=="owner")return J({error:"Only the owner can permanently delete player accounts."},403);
 const target=await e.DB.prepare("SELECT id,username,role FROM users WHERE id=?").bind(staffDelete[1]).first();
 if(!target)return J({error:"Player not found."},404);
 if(target.id===u.id)return J({error:"You cannot delete your own owner account."},400);
 if(target.role==="owner")return J({error:"Owner accounts are protected from deletion."},403);
 const x=await b();
 if(String(x.confirm_username||"").trim().toLowerCase()!==String(target.username).toLowerCase())return J({error:"Type the exact username to confirm deletion."},400);
 const ops=[
  e.DB.prepare("INSERT INTO audit_log(id,actor_id,action,target_type,target_id,detail) VALUES(?,?,'DELETE_PLAYER_ACCOUNT','user',?,?)").bind(id(),u.id,target.id,"Permanently deleted @"+target.username),
  e.DB.prepare("UPDATE audit_log SET actor_id=NULL WHERE actor_id=?").bind(target.id),
  e.DB.prepare("UPDATE audit_logs SET actor_id=NULL WHERE actor_id=?").bind(target.id),
  e.DB.prepare("UPDATE account_change_requests SET reviewed_by=NULL WHERE reviewed_by=?").bind(target.id),
  e.DB.prepare("DELETE FROM account_change_requests WHERE user_id=?").bind(target.id),
  e.DB.prepare("UPDATE developer_accounts SET granted_by=NULL WHERE granted_by=?").bind(target.id),
  e.DB.prepare("UPDATE community_lobby_reward_claims SET reviewed_by=NULL WHERE reviewed_by=?").bind(target.id),
  e.DB.prepare("DELETE FROM community_lobby_reward_claims WHERE winner_id=? OR submitted_by=?").bind(target.id,target.id),
  e.DB.prepare("DELETE FROM community_lobbies WHERE host_id=?").bind(target.id),
  e.DB.prepare("DELETE FROM clans WHERE owner_id=?").bind(target.id),
  e.DB.prepare("DELETE FROM comments WHERE user_id=?").bind(target.id),
  e.DB.prepare("DELETE FROM follows WHERE follower_id=? OR followed_id=?").bind(target.id,target.id),
  e.DB.prepare("DELETE FROM blocks WHERE blocker_id=? OR blocked_id=?").bind(target.id,target.id),
  e.DB.prepare("UPDATE match_results SET verified_by=NULL WHERE verified_by=?").bind(target.id),
  e.DB.prepare("UPDATE match_rooms SET status='CANCELLED' WHERE id IN (SELECT room_id FROM match_results WHERE winner_id=? OR submitted_by=?)").bind(target.id,target.id),
  e.DB.prepare("DELETE FROM match_results WHERE winner_id=? OR submitted_by=? OR room_id IN (SELECT id FROM match_rooms WHERE created_by=? OR opponent_id=?)").bind(target.id,target.id,target.id,target.id),
  e.DB.prepare("DELETE FROM match_participants WHERE user_id=?").bind(target.id),
  e.DB.prepare("DELETE FROM match_rooms WHERE created_by=? OR opponent_id=?").bind(target.id,target.id),
  e.DB.prepare("UPDATE matches SET reviewed_by=NULL WHERE reviewed_by=?").bind(target.id),
  e.DB.prepare("DELETE FROM matches WHERE challenger_id=? OR opponent_id=? OR winner_id=?").bind(target.id,target.id,target.id),
  e.DB.prepare("DELETE FROM media_assets WHERE user_id=?").bind(target.id),
  e.DB.prepare("UPDATE orders SET fulfilled_by=NULL WHERE fulfilled_by=?").bind(target.id),
  e.DB.prepare("DELETE FROM orders WHERE user_id=?").bind(target.id),
  e.DB.prepare("UPDATE patch_notes SET author_id=NULL WHERE author_id=?").bind(target.id),
  e.DB.prepare("UPDATE point_transactions SET actor_id=NULL WHERE actor_id=?").bind(target.id),
  e.DB.prepare("DELETE FROM point_transactions WHERE user_id=?").bind(target.id),
  e.DB.prepare("UPDATE points_ledger SET actor_id=NULL WHERE actor_id=?").bind(target.id),
  e.DB.prepare("DELETE FROM points_ledger WHERE user_id=?").bind(target.id),
  e.DB.prepare("DELETE FROM reactions WHERE user_id=?").bind(target.id),
  e.DB.prepare("DELETE FROM reports WHERE reporter_id=? OR target_id=?").bind(target.id,target.id),
  e.DB.prepare("UPDATE reports SET reviewed_by=NULL WHERE reviewed_by=?").bind(target.id),
  e.DB.prepare("DELETE FROM season_history WHERE user_id=?").bind(target.id),
  e.DB.prepare("UPDATE shop_orders SET handled_by=NULL WHERE handled_by=?").bind(target.id),
  e.DB.prepare("DELETE FROM shop_orders WHERE user_id=?").bind(target.id),
  e.DB.prepare("UPDATE rank_orders SET gift_username=NULL WHERE gift_username=? COLLATE NOCASE").bind(target.username),
  e.DB.prepare("DELETE FROM rank_orders WHERE buyer_id=?").bind(target.id),
  e.DB.prepare("DELETE FROM rank_promo_events WHERE user_id=?").bind(target.id),
  e.DB.prepare("DELETE FROM stream_tokens WHERE user_id=?").bind(target.id),
  e.DB.prepare("DELETE FROM users WHERE id=?").bind(target.id)
 ];
 try{await e.DB.batch(ops);}catch(err){console.error("Player account deletion failed",err);return J({error:"Account deletion failed safely. Check remaining database references and retry."},409);}
 return J({ok:true,deleted_username:target.username});
}

let lobbyRewardReview=p.match(/^\/api\/staff\/lobby-rewards\/([a-f0-9-]+)\/(approve|reject)$/);
if(lobbyRewardReview&&m==="POST"){
 if(!isStaff)return J({error:"Staff only."},403);
 const x=await b(),note=V(x.note,300);
 const claim=await e.DB.prepare("SELECT c.*,u.username winner,l.code,l.title FROM community_lobby_reward_claims c JOIN users u ON u.id=c.winner_id JOIN community_lobbies l ON l.id=c.lobby_id WHERE c.id=? AND c.status='PENDING'").bind(lobbyRewardReview[1]).first();
 if(!claim)return J({error:"Pending lobby reward claim not found."},404);
 if(lobbyRewardReview[2]==="reject"){
  await e.DB.batch([
   e.DB.prepare("UPDATE community_lobby_reward_claims SET status='REJECTED',reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP,staff_note=? WHERE id=? AND status='PENDING'").bind(u.id,note,claim.id),
   e.DB.prepare("UPDATE community_lobbies SET revision=revision+1 WHERE id=?").bind(claim.lobby_id),
   e.DB.prepare("UPDATE staff_notifications SET status='CLOSED' WHERE reference_id=?").bind(claim.id),
   e.DB.prepare("INSERT INTO notifications(id,user_id,type,title,body) VALUES(?,?,'LOBBY_REWARD_REJECTED','Lobby reward not approved',?)").bind(id(),claim.winner_id,"The "+claim.reward_points+" point bounty for lobby "+claim.code+" was not approved.")
  ]);
  await queueCommunityLobby(e,claim.lobby_id,false);
  return J({ok:true,status:"REJECTED"});
 }
 try{
  await e.DB.batch([
   e.DB.prepare("UPDATE community_lobby_reward_claims SET status='APPROVED',reviewed_by=?,reviewed_at=CURRENT_TIMESTAMP,staff_note=? WHERE id=? AND status='PENDING'").bind(u.id,note,claim.id),
   e.DB.prepare("UPDATE users SET points=points+?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(claim.reward_points,claim.winner_id),
   e.DB.prepare("INSERT OR IGNORE INTO wallets(user_id,balance) VALUES(?,0)").bind(claim.winner_id),
   e.DB.prepare("UPDATE wallets SET balance=balance+?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").bind(claim.reward_points,claim.winner_id),
   e.DB.prepare("INSERT INTO points_ledger(id,user_id,amount,balance_after,reason,reference_type,reference_id,actor_id) SELECT ?,?,?,balance,'COMMUNITY_LOBBY_REWARD','community_lobby',?,? FROM wallets WHERE user_id=?").bind(id(),claim.winner_id,claim.reward_points,claim.lobby_id,u.id,claim.winner_id),
   e.DB.prepare("UPDATE community_lobbies SET revision=revision+1 WHERE id=?").bind(claim.lobby_id),
   e.DB.prepare("UPDATE staff_notifications SET status='CLOSED' WHERE reference_id=?").bind(claim.id),
   e.DB.prepare("INSERT INTO notifications(id,user_id,type,title,body) VALUES(?,?,'LOBBY_REWARD_APPROVED','GASMP lobby bounty awarded',?)").bind(id(),claim.winner_id,"You received "+claim.reward_points+" GASMP points for winning lobby "+claim.code+".")
  ]);
 }catch(err){console.error("Community lobby reward approval failed",err);return J({error:"Reward could not be paid safely. No points were added; check the staff queue and try again."},409);}
 await queueCommunityLobby(e,claim.lobby_id,false);
 return J({ok:true,status:"APPROVED",reward_points:Number(claim.reward_points)});
}
if(p==="/api/staff/queue"&&m==="GET"){if(!isStaff)return J({error:"Staff only."},403);let q=await e.DB.prepare("SELECT mr.*,m.code FROM match_results mr JOIN match_rooms m ON m.id=mr.room_id WHERE mr.verified_at IS NULL ORDER BY mr.created_at").all(),lobbyRewards=await e.DB.prepare("SELECT c.id,c.reward_points,c.created_at,c.staff_note,l.code,l.title,w.username winner,h.username host FROM community_lobby_reward_claims c JOIN community_lobbies l ON l.id=c.lobby_id JOIN users w ON w.id=c.winner_id JOIN users h ON h.id=c.submitted_by WHERE c.status='PENDING' ORDER BY c.created_at").all(),reports=await e.DB.prepare("SELECT * FROM reports WHERE status='OPEN' ORDER BY created_at").all(),requests=await e.DB.prepare("SELECT a.*,u.username FROM account_change_requests a JOIN users u ON u.id=a.user_id WHERE a.status='PENDING' ORDER BY a.created_at").all(),shop=await e.DB.prepare("SELECT o.*,u.username,i.name item_name FROM shop_orders o JOIN users u ON u.id=o.user_id JOIN shop_items i ON i.id=o.item_id WHERE o.status IN ('pending','approved') ORDER BY o.created_at").all(),creators=await e.DB.prepare("SELECT c.*,u.username FROM creator_profiles c JOIN users u ON u.id=c.user_id WHERE c.verified=0").all(),rankOrders=await e.DB.prepare("SELECT o.*,u.username buyer,p.name product FROM rank_orders o JOIN users u ON u.id=o.buyer_id JOIN rank_products p ON p.id=o.product_id WHERE o.status IN ('pending','paid') ORDER BY o.created_at").all();return J({matches:q.results,lobby_rewards:lobbyRewards.results,reports:reports.results,account_requests:requests.results,shop_orders:shop.results,creators:creators.results,rank_orders:rankOrders.results});}
if(p==="/api/matches/result"&&m==="POST"){let x=await b(),room=await e.DB.prepare("SELECT * FROM match_rooms WHERE id=?").bind(V(x.room_id,64)).first(),w=await e.DB.prepare("SELECT id FROM users WHERE username=? COLLATE NOCASE").bind(V(x.winner_username,24)).first();if(!room||!room.opponent_id||!w||![room.created_by,room.opponent_id].includes(w.id))return J({error:"Invalid room or winner."},400);let part=await e.DB.prepare("SELECT user_id FROM match_participants WHERE room_id=? AND user_id=?").bind(room.id,u.id).first();if(!part)return J({error:"Only match participants can submit a result."},403);if(room.status==="UNDER_REVIEW"||room.status==="APPROVED"||room.status==="REJECTED")return J({error:"This room has already been submitted or closed."},409);let rid=id();await e.DB.prepare("INSERT INTO match_results(id,room_id,winner_id,duration_seconds,winner_kills,winner_deaths,loser_kills,loser_deaths,notes,submitted_by,winner_class,loser_class,weapon,winner_accuracy,loser_accuracy,winner_objective,loser_objective) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").bind(rid,room.id,w.id,Math.max(0,Math.min(7200,+x.duration_seconds||0)),Math.max(0,+x.winner_kills||0),Math.max(0,+x.winner_deaths||0),Math.max(0,+x.loser_kills||0),Math.max(0,+x.loser_deaths||0),V(x.notes,500),u.id,V(x.winner_class,40),V(x.loser_class,40),V(x.weapon,40),Math.max(0,Math.min(100,Number(x.winner_accuracy)||0)),Math.max(0,Math.min(100,Number(x.loser_accuracy)||0)),Math.max(0,Math.min(100,Number(x.winner_objective)||0)),Math.max(0,Math.min(100,Number(x.loser_objective)||0))).run();await e.DB.prepare("UPDATE match_rooms SET status='UNDER_REVIEW' WHERE id=?").bind(room.id).run();await e.DB.prepare("INSERT INTO staff_notifications(id,type,reference_id,title,body) VALUES(?,'MATCH_RESULT',?,'Match result review',?)").bind(id(),rid,"Result for room "+room.code).run();return J({ok:true},201);}
let rv=p.match(/^\/api\/staff\/results\/([a-f0-9-]+)\/(approve|reject)$/);if(rv&&m==="POST"){if(!isStaff)return J({error:"Staff only."},403);let z=await e.DB.prepare("SELECT mr.*,m.id rid,m.created_by,m.opponent_id FROM match_results mr JOIN match_rooms m ON m.id=mr.room_id WHERE mr.id=? AND mr.verified_at IS NULL").bind(rv[1]).first();if(!z)return J({error:"Pending result not found."},404);if(rv[2]==="reject"){await e.DB.prepare("UPDATE match_rooms SET status='REJECTED' WHERE id=?").bind(z.rid).run();await e.DB.prepare("UPDATE staff_notifications SET status='CLOSED' WHERE reference_id=?").bind(z.id).run();return J({ok:true});}let loserId=z.winner_id===z.created_by?z.opponent_id:z.created_by,ratings=await e.DB.prepare("SELECT id,mmr FROM users WHERE id IN (?,?)").bind(z.winner_id,loserId).all(),winnerMmr=ratings.results.find(x=>x.id===z.winner_id)?.mmr??1000,loserMmr=ratings.results.find(x=>x.id===loserId)?.mmr??1000,expected=1/(1+Math.pow(10,(loserMmr-winnerMmr)/400)),eloDelta=Math.max(8,Math.round(32*(1-expected))),winnerMmrAfter=winnerMmr+eloDelta,loserMmrAfter=Math.max(0,loserMmr-eloDelta),loserRank=await e.DB.prepare("SELECT tier_id,stars FROM player_ranks WHERE user_id=?").bind(loserId).first();let st=await e.DB.prepare("SELECT value FROM app_settings WHERE key='match_win_points'").first(),pts=Math.max(0,Number(st&&st.value)||10),stars=Math.max(1,Math.min(3,1+(z.duration_seconds>=180?1:0)+(z.winner_kills>z.winner_deaths?1:0))),tiers=await e.DB.prepare("SELECT id,label,divisions,stars_per_division FROM rank_tiers ORDER BY sort_order").all(),rr=await e.DB.prepare("SELECT pr.*,t.divisions,t.stars_per_division,t.label FROM player_ranks pr JOIN rank_tiers t ON t.id=pr.tier_id WHERE pr.user_id=?").bind(z.winner_id).first();if(rr){let i=tiers.results.findIndex(t=>t.id===rr.tier_id),s=rr.stars+stars,t=tiers.results[i],promoted=false;while(t&&s>=t.stars_per_division){s-=t.stars_per_division;if(i<tiers.results.length-1){t=tiers.results[++i];promoted=true;}else{s=t.stars_per_division-1;break;}}await e.DB.prepare("UPDATE player_ranks SET tier_id=?,division=1,stars=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").bind(t.id,s,z.winner_id).run();await e.DB.prepare("UPDATE users SET career_stars=career_stars+?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(stars,z.winner_id).run();await e.DB.prepare("INSERT INTO rank_events(id,user_id,season_id,tier_id,stars_delta,stars_after,points_delta,reason,mmr_after) VALUES(?,?,?,?,?,?,?,'VERIFIED_MATCH_WIN',?)").bind(id(),z.winner_id,rr.season_id,t.id,stars,s,pts,winnerMmrAfter).run();if(promoted)await e.DB.prepare("INSERT INTO rank_promo_events(id,user_id,from_tier,to_tier) VALUES(?,?,?,?)").bind(id(),z.winner_id,rr.label||"Previous",t.label).run();}await e.DB.prepare("INSERT INTO rank_events(id,user_id,season_id,tier_id,stars_delta,stars_after,points_delta,reason,mmr_after) VALUES(?,?,?,?,0,?,0,'VERIFIED_MATCH_LOSS',?)").bind(id(),loserId,rr?.season_id||null,loserRank?.tier_id||null,loserRank?.stars||0,loserMmrAfter).run();await e.DB.batch([e.DB.prepare("UPDATE users SET wins=wins+1,points=points+?,mmr=mmr+? WHERE id=?").bind(pts,eloDelta,z.winner_id),e.DB.prepare("UPDATE users SET losses=losses+1,mmr=MAX(0,mmr-?) WHERE id=?").bind(eloDelta,loserId),e.DB.prepare("UPDATE match_results SET verified_by=?,verified_at=CURRENT_TIMESTAMP,stars_awarded=?,points_awarded=? WHERE id=?").bind(u.id,stars,pts,z.id),e.DB.prepare("UPDATE match_rooms SET status='APPROVED' WHERE id=?").bind(z.rid),e.DB.prepare("UPDATE wallets SET balance=balance+?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").bind(pts,z.winner_id),e.DB.prepare("INSERT INTO points_ledger(id,user_id,amount,balance_after,reason,reference_id) SELECT ?,?,?,balance,'MATCH_WIN',? FROM wallets WHERE user_id=?").bind(id(),z.winner_id,pts,z.id,z.winner_id),e.DB.prepare("UPDATE staff_notifications SET status='CLOSED' WHERE reference_id=?").bind(z.id)]);return J({ok:true,stars,points:pts});}
let so=p.match(/^\/api\/staff\/shop\/orders\/([a-f0-9-]+)\/(approve|reject|fulfill)$/);if(so&&m==="POST"){if(!isStaff)return J({error:"Staff only."},403);let order=await e.DB.prepare("SELECT * FROM shop_orders WHERE id=?").bind(so[1]).first();if(!order)return J({error:"Shop order not found."},404);let action=so[2],x=await b(),note=V(x.note,300);if(action==="approve"){if(order.status!=="pending")return J({error:"Only pending orders can be approved."},409);await e.DB.prepare("UPDATE shop_orders SET status='approved',staff_note=?,handled_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(note,u.id,order.id).run();}else if(action==="fulfill"){if(order.status!=="approved")return J({error:"Approve the order before marking it fulfilled."},409);await e.DB.prepare("UPDATE shop_orders SET status='fulfilled',staff_note=?,handled_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(note,u.id,order.id).run();}else{if(!["pending","approved"].includes(order.status))return J({error:"This order can no longer be rejected."},409);await e.DB.batch([e.DB.prepare("UPDATE shop_orders SET status='rejected',staff_note=?,handled_by=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(note,u.id,order.id),e.DB.prepare("UPDATE users SET points=points+? WHERE id=?").bind(order.total_points,order.user_id),e.DB.prepare("UPDATE wallets SET balance=balance+?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").bind(order.total_points,order.user_id),e.DB.prepare("UPDATE shop_items SET stock=CASE WHEN stock IS NULL THEN NULL ELSE stock+? END WHERE id=?").bind(order.quantity,order.item_id),e.DB.prepare("INSERT INTO points_ledger(id,user_id,amount,balance_after,reason,reference_type,reference_id,actor_id) SELECT ?,?,?,balance,'SHOP_REFUND','SHOP_ORDER',?,? FROM wallets WHERE user_id=?").bind(id(),order.user_id,order.total_points,order.id,u.id,order.user_id)]);}await e.DB.prepare("INSERT INTO notifications(id,user_id,type,title,body) VALUES(?,?,'SHOP_ORDER_UPDATE','Shop order updated',?)").bind(id(),order.user_id,"Your shop order was "+(action==="fulfill"?"fulfilled":action==="reject"?"rejected and refunded":"approved")+". "+note).run();await e.DB.prepare("UPDATE staff_notifications SET status='CLOSED' WHERE reference_id=?").bind(order.id).run();return J({ok:true});}
if(p==="/api/staff/shop/items"&&m==="POST"){if(!isStaff)return J({error:"Staff only."},403);let x=await b(),name=V(x.name,80),price=Math.max(0,Math.floor(Number(x.price_points)||0)),stock=x.stock===""||x.stock===null||x.stock===undefined?null:Math.max(0,Math.floor(Number(x.stock)||0));if(!name)return J({error:"Item name is required."},400);let itemId=id();await e.DB.prepare("INSERT INTO shop_items(id,name,description,category,price_points,stock,active) VALUES(?,?,?,?,?,?,1)").bind(itemId,name,V(x.description,500),V(x.category||"In-game",40),price,stock).run();return J({ok:true,id:itemId},201);}

if(p==="/api/staff/store/products"&&m==="POST"){if(!["owner","admin"].includes(u.role))return J({error:"Owner or admin permission required."},403);let x=await b(),name=V(x.name,80),code=V(x.code,24).toUpperCase(),price=Math.max(0,Math.floor(Number(x.price_cents)||0));if(!name||!code)return J({error:"Product name and code are required."},400);let pid=id();try{await e.DB.prepare("INSERT INTO rank_products(id,code,name,price_cents,currency,perks_json,limited_until,preview_url) VALUES(?,?,?,?,?,?,?,?)").bind(pid,code,name,price,V(x.currency||"USD",3),JSON.stringify(Array.isArray(x.perks)?x.perks.slice(0,20):[]),V(x.limited_until,40)||null,(/^https:\/\//.test(String(x.preview_url||""))?V(x.preview_url,300):null)).run();return J({ok:true,id:pid},201)}catch{return J({error:"Product code already exists."},409);}}
let creatorVerify=p.match(/^\/api\/staff\/creators\/([a-f0-9-]+)\/verify$/);if(creatorVerify&&m==="POST"){if(!["owner","admin","moderator"].includes(u.role))return J({error:"Moderator or higher required."},403);await e.DB.prepare("UPDATE creator_profiles SET verified=1 WHERE user_id=?").bind(creatorVerify[1]).run();return J({ok:true});}
let rankOrder=p.match(/^\/api\/staff\/store\/orders\/([a-f0-9-]+)\/(approve|fulfill|reject)$/);if(rankOrder&&m==="POST"){if(!isStaff)return J({error:"Staff only."},403);let x=await b(),status=rankOrder[2]==="approve"?"paid":rankOrder[2]==="fulfill"?"fulfilled":"rejected";await e.DB.prepare("UPDATE rank_orders SET status=? WHERE id=? AND status IN ('pending','paid')").bind(status,rankOrder[1]).run();await e.DB.prepare("INSERT INTO audit_logs(id,actor_id,action,target_type,target_id,metadata_json) VALUES(?,?,'RANK_ORDER_"+rankOrder[2].toUpperCase()+"','rank_order',?,?)").bind(id(),u.id,rankOrder[1],JSON.stringify({note:V(x.note,300)})).run();return J({ok:true,status});}
let sr=p.match(/^\/api\/staff\/shop\/items\/([a-f0-9-]+)$/);if(sr&&m==="PATCH"){if(!isStaff)return J({error:"Staff only."},403);let x=await b(),price=Math.max(0,Math.floor(Number(x.price_points)||0)),stock=x.stock===""||x.stock===null?null:Math.max(0,Math.floor(Number(x.stock)||0));await e.DB.prepare("UPDATE shop_items SET name=?,description=?,category=?,price_points=?,stock=?,active=? WHERE id=?").bind(V(x.name,80),V(x.description,500),V(x.category,40),price,stock,x.active===false?0:1,sr[1]).run();return J({ok:true});}
let ar=p.match(/^\/api\/staff\/account-requests\/([a-f0-9-]+)\/(approve|reject)$/);if(ar&&m==="POST"){if(!isStaff)return J({error:"Staff only."},403);let a=await e.DB.prepare("SELECT * FROM account_change_requests WHERE id=? AND status='PENDING'").bind(ar[1]).first();if(!a)return J({error:"Pending request not found."},404);if(ar[2]==="approve"&&a.field==="discord_tag")await e.DB.prepare("UPDATE profiles SET discord_tag=? WHERE user_id=?").bind(a.new_value,a.user_id).run();await e.DB.prepare("UPDATE account_change_requests SET status=?,reviewed_by=? WHERE id=?").bind(ar[2]==="approve"?"APPROVED":"REJECTED",u.id,a.id).run();await e.DB.prepare("INSERT INTO notifications(id,user_id,type,title,body) VALUES(?,?,'ACCOUNT_CHANGE','Account change reviewed',?)").bind(id(),a.user_id,"Your "+a.field+" change request was "+ar[2]+"d.").run();return J({ok:true});}
let rp=p.match(/^\/api\/staff\/reports\/([a-f0-9-]+)\/resolve$/);if(rp&&m==="POST"){if(!isStaff)return J({error:"Staff only."},403);await e.DB.prepare("UPDATE reports SET status='RESOLVED',reviewed_by=? WHERE id=? AND status='OPEN'").bind(u.id,rp[1]).run();return J({ok:true});}
if(p==="/api/staff/seasons/rollover"&&m==="POST"){if(!["owner","admin"].includes(u.role))return J({error:"Owner or admin permission required."},403);let active=await e.DB.prepare("SELECT * FROM seasons WHERE status='ACTIVE' LIMIT 1").first();if(!active)return J({error:"No active season to close."},409);let ended=await e.DB.prepare("UPDATE seasons SET ends_at=? WHERE id=? AND status='ACTIVE'").bind(new Date().toISOString(),active.id).run();let next=await rotateSeason(e);return J({ok:true,season:next});}
let role=p.match(/^\/api\/staff\/users\/([a-f0-9-]+)\/role$/);if(role&&m==="PATCH"){if(u.role!=="owner")return J({error:"Owner permission required."},403);let x=await b(),r=String(x.role||"");if(!["player","helper","moderator","admin","owner","developer"].includes(r))return J({error:"Invalid role."},400);if(r==="developer"){await e.DB.batch([e.DB.prepare("UPDATE users SET role='admin',updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(role[1]),e.DB.prepare("INSERT OR IGNORE INTO developer_accounts(user_id,granted_by) VALUES(?,?)").bind(role[1],u.id)]);}else{await e.DB.batch([e.DB.prepare("DELETE FROM developer_accounts WHERE user_id=?").bind(role[1]),e.DB.prepare("UPDATE users SET role=?,updated_at=CURRENT_TIMESTAMP WHERE id=?").bind(r,role[1])]);}return J({ok:true});}
return J({error:"Not found."},404);}
const html=String.raw`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>GASMP Arena</title><style>
.lb-podium{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin:14px 0 18px}.lb-top{position:relative;overflow:hidden;padding:18px;border:1px solid #a78bfa38;border-radius:18px;background:linear-gradient(145deg,#a78bfa1c,#17213a 75%);min-width:0}.lb-top.first{border-color:#f3c96988;background:linear-gradient(145deg,#eabf5530,#17213a 78%)}.lb-top .place{font:700 12px 'Space Grotesk';letter-spacing:1px;color:var(--muted)}.lb-top .lb-avatar{width:46px;height:46px;border-radius:15px;object-fit:cover;border:1px solid #ffffff30;background:#242d45;display:grid;place-items:center;font-weight:800}.lb-top .lb-avatar img{width:100%;height:100%;object-fit:cover;border-radius:inherit}.lb-top .lb-name{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:800;margin-top:10px}.lb-top .lb-rank{color:var(--a);font-size:12px;font-weight:800;margin-top:5px}.lb-top .lb-mmr{font:700 24px 'Space Grotesk';margin-top:10px}.lb-list{display:grid;gap:8px}.lb-row{display:grid;grid-template-columns:42px minmax(0,1fr) auto auto;align-items:center;gap:12px;padding:12px 14px;border:1px solid var(--line);border-radius:14px;background:linear-gradient(100deg,#ffffff08,#ffffff02);min-width:0}.lb-row:hover{border-color:#a78bfa88;background:#a78bfa0d}.lb-position{font:700 15px 'Space Grotesk';color:var(--muted);text-align:center}.lb-person{display:flex;align-items:center;gap:10px;min-width:0}.lb-person .lb-avatar{width:38px;height:38px;flex:0 0 38px;border-radius:12px;object-fit:cover;background:#242d45;display:grid;place-items:center;font-weight:800}.lb-person .lb-avatar img{width:100%;height:100%;object-fit:cover;border-radius:inherit}.lb-person a{font-weight:800;color:var(--text);text-decoration:none}.lb-person a:hover{color:var(--a)}.lb-sub{font-size:11px;color:var(--muted);margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.lb-rank-pill{padding:6px 9px;border-radius:999px;background:#a78bfa18;color:#c9b8ff;font-size:11px;font-weight:800;white-space:nowrap}.lb-score{text-align:right;white-space:nowrap}.lb-score strong{display:block;font:700 14px 'Space Grotesk'}.lb-score small{color:var(--muted);font-size:10px}.lb-header{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}.lb-empty{padding:26px;text-align:center;border:1px dashed var(--line);border-radius:14px;color:var(--muted)}
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&display=swap');
:root{--a:#a17bff;--bg:#070912;--line:#29344d;--muted:#98a5c1;--text:#f5f6ff}body.theme-light{--bg:#eef1fa;--line:#d4d9e8;--muted:#59647d;--text:#151a2b;background:linear-gradient(145deg,#f5f7ff,#e8edfa 55%,#f8f9ff);color:var(--text)}body.theme-light:before{opacity:.04}body.theme-light .top,body.theme-light .card,body.theme-light .auth-box{background:rgba(255,255,255,.9);border-color:#cbd3e5;box-shadow:0 12px 35px #1a2a4a12}body.theme-light .item{background:#f5f7fc;border-color:#d8deeb}body.theme-light input,body.theme-light textarea,body.theme-light select{background:#fff;color:#171c2e;border-color:#cbd3e5}body.theme-light button{color:#222943;background:linear-gradient(145deg,#fff,#e9edf8);border-color:#cbd3e5}body[data-accent="rainbow"] button.primary{background:linear-gradient(110deg,#f06,#f90,#fc3,#2c6,#29f,#a4f)!important}body[data-accent="blue"]{--a:#4b91ff}body[data-accent="cyan"]{--a:#22c8d8}body[data-accent="red"]{--a:#ff647c}body[data-accent="green"]{--a:#48cf91}body[data-accent="orange"]{--a:#ff9b4a}body.theme-contrast{--text:#fff;--muted:#e2e8f0;--line:#fff}body.theme-contrast .card,body.theme-contrast .top{border-color:#fff9}body.theme-contrast input,body.theme-contrast textarea,body.theme-contrast select{border-color:#fff;color:#fff}body.theme-contrast .muted{color:#e2e8f0}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;min-height:100vh;color:var(--text);font:15px 'DM Sans',system-ui;background:radial-gradient(ellipse at 10% -10%,#7955d94a,transparent 36%),radial-gradient(ellipse at 95% 20%,#19a7c02c,transparent 32%),linear-gradient(145deg,#070912,#0b1020 52%,#070912);background-attachment:fixed}body:before{content:"";position:fixed;inset:0;pointer-events:none;opacity:.13;background-image:linear-gradient(#a9b8e60b 1px,transparent 1px),linear-gradient(90deg,#a9b8e60b 1px,transparent 1px);background-size:44px 44px;mask-image:linear-gradient(#000,transparent 85%)}
main{max-width:1280px;margin:auto;padding:22px 28px;position:relative;z-index:1}.top{position:sticky;top:10px;z-index:20;display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;padding:12px 14px;margin-bottom:24px;border:1px solid #a7b6e622;border-radius:20px;background:#0b1020d9;backdrop-filter:blur(22px);box-shadow:0 14px 55px #0006}.brand{font:700 19px 'Space Grotesk';letter-spacing:1.5px;display:flex;align-items:center}.logo{display:inline-grid;place-items:center;width:42px;height:42px;border-radius:14px;background:linear-gradient(135deg,var(--a),#5143a6 60%,#23b6c9);margin-right:10px;box-shadow:0 0 30px #9168ff55}.nav{display:flex;align-items:center;gap:5px;flex-wrap:wrap}.nav button{background:transparent;border-color:transparent;color:#aab4cd;padding:10px 13px}.nav button.active{background:linear-gradient(135deg,#936cf13b,#35c5dc20)!important;border-color:#a78bfa44;color:white}
.hero{position:relative;overflow:hidden;padding:clamp(28px,5vw,58px);border:1px solid #a692ff38;border-radius:30px;background:linear-gradient(115deg,#25205bf5,#111b31ed 58%,#0b3442d9);box-shadow:0 25px 90px #0007;margin-bottom:20px}.hero:before{content:"";position:absolute;width:460px;height:460px;right:-140px;top:-250px;border-radius:50%;background:radial-gradient(circle,#b18aff66,transparent 68%)}.hero h1{font:700 clamp(36px,6vw,68px)/1.02 'Space Grotesk';letter-spacing:-2.2px;max-width:800px;margin:18px 0 14px;position:relative}.hero p{max-width:700px;line-height:1.8;position:relative}.muted{color:var(--muted)}.grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:17px;margin-top:18px}.grid>.card{grid-column:span 6}.grid>.card:first-child{grid-column:span 7}.grid>.card:nth-child(2){grid-column:span 5}.card{min-width:0;background:linear-gradient(145deg,#171f32f2,#0d1424f5);border:1px solid #a2b0d522;border-radius:23px;padding:23px;margin-bottom:17px;box-shadow:0 14px 48px #0004;backdrop-filter:blur(16px);transition:border-color .2s,transform .2s}.card:hover{border-color:#a78bfa55;transform:translateY(-2px)}.card h2{font:600 21px 'Space Grotesk';margin:0 0 16px}.item{padding:14px 16px;border:1px solid #9aa9d322;border-radius:15px;margin:9px 0;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;background:#070b1577}.pill{display:inline-flex;color:#e0d4ff;background:linear-gradient(135deg,#9b72ff2e,#38c7e51c);border:1px solid #a98aff35;border-radius:40px;padding:6px 11px;font-size:11px;font-weight:800;letter-spacing:.08em;text-transform:uppercase}
button{font:700 13px 'DM Sans';cursor:pointer;border:1px solid #9eaed83a;border-radius:13px;padding:12px 17px;color:#e9ecfa;background:linear-gradient(145deg,#202b45,#151e32);box-shadow:0 6px 18px #0003;transition:transform .18s,filter .18s,border-color .18s,box-shadow .18s}button:hover{transform:translateY(-2px);filter:brightness(1.13);border-color:#a98aff77;box-shadow:0 10px 27px #0005}button:active{transform:scale(.98)}button:disabled{opacity:.55;cursor:wait;transform:none}button.primary{background:linear-gradient(115deg,var(--a),#7658e4 52%,#278fae)!important;border:1px solid #c0a6ff66;color:white!important;box-shadow:0 9px 28px #8056e955,inset 0 1px #ffffff35}
input,textarea,select{width:100%;margin:7px 0 14px;font:14px 'DM Sans';color:#f5f6ff;background:#060b16dd;border:1px solid #97a9d63a;border-radius:13px;padding:14px 15px;outline:none;transition:border .2s,box-shadow .2s}input:focus,textarea:focus,select:focus{border-color:#a486ff;box-shadow:0 0 0 4px #9871ff20}label{display:block;color:#cbd3e7;font-size:13px;font-weight:700}.form{max-width:550px}.hidden{display:none!important}.bar{height:10px;background:#252e46;border-radius:30px;overflow:hidden;margin:14px 0}.bar i{display:block;height:100%;border-radius:30px;background:linear-gradient(90deg,#8c6cff,#42d8f5)}.small{font-size:12px}.post{white-space:pre-wrap;line-height:1.7}.toast{position:fixed;bottom:22px;left:50%;transform:translateX(-50%);background:#1d263cf5;border:1px solid #a78bfa66;box-shadow:0 14px 50px #0009;padding:14px 20px;border-radius:15px;z-index:60}
.auth-layout{display:grid;grid-template-columns:1.05fr .95fr;gap:20px;align-items:stretch;max-width:1100px;margin:5vh auto}.auth-pitch{position:relative;overflow:hidden;padding:clamp(30px,5vw,58px);border:1px solid #a692ff44;border-radius:30px;background:linear-gradient(145deg,#28205ef2,#111a30f2 65%,#0c3443e8);box-shadow:0 28px 90px #0007}.auth-pitch h1{font:700 clamp(42px,5.4vw,70px)/.99 'Space Grotesk';letter-spacing:-2.5px;margin:22px 0}.auth-pitch p{line-height:1.75}.auth-box{padding:clamp(22px,4vw,38px);border:1px solid #a2b0d52b;border-radius:28px;background:linear-gradient(145deg,#151e31f5,#0e1525f5);box-shadow:0 28px 90px #0007}.auth-box h2{font:700 29px 'Space Grotesk';margin:0 0 8px}.auth-tabs{display:flex;gap:8px;margin:22px 0}.auth-tabs button{flex:1}.auth-foot{font-size:12px;color:#8996b2;line-height:1.6;margin-top:18px}.steps{display:grid;gap:15px;margin-top:30px}.step{display:flex;gap:13px;align-items:flex-start}.step b{display:grid;place-items:center;width:32px;height:32px;flex:0 0 32px;border-radius:11px;background:#9b72ff30;color:#e0d4ff;border:1px solid #b69bff40}.setup-wrap{max-width:760px;margin:4vh auto}.setup-progress{height:6px;background:#27314a;border-radius:9px;overflow:hidden;margin:22px 0}.setup-progress i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#9d75ff,#45d4e9)}.avatar{width:44px;height:44px;flex:0 0 44px;display:inline-grid;place-items:center;overflow:hidden;border-radius:50%;border:2px solid #a78bfa88;background:linear-gradient(135deg,#9168ff,#1b9db9);color:white;font:700 17px 'Space Grotesk'}.avatar img{width:100%;height:100%;object-fit:cover}
@media(max-width:850px){main{padding:14px}.top{top:6px;padding:10px}.nav{order:3;width:100%;justify-content:flex-start;overflow-x:auto;flex-wrap:nowrap}.nav button{white-space:nowrap}.grid>.card,.grid>.card:first-child,.grid>.card:nth-child(2){grid-column:span 12}.auth-layout{grid-template-columns:1fr;margin:14px auto}.auth-pitch{padding:28px}.auth-pitch h1{font-size:46px}}
@media(max-width:520px){.hero{padding:25px 21px;border-radius:22px}.hero h1{letter-spacing:-1.2px}.card{padding:18px;border-radius:18px}.nav button{padding:9px 11px;font-size:12px}.auth-pitch h1{font-size:40px}.auth-layout{gap:12px}}
@media(max-width:680px){.lb-podium{grid-template-columns:1fr}.lb-top{display:grid;grid-template-columns:42px minmax(0,1fr) auto;align-items:center;gap:10px;padding:12px}.lb-top .lb-avatar{grid-row:1;grid-column:1}.lb-top .place{grid-row:1;grid-column:2}.lb-top .lb-name{grid-row:2;grid-column:1/3;margin:0}.lb-top .lb-rank{grid-row:3;grid-column:1/3}.lb-top .lb-mmr{grid-row:1/4;grid-column:3;font-size:18px}.lb-row{grid-template-columns:28px minmax(0,1fr) auto;gap:8px;padding:10px}.lb-row .lb-stats{display:none}.lb-rank-pill{font-size:10px;padding:5px 7px}}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{scroll-behavior:auto!important;transition:none!important}}

/* GASMP ARENA 2.0 — visual system */
:root{--line:#26354a;--muted:#94a3b8;--text:#edf3ff;--a:#9b8cff;--a2:#51d7e5;--shadow:0 22px 60px rgba(0,0,0,.28)}
body{background:radial-gradient(ellipse at 12% 0%,rgba(112,83,221,.22),transparent 34%),radial-gradient(ellipse at 90% 16%,rgba(22,173,189,.12),transparent 30%),linear-gradient(150deg,#080b13,#0a1020 52%,#080b13);color:var(--text);font-family:'DM Sans',system-ui,sans-serif}
body:before{opacity:.06;background-size:52px 52px}main{max-width:1500px;padding:22px clamp(14px,2.4vw,36px) 60px}
.top{display:grid;grid-template-columns:minmax(170px,1fr) auto;grid-template-areas:"brand account" "nav nav";gap:12px 18px;align-items:center;top:8px;padding:13px 18px;margin-bottom:24px;border:1px solid rgba(146,166,202,.14);border-radius:22px;background:rgba(10,16,29,.88);box-shadow:0 18px 55px rgba(0,0,0,.35);backdrop-filter:blur(24px)}
.brand{grid-area:brand;font-size:17px;letter-spacing:1.8px}.logo{width:38px;height:38px;border-radius:13px;background:linear-gradient(135deg,#9b8cff,#5b6de7 55%,#2eb9cb);box-shadow:0 7px 24px rgba(115,104,236,.35)}
#account{grid-area:account;display:flex;align-items:center;justify-content:flex-end;gap:10px;font-size:12px;color:#cbd5e1}
.nav{grid-area:nav;display:flex;align-items:center;gap:5px;overflow-x:auto;overflow-y:hidden;flex-wrap:nowrap;padding-top:10px;border-top:1px solid rgba(146,166,202,.12);scrollbar-width:thin}
.nav button{flex:0 0 auto;border:1px solid transparent;border-radius:11px;padding:9px 12px;background:transparent;box-shadow:none;color:#aab6cb;font-size:12px;font-weight:700}
.nav button:before{margin-right:7px;opacity:.8;font-size:13px}
.nav button[data-p=home]:before{content:"⌂"}.nav button[data-p=ranks]:before{content:"♛"}.nav button[data-p=players]:before{content:"◎"}.nav button[data-p=matches]:before{content:"⚔"}.nav button[data-p=tools]:before{content:"♧"}.nav button[data-p=meta]:before{content:"✦"}.nav button[data-p=store]:before{content:"◇"}.nav button[data-p=feed]:before{content:"▤"}.nav button[data-p=friends]:before{content:"♡"}.nav button[data-p=shop]:before{content:"✧"}.nav button[data-p=profile]:before{content:"◉"}.nav button[data-p=settings]:before{content:"⚙"}.nav button[data-p=staff]:before{content:"⌘"}
.nav button:hover,.nav button.active{transform:none;border-color:rgba(157,140,255,.28);background:linear-gradient(110deg,rgba(145,120,255,.16),rgba(45,189,203,.08));color:#f4f5ff;box-shadow:inset 0 0 0 1px rgba(157,140,255,.06)}
.hero{margin-bottom:18px;padding:clamp(24px,4vw,42px);border:1px solid rgba(155,140,255,.2);border-radius:26px;background:linear-gradient(112deg,rgba(38,34,82,.94),rgba(17,29,48,.97) 56%,rgba(12,47,58,.88));box-shadow:var(--shadow)}
.hero:before{width:330px;height:330px;right:-90px;top:-210px;background:radial-gradient(circle,rgba(166,142,255,.26),transparent 67%)}
.hero h1{max-width:850px;margin:12px 0 10px;font-size:clamp(30px,4.4vw,52px);line-height:1.04;letter-spacing:-1.8px}.hero p{margin:0;max-width:720px;line-height:1.65;color:#b5c1d5}
.card{padding:clamp(17px,2.1vw,25px);margin-bottom:16px;border:1px solid rgba(145,165,199,.13);border-radius:20px;background:linear-gradient(145deg,rgba(20,30,48,.96),rgba(12,20,34,.96));box-shadow:0 12px 34px rgba(0,0,0,.18);backdrop-filter:blur(14px);transition:border-color .2s,transform .2s}
.card:hover{border-color:rgba(155,140,255,.27);transform:translateY(-1px)}.card h2{font-size:19px;letter-spacing:-.35px;margin:0 0 13px}.grid{gap:14px;margin-top:14px}
.item{padding:12px 14px;margin:8px 0;border:1px solid rgba(145,165,199,.12);border-radius:13px;background:rgba(5,12,24,.38)}
button{border:1px solid rgba(143,164,201,.2);border-radius:11px;padding:10px 14px;background:linear-gradient(145deg,#202c42,#162136);color:#e8eefb;box-shadow:0 5px 15px rgba(0,0,0,.18);font-size:12px;transition:transform .16s,border-color .16s,background .16s}
button:hover{transform:translateY(-1px);border-color:rgba(161,145,255,.5);box-shadow:0 9px 20px rgba(0,0,0,.25)}
button.primary{background:linear-gradient(115deg,#8f7aff,#6d72df 58%,#319db5)!important;border:1px solid rgba(197,187,255,.45);box-shadow:0 8px 22px rgba(109,104,229,.22),inset 0 1px rgba(255,255,255,.22)}
button.danger-btn{background:rgba(178,52,73,.18);border-color:rgba(255,111,131,.4);color:#ff9aa7}
input,textarea,select{margin:6px 0 12px;border:1px solid rgba(142,163,201,.2);border-radius:11px;padding:12px 13px;background:#090f1c;color:#edf3ff;font-size:13px}
input:focus,textarea:focus,select:focus{border-color:#9b8cff;box-shadow:0 0 0 3px rgba(155,140,255,.13)}label{color:#cbd5e1;font-size:12px;font-weight:700}
.pill{border-color:rgba(160,146,255,.22);background:rgba(153,135,255,.12);color:#d9d1ff}.bar{height:8px;background:#222c42}.bar i{background:linear-gradient(90deg,#927bff,#51d7e5)}
.toast{bottom:24px;max-width:min(92vw,620px);text-align:center;line-height:1.45;border:1px solid rgba(155,140,255,.38);background:rgba(20,28,46,.96);backdrop-filter:blur(20px)}
.dash-welcome{display:grid;grid-template-columns:minmax(0,1.45fr) minmax(260px,.55fr);gap:20px;align-items:center;padding:clamp(22px,3vw,34px);margin:16px 0;border:1px solid rgba(155,140,255,.2);border-radius:22px;background:linear-gradient(110deg,rgba(34,39,79,.7),rgba(14,30,48,.8));box-shadow:var(--shadow)}
.dash-welcome h2{font:700 clamp(22px,3vw,32px) 'Space Grotesk';margin:10px 0 4px}.dash-welcome p{margin:0}.eyebrow{font:800 10px 'Space Grotesk';letter-spacing:1.5px;color:#a99cff}
.dash-actions{display:flex;gap:9px;flex-wrap:wrap;margin-top:20px}.dash-rank-orb{padding:20px 22px;border:1px solid rgba(167,150,255,.24);border-radius:18px;background:linear-gradient(145deg,rgba(145,121,255,.14),rgba(39,173,190,.07));text-align:center}
.dash-rank-orb strong{display:block;margin:5px 0;font:700 25px 'Space Grotesk';letter-spacing:-.7px}.orb-label,.dash-rank-orb>span:last-of-type{font-size:11px;color:#b6c4db}.dash-rank-orb .bar{margin:12px 0 7px}.dash-rank-orb small{font-size:10px;color:#9baac3}
.dash-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px;margin:14px 0 18px}.metric-card{position:relative;overflow:hidden;padding:17px 18px;border:1px solid rgba(145,165,199,.14);border-radius:17px;background:linear-gradient(145deg,rgba(21,32,50,.95),rgba(11,19,32,.95));min-width:0}
.metric-label{display:block;color:#8fa0bb;font:800 9px 'Space Grotesk';letter-spacing:1.3px}.metric-card strong{display:block;margin:8px 0 2px;font:700 clamp(21px,2.4vw,28px) 'Space Grotesk';letter-spacing:-.8px}.metric-card small{color:#8d9db7;font-size:10px}.metric-icon{position:absolute;right:15px;top:12px;color:#9c8cff;opacity:.7;font-size:22px}
.dash-layout{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(300px,.65fr);gap:14px;margin:14px 0}.dash-layout>.card{margin:0}.section-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}.section-heading h2{margin:3px 0 0}.section-heading button{flex:0 0 auto}
.rank-path{display:grid;grid-template-columns:repeat(11,minmax(0,1fr));gap:5px;margin:22px 0 14px}.rank-step{text-align:center;min-width:0;color:#70819e}.rank-step span{display:grid;place-items:center;width:28px;height:28px;margin:auto;border:1px solid #3b4964;border-radius:50%;font-size:10px;font-weight:800;background:#111b2c}.rank-step small{display:block;margin-top:7px;font-size:8px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rank-step.completed span{color:#57d5aa;border-color:#3cbd94;background:rgba(57,198,148,.12)}.rank-step.current span{color:#fff;border-color:#a99aff;background:linear-gradient(135deg,#927cff,#4b8eb8);box-shadow:0 0 18px rgba(155,140,255,.3)}
.progress-caption{display:flex;justify-content:space-between;gap:10px;font-size:12px;margin-top:15px}.progress-caption span{color:#bbadff}
.quick-link{display:grid;grid-template-columns:38px 1fr auto;grid-template-rows:auto auto;align-items:center;gap:2px 10px;width:100%;margin:7px 0;padding:11px 12px;text-align:left;background:rgba(6,13,24,.35);box-shadow:none;border-color:rgba(145,165,199,.13)}
.quick-link>span{grid-row:1/3;display:grid;place-items:center;width:34px;height:34px;border-radius:10px;background:rgba(153,135,255,.13);color:#bcaeff;font-size:17px}.quick-link b{font-size:12px}.quick-link small{color:#8e9db7;font-size:10px}.quick-link i{grid-column:3;grid-row:1/3;color:#98a7bf}
.status-dot{display:inline-flex;align-items:center;gap:7px;color:#68d8af;font:800 9px 'Space Grotesk';letter-spacing:1px}.status-dot:before{content:"";width:7px;height:7px;border-radius:50%;background:#4bd8a7;box-shadow:0 0 11px #4bd8a7}
.notice-row{display:flex;gap:12px;padding:11px 0;border-top:1px solid rgba(145,165,199,.1)}.notice-row>span{color:#9e91ff;font:700 12px 'Space Grotesk'}.notice-row b,.notice-row small{display:block}.notice-row b{font-size:12px}.notice-row small{margin-top:4px;color:#8d9bb2;font-size:10px;line-height:1.4}
.spotlight-row{display:grid;grid-template-columns:28px 34px minmax(0,1fr) auto auto;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid rgba(145,165,199,.1)}
.spotlight-place{font:700 12px 'Space Grotesk';color:#8898b3}.mini-avatar,.table-avatar{display:grid;place-items:center;overflow:hidden;width:34px;height:34px;border-radius:11px;background:#202b42;color:#d8d4ff;font-weight:800}.mini-avatar img,.table-avatar img{width:100%;height:100%;object-fit:cover}.spotlight-name b,.spotlight-name small{display:block}.spotlight-name b{font-size:12px}.spotlight-name small{color:#7f90aa;font-size:10px}.spotlight-rank{font-size:9px;color:#b9adff;font-weight:800}.spotlight-mmr{font:700 12px 'Space Grotesk'}
.skeleton-line{height:42px;margin:8px 0;border-radius:10px;background:linear-gradient(90deg,#17243a,#222d45,#17243a);background-size:200% 100%;animation:skeleton 1.5s infinite}@keyframes skeleton{to{background-position:-200% 0}}
.leaderboard-toolbar{display:grid;grid-template-columns:minmax(230px,.72fr) minmax(0,1.28fr);gap:20px;align-items:end;padding:18px 20px;margin:14px 0;border:1px solid rgba(145,165,199,.15);border-radius:18px;background:rgba(15,24,40,.78)}
.toolbar-title h2{font:700 24px 'Space Grotesk';margin:5px 0}.toolbar-title p{margin:0}.toolbar-filters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr)) auto;gap:9px;align-items:end}.toolbar-filters label{min-width:0}.toolbar-filters input,.toolbar-filters select{margin-bottom:0}
.leaderboard-surface{padding:20px;border:1px solid rgba(145,165,199,.14);border-radius:20px;background:linear-gradient(145deg,rgba(17,27,44,.93),rgba(10,17,30,.95));box-shadow:var(--shadow)}
.leaderboard-summary{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.leaderboard-summary h3{margin:5px 0 0;font:700 20px 'Space Grotesk'}.leaderboard-summary h3 span{font:500 12px 'DM Sans'}.leaderboard-updated{color:#91a0b9;font-size:10px}
.podium-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px;margin:18px 0 25px}
.podium-card{position:relative;display:flex;flex-direction:column;align-items:center;min-width:0;padding:22px 16px 17px;border:1px solid rgba(145,165,199,.16);border-radius:17px;background:linear-gradient(150deg,rgba(29,43,64,.8),rgba(14,23,39,.9));text-align:center}
.podium-card.podium-1{transform:translateY(-5px);border-color:rgba(242,203,114,.44);background:linear-gradient(150deg,rgba(103,82,42,.22),rgba(18,27,42,.94));box-shadow:0 12px 35px rgba(188,147,65,.08)}
.podium-crown{font-size:18px;color:#f0cd7b}.podium-avatar{width:68px;height:68px;margin:7px auto 10px;overflow:hidden;border-radius:22px;border:2px solid rgba(170,155,255,.4);background:#202c43;display:grid;place-items:center;font-size:21px;font-weight:800}.podium-avatar img{width:100%;height:100%;object-fit:cover}
.podium-place{font:800 9px 'Space Grotesk';letter-spacing:1.1px;color:#97a7c0}.player-link{padding:0;border:0;background:none;box-shadow:none;color:#f0f3ff;font-size:14px;font-weight:800}.player-link:hover{transform:none;color:#b6aaff;box-shadow:none}.podium-tier{margin-top:12px;padding:5px 10px;border:1px solid rgba(166,147,255,.2);border-radius:20px;color:#c7baff;background:rgba(155,140,255,.1);font-size:10px;font-weight:800}.podium-mmr{margin:10px 0 7px;font:700 25px 'Space Grotesk'}.podium-mmr small{font:700 9px 'DM Sans';color:#8c9bb3}.podium-meta{display:flex;justify-content:center;gap:15px;color:#aebbd0;font-size:10px}.podium-card .bar{width:100%;margin:12px 0 0}
.lb-table-wrap{overflow-x:auto;border:1px solid rgba(145,165,199,.12);border-radius:14px}.lb-table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:11px}
.lb-table th{padding:12px 13px;text-align:left;background:rgba(5,11,22,.6);color:#8394b0;font:800 9px 'Space Grotesk';letter-spacing:1px}.lb-table td{padding:12px 13px;border-top:1px solid rgba(145,165,199,.1);color:#c5d0e2}.lb-table tbody tr:hover{background:rgba(155,140,255,.055)}
.table-position{color:#9c8cff;font:700 13px 'Space Grotesk'}.table-player{display:flex;align-items:center;gap:9px}.table-player small{display:block;color:#8796af;font-size:9px;margin-top:3px}.rank-chip{padding:5px 8px;border-radius:8px;background:rgba(155,140,255,.1);color:#c7baff;font-size:9px;font-weight:800}.table-view{padding:7px 10px}.lb-empty,.lb-loading{padding:35px;text-align:center;border:1px dashed rgba(145,165,199,.18);border-radius:14px;color:#93a2ba}.lb-empty strong{color:#e4eaff}.rank-insights{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px;margin-top:15px}.rank-insights>.card{margin:0}.distribution-row{display:flex;justify-content:space-between;gap:8px;margin-top:9px;font-size:11px}.distribution-row b{font-size:10px}.distribution-row small{color:#8797b1;font-weight:500;margin-left:4px}
.staff-overview{margin:15px 0}.staff-metric-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin-bottom:14px}.staff-split{display:grid;grid-template-columns:1fr 1fr;gap:13px}.staff-split>.card{margin:0}
.staff-tabs{position:sticky;top:145px;z-index:10;display:flex;gap:7px;overflow:auto;padding:8px;margin:15px 0;border:1px solid rgba(145,165,199,.14);border-radius:14px;background:rgba(10,17,30,.92);backdrop-filter:blur(18px)}
.staff-tabs button{flex:0 0 auto;background:transparent;box-shadow:none;border-color:transparent;color:#9aa9bf}.staff-tabs button.active{background:rgba(155,140,255,.17);border-color:rgba(155,140,255,.3);color:#fff}
.staff-panel{padding:16px 0}.staff-review-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.staff-review-grid>.card{margin:0;min-width:0}.staff-review-grid h3{margin:0 0 12px}
.attention-row{display:grid;grid-template-columns:minmax(0,1fr) auto 16px;align-items:center;gap:10px;width:100%;margin:5px 0;padding:11px;text-align:left;background:rgba(4,11,22,.34);box-shadow:none}.attention-row b,.attention-row small{display:block}.attention-row b{font-size:11px}.attention-row small{font-size:9px;color:#8796ae;margin-top:3px}.attention-row strong{font:700 17px 'Space Grotesk';color:#b6a8ff}.attention-row i{font-style:normal;color:#8394b0}
.audit-row{padding:10px 0;border-bottom:1px solid rgba(145,165,199,.1)}.audit-row b,.audit-row small,.audit-row time{display:block}.audit-row b{font-size:10px;text-transform:capitalize}.audit-row small{color:#91a0b6;font-size:9px;margin:4px 0}.audit-row time{color:#6f8099;font-size:9px}
.queue-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:9px;padding:11px 0;border-bottom:1px solid rgba(145,165,199,.1)}.queue-row>div:first-child b,.queue-row>div:first-child small{display:block}.queue-row>div:first-child b{font-size:11px}.queue-row>div:first-child small{margin-top:4px;color:#8999b2;font-size:9px;overflow-wrap:anywhere}.queue-status{justify-self:end;color:#c0b5ff;font-size:8px;font-weight:800;letter-spacing:.8px}.queue-actions{grid-column:1/-1;display:flex;justify-content:flex-end;gap:6px;flex-wrap:wrap}.queue-actions button{padding:7px 9px;font-size:10px}
.staff-user-tools{max-width:1050px}.staff-search-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:9px}.staff-search-row input{margin:0}.staff-results{margin-top:14px}.staff-selected{padding:18px;margin-top:18px;border:1px solid rgba(155,140,255,.2);border-radius:16px;background:rgba(8,15,29,.55)}.staff-selected-head{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:16px}.staff-selected-head h3{font:700 21px 'Space Grotesk';margin:5px 0}.staff-control-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.staff-control-grid>div{padding:14px;border:1px solid rgba(145,165,199,.12);border-radius:13px;background:rgba(20,31,49,.46)}.staff-control-grid label{display:block}.staff-control-grid button{width:100%}.danger-zone{border-color:rgba(255,111,131,.25)!important}.danger-zone small{display:block;margin-top:8px;color:#f19aa6;font-size:9px;line-height:1.5}
@media(max-width:1050px){.toolbar-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.leaderboard-toolbar{grid-template-columns:1fr}.dash-layout{grid-template-columns:1fr 1fr}.rank-insights{grid-template-columns:1fr 1fr}.rank-insights>.card:last-child{grid-column:1/-1}}
@media(max-width:760px){main{padding:12px 12px 40px}.top{top:4px;padding:10px 12px;grid-template-columns:minmax(0,1fr) auto;gap:8px}.nav{gap:3px;padding-top:8px}.nav button{font-size:10px;padding:8px 9px}.nav button:before{margin-right:4px}.dash-welcome{grid-template-columns:1fr}.dash-rank-orb{max-width:none}.dash-metrics,.staff-metric-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dash-layout,.staff-split{grid-template-columns:1fr}.rank-insights{grid-template-columns:1fr}.rank-insights>.card:last-child{grid-column:auto}.podium-grid{grid-template-columns:1fr 1fr}.podium-card.podium-1{grid-column:1/-1;transform:none}.staff-tabs{top:128px}.staff-review-grid{grid-template-columns:1fr}}
@media(max-width:500px){.brand{font-size:13px}.logo{width:33px;height:33px;border-radius:11px;margin-right:7px}#account{font-size:10px;gap:6px}#account button{padding:7px 8px}.nav{margin:0 -2px}.nav button{font-size:9px;padding:8px 9px}.nav button:before{display:none}.hero{padding:23px 18px;border-radius:19px}.hero h1{font-size:31px;letter-spacing:-1px}.dash-metrics{gap:8px}.metric-card{padding:14px}.metric-card strong{font-size:22px}.dash-actions button{flex:1}.rank-path{gap:2px}.rank-step span{width:22px;height:22px;font-size:8px}.rank-step small{font-size:7px}.toolbar-filters{grid-template-columns:1fr 1fr}.toolbar-filters button{grid-column:1/-1}.leaderboard-surface{padding:12px}.podium-grid{grid-template-columns:1fr}.podium-card.podium-1{grid-column:auto}.staff-tabs{top:116px}.staff-control-grid{grid-template-columns:1fr}.staff-search-row{grid-template-columns:1fr}.staff-search-row button{width:100%}.queue-row{grid-template-columns:1fr}.queue-status{justify-self:start}.spotlight-row{grid-template-columns:22px 30px minmax(0,1fr) auto;gap:7px}.spotlight-rank{display:none}.lb-table{font-size:10px}.staff-selected-head{align-items:flex-start;flex-direction:column}}
body.theme-light .top,body.theme-light .card,body.theme-light .metric-card,body.theme-light .leaderboard-surface,body.theme-light .leaderboard-toolbar,body.theme-light .staff-tabs{background:rgba(255,255,255,.93);border-color:#d8deec}
body.theme-light .nav button{color:#58637b}body.theme-light .nav button.active{color:#242b44}
body.theme-light input,body.theme-light textarea,body.theme-light select{background:#fff;color:#1a2234}
</style><style id="gasmp-auth-fix">
.auth-layout{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(340px,.9fr);gap:28px;align-items:center;width:min(1080px,94vw);margin:clamp(22px,7vh,70px) auto 36px}
.auth-pitch{padding:clamp(22px,4vw,48px);border:1px solid rgba(155,140,255,.22);border-radius:26px;background:radial-gradient(ellipse at 90% 0%,rgba(157,140,255,.24),transparent 42%),linear-gradient(145deg,#202447,#102c3a);box-shadow:0 25px 65px #0005}
.auth-pitch h1{font:800 clamp(38px,5vw,62px)/.98 'Space Grotesk',sans-serif;letter-spacing:-2px;margin:22px 0}.auth-pitch p{color:#bdc9df;line-height:1.65}.auth-pitch p:not(.muted){padding:11px 0;border-top:1px solid #ffffff14;font-size:13px}
.auth-box{padding:clamp(22px,3vw,34px);border:1px solid rgba(155,140,255,.2);border-radius:24px;background:linear-gradient(145deg,rgba(20,30,48,.98),rgba(9,17,30,.98));box-shadow:0 25px 70px #0007}
.auth-box h2{font:700 25px 'Space Grotesk';margin:0 0 6px}.auth-tabs{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:20px 0 16px;padding:5px;border:1px solid #ffffff14;border-radius:13px;background:#080f1d}
.auth-tabs button{border-color:transparent;background:transparent;box-shadow:none;color:#93a2ba;padding:11px}.auth-tabs button.primary{background:linear-gradient(110deg,#937dff,#587bdc)!important;color:white}
#authform form{display:grid;gap:4px}#authform label{display:grid;gap:7px;margin:9px 0;color:#cbd5e1;font-size:12px;font-weight:700}
#authform input{width:100%;margin:0;min-height:46px;padding:12px 14px;border:1px solid rgba(150,170,208,.2);border-radius:12px;background:#080f1d;color:#eff4ff}
#authform input:focus{outline:none;border-color:#a99aff;box-shadow:0 0 0 3px rgba(155,140,255,.15)}
.auth-submit{margin-top:13px;min-height:48px;font-size:13px}.auth-submit:disabled{opacity:.7;cursor:wait;transform:none}
.auth-message{min-height:0;color:#ff9eaa;font-size:12px;line-height:1.5}.auth-message:not(:empty){padding:10px 12px;border:1px solid rgba(255,111,131,.23);border-radius:10px;background:rgba(255,111,131,.07)}
.auth-hint{margin:10px 0 0}.auth-foot{margin-top:18px;padding-top:15px;border-top:1px solid #ffffff12;color:#8b9bb4;font-size:10px;line-height:1.6}
@media(max-width:760px){.auth-layout{grid-template-columns:1fr;width:min(520px,94vw);gap:12px;margin:20px auto}.auth-pitch{padding:22px}.auth-pitch h1{font-size:39px;margin:12px 0}.auth-pitch p:not(.muted){display:none}.auth-box{padding:21px}}
</style><style id="gasmp-arena-total-redesign">
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700;800&family=Space+Grotesk:wght@400;500;600;700&family=Oxanium:wght@500;600;700;800&display=swap');
:root{--a:#ff9654;--a2:#70d6d0;--bg:#080b10;--line:#2a3441;--muted:#9ca9b8;--text:#f3f5f7;--surface:#111922;--surface2:#16212b;--surface3:#1d2b36;--shadow:0 24px 68px #0008;--radius:21px}
*{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;min-height:100vh;color:var(--text);font:14px 'DM Sans',system-ui,sans-serif;background:radial-gradient(ellipse at 11% -10%,#ff965424,transparent 34%),radial-gradient(ellipse at 91% 17%,#70d6d01a,transparent 30%),linear-gradient(148deg,#080b10,#0c131a 55%,#080b10);background-attachment:fixed}
body:before{content:"";position:fixed;inset:0;z-index:0;pointer-events:none;opacity:.05;background-image:linear-gradient(#d5e2ef0c 1px,transparent 1px),linear-gradient(90deg,#d5e2ef0c 1px,transparent 1px);background-size:54px 54px;mask-image:linear-gradient(#000,transparent 90%)}
body.theme-light{--bg:#eef1f3;--line:#d5dce1;--muted:#5e6b78;--text:#19232d;--surface:#fff;--surface2:#f5f7f8;--surface3:#e9eef0;--shadow:0 16px 40px #17232b14;background:radial-gradient(ellipse at 12% 0%,#ff96541c,transparent 40%),linear-gradient(150deg,#f4f6f7,#e9eef0 60%,#f8f9f9)}
body.theme-light:before{opacity:.035}
body[data-accent="orange"],body[data-accent="violet"]{--a:#ff9654;--a2:#70d6d0}
body[data-accent="blue"]{--a:#62a7f4;--a2:#91d9ff}
body[data-accent="cyan"]{--a:#42cbc5;--a2:#92e8da}
body[data-accent="red"]{--a:#fa6e74;--a2:#ffb08f}
body[data-accent="green"]{--a:#9ccf62;--a2:#70d6d0}
body[data-accent="rainbow"]{--a:#ff9654;--a2:#70d6d0}
body.theme-contrast{--text:#fff;--muted:#e0e7ee;--line:#ffffff8a}
main{position:relative;z-index:1;max-width:1540px;margin:0 auto;padding:20px clamp(14px,2.5vw,38px) 70px}
.arena-header{position:sticky;top:8px;z-index:90;display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:22px;margin:0 0 28px;padding:10px 13px;border:1px solid #d6e0e91c;border-radius:20px;background:#0c131be8;box-shadow:0 14px 55px #0006;backdrop-filter:blur(22px)}
.brand{display:flex;align-items:center;gap:10px;min-width:max-content;text-decoration:none;color:#f8fafc;font:800 17px 'Space Grotesk';letter-spacing:.5px}
.brand .logo{display:grid;place-items:center;width:43px;height:43px;border-radius:14px;margin:0;background:linear-gradient(145deg,#ffb36e,#e66c38 60%,#a94b31);color:#17110d;font:800 24px Oxanium;box-shadow:0 8px 22px #ff965434}
.brand-copy{display:flex;flex-direction:column;gap:2px}.brand-copy strong{font:800 15px 'Space Grotesk';letter-spacing:1.1px}.brand-copy small{font-size:8px;letter-spacing:1.5px;color:#9eacb6;font-weight:800}
.arena-nav{display:flex;justify-content:center;align-items:center;gap:4px;min-width:0}
.arena-nav>button,.nav-more>button{padding:10px 13px;border:1px solid transparent;border-radius:11px;background:transparent!important;color:#9eacb9;box-shadow:none;font:700 11px 'DM Sans';white-space:nowrap}
.arena-nav>button:hover,.nav-more>button:hover{color:#fff;background:#ffffff0b!important;transform:none;box-shadow:none}
.arena-nav>button.active{border-color:#ff965445;background:linear-gradient(120deg,#ff96541e,#70d6d010)!important;color:#fff}
.nav-more{position:relative}.nav-more>button{display:flex;align-items:center;gap:8px}.nav-more>button[aria-expanded="true"]{color:#fff;border-color:#ff965455;background:#ff96541a!important}
.nav-more-menu{position:absolute;right:0;top:calc(100% + 11px);display:none;min-width:210px;padding:7px;border:1px solid #d6e0e929;border-radius:16px;background:#101922f7;box-shadow:0 22px 55px #0009;backdrop-filter:blur(20px)}
.nav-more.open .nav-more-menu{display:grid}.nav-more-menu button{width:100%;padding:11px 12px;text-align:left;background:transparent;border:1px solid transparent;box-shadow:none;color:#c5d0d9;border-radius:10px;font-size:11px}.nav-more-menu button:hover,.nav-more-menu button.active{background:#ff96541b;border-color:#ff96543b;color:#fff;transform:none;box-shadow:none}
.account-chip{display:flex;align-items:center;justify-content:flex-end;gap:9px;min-width:0;padding:6px 8px 6px 11px;border:1px solid #d6e0e91a;border-radius:13px;background:#ffffff06;color:#dfe6eb;font-size:11px;font-weight:800}
.account-chip .avatar{width:34px;height:34px;flex:0 0 34px;border-radius:11px;border:1px solid #d4e4e833;background:linear-gradient(145deg,#ffad70,#ae5638);color:#19110d}.account-chip button{padding:8px 10px;border:1px solid #ffffff1e;border-radius:9px;background:#ffffff08;box-shadow:none;font-size:10px}.account-chip button:hover{border-color:#ff9654;color:#ffb783;transform:none}
.hero{position:relative;isolation:isolate;overflow:hidden;margin:0 0 20px;padding:clamp(30px,5.3vw,74px);border:1px solid #ffb17438;border-radius:28px;background:radial-gradient(ellipse at 92% 0%,#ff9a5426,transparent 40%),linear-gradient(112deg,#20262b,#151e25 56%,#102229);box-shadow:var(--shadow)}
.hero:before{content:"";position:absolute;z-index:-1;right:-140px;top:-360px;width:700px;height:700px;border-radius:50%;background:radial-gradient(circle,#ff9b4b31,#70d6d016 42%,transparent 70%)}
.hero:after{content:"GASMP / COMPETITIVE NETWORK";position:absolute;right:28px;bottom:23px;color:#d8e0e71b;font:800 11px 'Space Grotesk';letter-spacing:2px}
.hero>.pill{display:inline-flex;padding:7px 10px;border:1px solid #ffad7540;border-radius:999px;background:#ff965416;color:#ffc18f;font-size:9px;letter-spacing:1.1px;font-weight:900}
.hero h1{position:relative;max-width:900px;margin:18px 0 14px;color:#f7f8f6;font:800 clamp(36px,5.6vw,70px)/.98 'Space Grotesk';letter-spacing:-2.5px}
.hero h1 em{font-style:normal;color:#ffab70}.hero p{position:relative;max-width:700px;margin:0;color:#b9c5cc;font-size:13px;line-height:1.85}
.card{position:relative;min-width:0;margin:0 0 16px;padding:clamp(18px,2.2vw,27px);overflow:hidden;border:1px solid #cad5de15;border-radius:var(--radius);background:linear-gradient(145deg,#18232cfa,#101820f9);box-shadow:0 16px 44px #0003;backdrop-filter:blur(16px);transition:border-color .2s,transform .2s,box-shadow .2s}
.card:hover{border-color:#ffab7040;box-shadow:0 20px 55px #0004;transform:translateY(-2px)}
.card h2{margin:0 0 15px;color:#f2f5f5;font:700 21px 'Space Grotesk';letter-spacing:-.45px}.card h3{font:700 16px 'Space Grotesk';color:#edf2f2}
.grid{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:16px;margin:18px 0}.grid>.card,.grid>.card:first-child,.grid>.card:nth-child(2){grid-column:span 6}
.item{display:flex;align-items:center;justify-content:space-between;gap:13px;flex-wrap:wrap;margin:9px 0;padding:14px 16px;border:1px solid #cad5de14;border-radius:14px;background:linear-gradient(100deg,#ffffff08,#ffffff03);transition:border-color .18s,background .18s}
.item:hover{border-color:#ffab7040;background:#ff96540b}
.pill{display:inline-flex;align-items:center;gap:6px;padding:6px 10px;border:1px solid #ffab7040;border-radius:999px;background:#ff965418;color:#ffbd91;font-size:9px;letter-spacing:.8px;font-weight:900}
button{font:700 12px 'DM Sans';cursor:pointer;border:1px solid #d0dce51f;border-radius:12px;padding:11px 15px;color:#e8eef1;background:linear-gradient(145deg,#26343e,#1b2730);box-shadow:0 6px 18px #0003;transition:transform .18s,border-color .18s,filter .18s,box-shadow .18s}
button:hover{transform:translateY(-2px);filter:brightness(1.1);border-color:#ffad706b;box-shadow:0 10px 26px #0004}
button:active{transform:scale(.985)}button:disabled{opacity:.55;cursor:wait;transform:none}
button.primary,button.primary:hover,button.primary:focus{background:linear-gradient(115deg,#ffad70,#f07842)!important;border-color:#ffc18c88!important;color:#1b130e!important;box-shadow:0 8px 24px #ff96542d,inset 0 1px #fff7!important}
input,textarea,select{width:100%;margin:7px 0 14px;padding:13px 14px;border:1px solid #cbd7e01f;border-radius:12px;outline:none;background:#0a1118;color:#eff4f6;font:13px 'DM Sans';transition:border-color .18s,box-shadow .18s,background .18s}
input::placeholder,textarea::placeholder{color:#768793}input:focus,textarea:focus,select:focus{border-color:#ffab70;box-shadow:0 0 0 4px #ff96541d;background:#101b23}
label{display:block;color:#c9d3d8;font-size:11px;font-weight:800;letter-spacing:.1px}
textarea{resize:vertical;min-height:85px}select option{background:#101922;color:#f2f5f5}
table{width:100%;border-collapse:separate;border-spacing:0;overflow:hidden;border:1px solid #cad5de19;border-radius:14px;font-size:11px}
th{padding:13px 14px;background:#202c35;color:#aebdc5;text-align:left;font-size:9px;letter-spacing:.7px}td{padding:13px 14px;border-top:1px solid #cad5de13;color:#dce5e8}tr:hover td{background:#ff96540a}
.small{font-size:11px}.muted{color:var(--muted)}
.bar{height:9px;overflow:hidden;border-radius:99px;background:#ffffff14}.bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#ff8e4d,#ffbf82 55%,#70d6d0)}
.section-heading{display:flex;justify-content:space-between;align-items:center;gap:14px;margin-bottom:15px}
.dash-welcome{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(260px,.75fr);gap:18px;align-items:center;padding:clamp(22px,3.5vw,37px);border:1px solid #ffab7040;border-radius:23px;background:radial-gradient(circle at 100% 0%,#ff96541c,transparent 45%),linear-gradient(115deg,#1c292e,#101a20);box-shadow:var(--shadow)}
.dash-welcome h2{margin:8px 0 7px;font:700 clamp(24px,3vw,36px) 'Space Grotesk';letter-spacing:-1px}.dash-welcome p{font-size:12px}
.eyebrow{color:#ffb783;font-size:9px;font-weight:900;letter-spacing:1.5px}
.dash-actions{display:flex;flex-wrap:wrap;gap:9px;margin-top:20px}
.dash-rank-orb{padding:21px;border:1px solid #ffb57a40;border-radius:18px;background:linear-gradient(145deg,#2a302f,#1a2328);text-align:left}
.dash-rank-orb .orb-label{display:block;color:#aab9bf;font-size:8px;font-weight:900;letter-spacing:1.4px}.dash-rank-orb strong{display:block;margin:9px 0 4px;color:#ffbf8d;font:800 26px Oxanium}.dash-rank-orb>span:not(.orb-label){color:#c2cbd0;font-size:11px}.dash-rank-orb small{color:#94a4ad;font-size:9px}
.dash-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin:16px 0}
.metric-card{min-width:0;padding:18px;border:1px solid #d3dce217;border-radius:17px;background:linear-gradient(145deg,#1b2831,#111a22);box-shadow:0 12px 30px #0002}
.metric-card .metric-icon{display:grid;place-items:center;width:34px;height:34px;margin-bottom:12px;border:1px solid #ffad7040;border-radius:11px;background:#ff965418;color:#ffb783;font-size:16px}
.metric-label{display:block;color:#9baab2;font-size:8px;font-weight:900;letter-spacing:1.1px}.metric-card strong{display:block;margin:6px 0;color:#f3f6f4;font:700 27px 'Space Grotesk'}.metric-card small{color:#94a3ad;font-size:10px}
.dash-layout{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(310px,.65fr);gap:16px;margin:17px 0}
.section-heading .eyebrow{display:block}.section-heading h2{margin:4px 0 0;font-size:19px}
.rank-path{display:grid;grid-template-columns:repeat(11,minmax(0,1fr));gap:6px;margin:20px 0}
.rank-step{display:grid;justify-items:center;gap:6px;min-width:0}.rank-step span{display:grid;place-items:center;width:31px;height:31px;border:1px solid #ffffff20;border-radius:11px;background:#ffffff08;color:#a7b6bc;font-size:9px;font-weight:900}.rank-step.completed span{border-color:#70d6d04a;background:#70d6d018;color:#70d6d0}.rank-step.current span{border-color:#ffb783;background:#ff9654;color:#21130a;box-shadow:0 0 22px #ff965430}.rank-step small{max-width:100%;overflow:hidden;text-overflow:ellipsis;color:#9ba9b2;font-size:8px;white-space:nowrap}
.progress-caption{display:flex;justify-content:space-between;gap:10px;margin-top:12px;font-size:11px}.progress-caption span{color:#ffb783}
.quick-link{display:grid;grid-template-columns:40px minmax(0,1fr) auto;grid-template-rows:auto auto;align-items:center;gap:2px 11px;width:100%;margin:7px 0;padding:12px 13px;text-align:left;border:1px solid #d3dce21b;border-radius:13px;background:#ffffff05;box-shadow:none}
.quick-link>span{grid-row:1/3;display:grid;place-items:center;width:36px;height:36px;border:1px solid #ffad7040;border-radius:11px;background:#ff965418;color:#ffb783;font-size:16px}.quick-link b{font-size:11px}.quick-link small{color:#91a1aa;font-size:9px}.quick-link i{grid-column:3;grid-row:1/3;color:#ffb783}
.status-dot{display:inline-flex;align-items:center;gap:7px;color:#70d6d0;font:800 9px 'Space Grotesk';letter-spacing:1px}.status-dot:before{content:"";width:7px;height:7px;border-radius:50%;background:#70d6d0;box-shadow:0 0 11px #70d6d0}
.leaderboard-toolbar{display:grid;grid-template-columns:minmax(230px,.72fr) minmax(0,1.28fr);gap:20px;align-items:end;padding:18px 20px;margin:14px 0;border:1px solid #d3dce21c;border-radius:18px;background:#141f27}
.toolbar-title h2{font:700 24px 'Space Grotesk';margin:5px 0}.toolbar-title p{margin:0}
.toolbar-filters{display:grid;grid-template-columns:repeat(4,minmax(0,1fr)) auto;gap:9px;align-items:end}.toolbar-filters label{min-width:0}.toolbar-filters input,.toolbar-filters select{margin-bottom:0}
.leaderboard-surface{padding:20px;border:1px solid #d3dce21c;border-radius:20px;background:linear-gradient(145deg,#18252e,#101820);box-shadow:var(--shadow)}
.leaderboard-summary{display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap}.leaderboard-summary h3{margin:5px 0 0;font:700 20px 'Space Grotesk'}.leaderboard-summary h3 span{font:500 12px 'DM Sans'}.leaderboard-updated{color:#91a0a8;font-size:10px}
.podium-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px;margin:18px 0 25px}.podium-card{position:relative;display:flex;flex-direction:column;align-items:center;min-width:0;padding:22px 16px 17px;border:1px solid #d3dce21b;border-radius:17px;background:linear-gradient(150deg,#25333a,#151f26);text-align:center}
.podium-card.podium-1{transform:translateY(-5px);border-color:#ffbe8988;background:linear-gradient(150deg,#5c39286b,#1a242a);box-shadow:0 12px 35px #ff965415}
.podium-crown{font-size:18px;color:#ffc48d}.podium-avatar{width:68px;height:68px;margin:7px auto 10px;overflow:hidden;border-radius:22px;border:2px solid #ffae7477;background:#27343a;display:grid;place-items:center;font-size:21px;font-weight:800}.podium-avatar img{width:100%;height:100%;object-fit:cover}
.podium-place{font:800 9px 'Space Grotesk';letter-spacing:1.1px;color:#9caab2}.player-link{padding:0;border:0;background:none;box-shadow:none;color:#f0f3f2;font-size:14px;font-weight:800}.player-link:hover{transform:none;color:#ffb783;box-shadow:none}.podium-tier{margin-top:12px;padding:5px 10px;border:1px solid #ffae7440;border-radius:20px;color:#ffc18d;background:#ff965414;font-size:10px;font-weight:800}.podium-mmr{margin:10px 0 7px;font:700 25px 'Space Grotesk'}.podium-mmr small{font:700 9px 'DM Sans';color:#96a4ac}
.podium-meta{display:flex;justify-content:center;gap:15px;color:#aebbc0;font-size:10px}.podium-card .bar{width:100%;margin:12px 0 0}
.lb-table-wrap{overflow-x:auto;border:1px solid #d3dce219;border-radius:14px}.lb-table{width:100%;border-collapse:collapse;white-space:nowrap;font-size:11px}.lb-table th{padding:12px 13px;text-align:left;background:#202c33;color:#a5b3ba;font:800 9px 'Space Grotesk';letter-spacing:1px}.lb-table td{padding:12px 13px;border-top:1px solid #d3dce212;color:#d1dce0}.lb-table tbody tr:hover{background:#ff96540e}.table-position{color:#ffae74;font:700 13px 'Space Grotesk'}.table-player{display:flex;align-items:center;gap:9px}.table-player small{display:block;color:#9aa8ae;font-size:9px;margin-top:3px}.rank-chip{padding:5px 8px;border-radius:8px;background:#ff965418;color:#ffc18d;font-size:9px;font-weight:800}
.staff-overview{margin:15px 0}.staff-metric-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:11px;margin-bottom:14px}.staff-split{display:grid;grid-template-columns:1fr 1fr;gap:13px}.staff-split>.card{margin:0}
.staff-tabs{position:sticky;top:108px;z-index:30;display:flex;gap:7px;overflow:auto;padding:8px;margin:15px 0;border:1px solid #d3dce21c;border-radius:14px;background:#101922ee;backdrop-filter:blur(18px)}
.staff-tabs button{flex:0 0 auto;background:transparent;box-shadow:none;border-color:transparent;color:#a0adb5}.staff-tabs button.active{background:#ff96541c;border-color:#ff96544d;color:#fff}
.staff-panel{padding:16px 0}.staff-review-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.staff-review-grid>.card{margin:0;min-width:0}
.staff-user-tools{max-width:1050px}.staff-search-row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:9px}.staff-search-row input{margin:0}.staff-results{margin-top:14px}.staff-selected{padding:18px;margin-top:18px;border:1px solid #ffab7030;border-radius:16px;background:#0d171e}
.staff-selected-head{display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:16px}.staff-selected-head h3{font:700 21px 'Space Grotesk';margin:5px 0}
.staff-control-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:13px}.staff-control-grid>div{padding:14px;border:1px solid #d3dce21b;border-radius:13px;background:#ffffff05}.staff-control-grid label{display:block}.staff-control-grid button{width:100%}.danger-zone{border-color:#f16e7f44!important}.danger-zone small{display:block;margin-top:8px;color:#f49aa6;font-size:9px;line-height:1.5}
.auth-layout{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(350px,.95fr);gap:22px;align-items:stretch;width:min(1120px,100%);margin:clamp(20px,5vh,60px) auto}
.auth-pitch{position:relative;isolation:isolate;overflow:hidden;padding:clamp(28px,5vw,58px);border:1px solid #ffab7044;border-radius:26px;background:radial-gradient(ellipse at 90% 0%,#ff96542a,transparent 42%),linear-gradient(145deg,#253139,#131e26 68%,#11232a);box-shadow:var(--shadow)}
.auth-pitch:after{content:"ARENA / 01";position:absolute;right:22px;bottom:20px;color:#ffffff15;font:800 12px 'Space Grotesk';letter-spacing:2px}
.auth-pitch h1{font:800 clamp(42px,5.5vw,70px)/.98 'Space Grotesk';letter-spacing:-2.6px;margin:24px 0}.auth-pitch h1 span{color:#ffac73!important}
.auth-pitch p{line-height:1.8;color:#bfccd2}.auth-pitch .steps{display:grid;gap:13px;margin-top:30px}.auth-pitch .step{display:flex;gap:13px;align-items:flex-start}.auth-pitch .step>b{display:grid;place-items:center;width:32px;height:32px;flex:0 0 32px;border:1px solid #ffad7044;border-radius:10px;background:#ff96541c;color:#ffc08c}
.auth-box{padding:clamp(22px,3.5vw,38px);border:1px solid #d4dfe21e;border-radius:25px;background:linear-gradient(145deg,#18242d,#0f1820);box-shadow:var(--shadow)}
.auth-box h2{font:700 27px 'Space Grotesk';margin:0 0 6px}.auth-box>p{line-height:1.6}
.auth-tabs{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin:21px 0 17px;padding:5px;border:1px solid #d4dfe218;border-radius:13px;background:#0a1218}
.auth-tabs button{border-color:transparent;background:transparent;box-shadow:none;color:#96a6ae}.auth-tabs button.primary{background:linear-gradient(110deg,#ffab70,#e97843)!important;color:#1b120b!important}
.auth-box label{display:grid;gap:7px;margin:9px 0;color:#cbd6db;font-size:11px;font-weight:800}
.auth-box input{width:100%;margin:0;min-height:45px;padding:12px 14px;border:1px solid #d0dce11e;border-radius:11px;background:#0a1218;color:#f2f6f7}
.auth-box input:focus{border-color:#ffab70;box-shadow:0 0 0 3px #ff96541b}
.auth-submit{margin-top:13px;min-height:47px;font-size:12px}.auth-message{color:#ff9eaa;font-size:11px;line-height:1.5}.auth-message:not(:empty){padding:10px 12px;border:1px solid #ff718340;border-radius:10px;background:#ff71830d}
.auth-hint{margin:10px 0 0}.auth-foot{margin-top:18px;padding-top:15px;border-top:1px solid #ffffff12;color:#92a1a9;font-size:10px;line-height:1.6}
#app>.form{max-width:640px}#app .form label{display:block;margin:10px 0;color:#c2ced4;font-size:11px;font-weight:800}
#app .form button{margin-top:7px}
#app .form .item{background:#ffffff06}
.profile-head{display:grid;grid-template-columns:100px minmax(0,1fr);align-items:center;gap:22px;margin-bottom:25px}
.profile-head>.avatar{width:94px!important;height:94px!important;flex:0 0 94px!important;border-radius:25px!important;border:2px solid #ffad7066!important}
.profile-head h2{margin:0 0 7px;font-size:26px}.profile-head label{margin-top:13px}
.setup-wrap{max-width:820px;margin:4vh auto}.setup-progress{height:6px;background:#ffffff18;border-radius:9px;overflow:hidden;margin:22px 0}.setup-progress i{display:block;height:100%;width:100%;background:linear-gradient(90deg,#ff9654,#70d6d0)}
.toast{position:fixed;z-index:250;bottom:24px;left:50%;transform:translateX(-50%);max-width:min(560px,calc(100% - 28px));padding:13px 19px;border:1px solid #ffad7066;border-radius:14px;background:#141d24f7;color:#f7f7f4;box-shadow:0 15px 50px #0009}
.arena-scroll-progress{position:fixed;z-index:300;left:0;top:0;width:0;height:3px;background:linear-gradient(90deg,#ff9654,#70d6d0);box-shadow:0 0 15px #ff96545c;pointer-events:none}
.arena-back-top{position:fixed;z-index:80;right:22px;bottom:22px;width:45px;height:45px;display:grid;place-items:center;border:1px solid #ffab7050;border-radius:14px;background:#111c24ee;color:#ffbc8c;font-size:20px;opacity:0;pointer-events:none;transform:translateY(8px);transition:.2s;box-shadow:0 12px 28px #0006}
.arena-back-top.visible{opacity:1;pointer-events:auto;transform:none}
.lb-podium,.podium-grid{gap:15px}.lb-top,.podium-card{border-radius:19px}.lb-row,.lb-table-wrap{border-radius:14px}
button:focus-visible,a:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible{outline:2px solid #ffb783;outline-offset:3px}
body.theme-light .arena-header{background:#ffffffed;border-color:#c6d2d8;box-shadow:0 14px 45px #17232b18}
body.theme-light .brand{color:#17242c}body.theme-light .arena-nav>button,body.theme-light .nav-more>button{color:#56656d}
body.theme-light .card,body.theme-light .metric-card,body.theme-light .leaderboard-toolbar,body.theme-light .leaderboard-surface,body.theme-light .staff-tabs,body.theme-light .auth-box{background:linear-gradient(145deg,#fff,#f4f6f7);border-color:#d1dbe0;color:#1c2b32}
body.theme-light .card h2,body.theme-light .metric-card strong,body.theme-light .section-heading h2,body.theme-light .leaderboard-summary h3,body.theme-light .auth-box h2{color:#18262d}
body.theme-light .item,body.theme-light .quick-link,body.theme-light .staff-control-grid>div{background:#f1f4f5;border-color:#dce3e6}
body.theme-light input,body.theme-light textarea,body.theme-light select{background:#fff;color:#15242c;border-color:#c8d4d9}
body.theme-light label,body.theme-light .auth-box label{color:#42545c}
body.theme-light .dash-welcome{background:radial-gradient(circle at 100% 0%,#ff96541e,transparent 45%),linear-gradient(115deg,#fff,#f0f5f4);border-color:#f0c5a6}
body.theme-light .dash-rank-orb{background:linear-gradient(145deg,#fff7ef,#e9eeee);border-color:#e9c19d}
body.theme-light .dash-rank-orb strong{color:#a95029}body.theme-light .hero h1{color:#1b2a32}body.theme-light .hero p{color:#5b6b73}
@media(max-width:1120px){.arena-header{grid-template-columns:auto 1fr;gap:10px}.arena-nav{grid-column:1/-1;grid-row:2;justify-content:flex-start;flex-wrap:wrap;padding-top:8px;border-top:1px solid #ffffff10}.account-chip{grid-column:2;grid-row:1;justify-self:end}.grid>.card,.grid>.card:first-child,.grid>.card:nth-child(2){grid-column:span 6}.toolbar-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.leaderboard-toolbar{grid-template-columns:1fr}}
@media(max-width:760px){main{padding:10px 11px 50px}.arena-header{top:4px;grid-template-columns:auto 1fr;padding:9px;border-radius:16px}.brand .logo{width:36px;height:36px}.brand-copy strong{font-size:13px}.brand-copy small{font-size:7px}.arena-nav{gap:3px;overflow:visible}.arena-nav>button,.nav-more>button{padding:8px 9px;font-size:10px}.account-chip{font-size:9px;gap:5px}.account-chip button{padding:7px 8px}.hero{padding:26px 20px;border-radius:21px}.hero h1{font-size:clamp(34px,8vw,52px);letter-spacing:-1.4px}.dash-welcome{grid-template-columns:1fr}.dash-rank-orb{max-width:none}.dash-metrics,.staff-metric-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.dash-layout,.staff-split{grid-template-columns:1fr}.grid{gap:10px}.grid>.card,.grid>.card:first-child,.grid>.card:nth-child(2){grid-column:span 12}.card{padding:16px;border-radius:17px}.rank-path{grid-template-columns:repeat(6,minmax(0,1fr));row-gap:12px}.rank-step small{font-size:8px}.leaderboard-toolbar{padding:14px}.toolbar-filters{grid-template-columns:1fr 1fr}.podium-grid{grid-template-columns:1fr 1fr}.podium-card.podium-1{grid-column:1/-1;transform:none}.staff-tabs{top:125px}.staff-review-grid{grid-template-columns:1fr}.auth-layout{grid-template-columns:1fr;width:100%;margin:12px auto}.auth-pitch{padding:25px}.auth-pitch h1{font-size:44px}.auth-box{padding:21px}}
@media(max-width:520px){.arena-header{grid-template-columns:minmax(0,1fr) auto}.brand{gap:7px}.brand-copy small{letter-spacing:.8px}.account-chip{grid-column:2;grid-row:1;max-width:54vw}.account-chip .avatar{width:28px;height:28px;flex-basis:28px}.arena-nav{grid-column:1/-1;grid-row:2;display:flex;flex-wrap:nowrap;overflow-x:auto;max-width:100%;padding:8px 1px 1px;scrollbar-width:none}.arena-nav::-webkit-scrollbar{display:none}.arena-nav>button,.nav-more>button{font-size:9px;padding:8px 9px}.nav-more-menu{right:0;max-width:85vw}.hero:after{font-size:8px;right:12px;bottom:12px}.dash-metrics{gap:8px}.metric-card{padding:13px}.metric-card strong{font-size:22px}.dash-actions button{flex:1}.rank-path{grid-template-columns:repeat(4,minmax(0,1fr))}.toolbar-filters{grid-template-columns:1fr}.toolbar-filters button{width:100%}.leaderboard-surface{padding:12px}.podium-grid{grid-template-columns:1fr}.podium-card.podium-1{grid-column:auto}.staff-tabs{top:112px}.staff-control-grid{grid-template-columns:1fr}.staff-search-row{grid-template-columns:1fr}.profile-head{grid-template-columns:1fr;justify-items:start}.lb-row{grid-template-columns:28px minmax(0,1fr) auto;gap:8px;padding:10px}.lb-row .lb-stats{display:none}.lb-rank-pill{font-size:9px;padding:5px 7px}.lb-podium{grid-template-columns:1fr}}
@media(prefers-reduced-motion:reduce){*,*:before,*:after{scroll-behavior:auto!important;transition:none!important;animation-duration:.01ms!important;animation-iteration-count:1!important}.arena-back-top{transition:none}}
</style></head><body><main><header class="top hidden arena-header">
<a href="#" class="brand arena-brand" aria-label="GASMP Arena home" onclick="nav('home');return false"><span class="logo">G</span><span class="brand-copy"><strong>GASMP</strong><small>COMPETITIVE NETWORK</small></span></a>
<nav class="nav arena-nav" id="arenaNav">
<button data-p="home" class="active">Overview</button>
<button data-p="matches">Matches</button>
<button data-p="ranks">Leaderboard</button>
<button data-p="players">Players</button>
<button data-p="feed">Community</button>
<div class="nav-more" id="arenaNavMore"><button type="button" id="navMoreButton" aria-expanded="false" aria-haspopup="true">More <span>⌄</span></button>
<div class="nav-more-menu" id="navMoreMenu">
<button data-p="tools">LFG & clans</button><button data-p="meta">Meta & news</button><button data-p="store">Rank store</button><button data-p="friends">Friends</button><button data-p="shop">Points shop</button><button data-p="profile">Profile</button><button data-p="settings">Settings</button><button data-p="staff" id="staffnav" class="hidden">Staff operations</button>
</div></div></nav>
<div id="account" class="account-chip"></div>
</header>div id="app"><div class="auth-layout"><section class="auth-pitch"><span class="pill">GASMP COMPETITIVE ARENA</span><h1>Earn your place.<br><span style="color:#c6aaff">Own the arena.</span></h1><p class="muted">Build your player identity, challenge rivals and climb the competitive ladder.</p><div class="steps"><div class="step"><b>1</b><div><strong>Build your player identity</strong><p class="muted small">Set your Minecraft IGN and player details.</p></div></div><div class="step"><b>2</b><div><strong>Challenge another player</strong><p class="muted small">Create a PvP room and compete.</p></div></div><div class="step"><b>3</b><div><strong>Earn verified rewards</strong><p class="muted small">Staff reviews results before rank progress is awarded.</p></div></div></div></section><section class="auth-box"><h2>Welcome to GASMP</h2><p class="muted">Sign in or create your player account.</p><div class="auth-tabs"><button id="tabLogin" class="primary" type="button">Sign in</button><button id="tabRegister" type="button">Create account</button></div><div id="authform"></div></section></div></div><p class="muted small" style="text-align:center;padding:22px">GASMP Competitive Arena · Play fair. Respect everyone.</p><template id="auth-template"><div class="auth-layout"><section class="auth-pitch"><span class="pill">GASMP COMPETITIVE ARENA</span><h1>Earn your place.<br><span style="color:#c6aaff">Own the arena.</span></h1><p class="muted">Your next match starts here. Build your player identity, challenge rivals and climb the competitive ladder.</p><p>① Build your player identity</p><p>② Challenge another player</p><p>③ Earn verified rewards</p></section><section class="auth-box"><h2>Welcome to GASMP</h2><p class="muted">Sign in or create your player account.</p><div class="auth-tabs"><button id="tabLogin" class="primary" type="button">Sign in</button><button id="tabRegister" type="button">Create account</button></div><div id="authform"></div><p class="auth-foot">Age range and gender are private profile details. Keep your password private.</p></section></div></template></main><div id="arenaScrollProgress" class="arena-scroll-progress"></div><button id="arenaBackTop" class="arena-back-top" type="button" aria-label="Back to top">↑</button><div id="toast" class="toast hidden"></div><script>
const missingNode=new Proxy({
 value:"",innerHTML:"",textContent:"",dataset:{},files:[],checked:false,disabled:false,style:{},options:[],
 classList:{add(){},remove(){},toggle(){return false},contains(){return false}},
 addEventListener(){},scrollIntoView(){},focus(){},click(){},remove(){},append(){},setAttribute(){},removeAttribute(){},
 closest(){return null},querySelector(){return null},querySelectorAll(){return []},getContext(){return null}
},{get(target,key){if(key in target)return target[key];if(["addEventListener","scrollIntoView","focus","click","remove","append","setAttribute","removeAttribute"].includes(key))return ()=>{};return undefined;},set(){return true;}});
const $=s=>document.querySelector(s)||missingNode;
const has=s=>!!document.querySelector(s);const requestedPage=new URLSearchParams(location.search).get("page");let me=null,rank=null,tiers=[],pg="home";async function req(path,method="GET",data){
 let response;
 try{
  const headers={accept:"application/json"};
  const init={method,credentials:"same-origin",cache:"no-store",redirect:"error",headers};
  if(data!==undefined){headers["content-type"]="application/json";init.body=JSON.stringify(data);}
  response=await fetch("/api"+path,init);
 }catch(error){
  if(error?.name==="TypeError")throw new Error("Could not reach GASMP Arena. Check your connection and reload.");
  throw error;
 }
 const raw=await response.text();let payload;
 try{payload=raw?JSON.parse(raw):{};}
 catch{throw new Error("The server returned an invalid response"+(response.status?" (HTTP "+response.status+")":"")+". Try reloading the Arena.");}
 if(!response.ok)throw new Error((payload.error||"Request failed")+(payload.code?" ["+payload.code+"]":"")+" (HTTP "+response.status+")");
 return payload;
}function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}function say(t){$("#toast").textContent=t;$("#toast").classList.remove("hidden");setTimeout(()=>$("#toast").classList.add("hidden"),2400)}function nav(p){pg=p;document.querySelectorAll("[data-p]").forEach(x=>x.classList.toggle("active",x.dataset.p===p));const more=document.getElementById("arenaNavMore");const toggle=document.getElementById("navMoreButton");if(more)more.classList.remove("open");if(toggle)toggle.setAttribute("aria-expanded","false");render()}document.querySelectorAll("[data-p]").forEach(x=>x.onclick=()=>nav(x.dataset.p));async function init(options={}){
 const strict=options.strict===true;
 try{
  const session=await req("/me");
  me=session.user||null;rank=session.rank||null;
  if(!me){tiers=[];account();auth();return null;}
  try{tiers=(await req("/ranks")).ranks||[];}catch(error){tiers=[];console.warn("Rank list unavailable during sign-in",error);}
  account();
  if(!me.onboarding_complete){setupScreen();return me;}
  try{const settings=await req("/settings");applySettings(settings.settings);}catch(error){console.warn("Settings were not loaded",error);}
  if(requestedPage==="matches")nav("matches");else render();
  return me;
 }catch(error){
  if(strict)throw error;
  console.error("GASMP session initialization failed",error);
  if(!me){account();auth();}
  say(error.message||"Could not connect to GASMP Arena. Reload to retry.");
  return null;
 }
}function account(){$("#account").innerHTML=me?"<span class='avatar'>"+(me.avatar_url?"<img src='"+esc(me.avatar_url)+"' alt='Profile picture'>":esc((me.display_name||me.username||"?").slice(0,1).toUpperCase()))+"</span> @"+esc(me.username)+" <button onclick='logout()'>Sign out</button>":"";document.querySelector(".top").classList.toggle("hidden",!me||!me.onboarding_complete);$("#staffnav").classList.toggle("hidden",!["helper","moderator","admin","owner","developer"].includes(me?.role))}function hero(t,s){return "<section class='hero'><span class='pill'>GASMP COMPETITIVE ARENA</span><h1>"+t+"</h1><p class='muted'>"+s+"</p></section>"}function render(){if(!me){auth();return}if(pg==="home")home();if(pg==="ranks")board();if(pg==="players")playersPage();if(pg==="matches")matches();if(pg==="tools")toolsPage();if(pg==="meta")metaPage();if(pg==="store")storePage();if(pg==="feed")feed();if(pg==="friends")friends();if(pg==="shop")shop();if(pg==="settings")settingsPage();if(pg==="profile")profile();if(pg==="staff")staff()}function home(){
 const wins=Number(me.wins)||0,losses=Number(me.losses)||0,total=wins+losses,wr=total?Math.round(wins*1000/total)/10:0;
 const current=rank?.label||"UNRANKED",stars=Number(rank?.stars)||0,required=Number(rank?.stars_required)||10,progress=Math.min(100,Math.round(stars/Math.max(1,required)*100));
 $("#app").innerHTML=hero("The arena is yours to climb.","Compete, build your legacy, and prove your place in GASMP.")+
 "<section class='dash-welcome'><div><span class='eyebrow'>PLAYER COMMAND CENTER</span><h2>Welcome back, "+esc(me.display_name||me.username)+"</h2><p class='muted'>Your next win is one match away. Keep climbing.</p><div class='dash-actions'><button class='primary' data-page='matches' onclick='nav(this.dataset.page)'>⚔ Find a match</button><button data-page='ranks' onclick='nav(this.dataset.page)'>View leaderboard</button></div></div><div class='dash-rank-orb'><span class='orb-label'>CURRENT TIER</span><strong>"+esc(current)+"</strong><span>"+stars+" / "+required+" ★</span><div class='bar'><i style='width:"+progress+"%'></i></div><small>"+progress+"% to next promotion</small></div></section>"+
 "<section class='dash-metrics'><article class='metric-card'><span class='metric-icon'>◈</span><span class='metric-label'>MMR</span><strong>"+Number(me.mmr||1000).toLocaleString()+"</strong><small>Competitive rating</small></article><article class='metric-card'><span class='metric-icon'>★</span><span class='metric-label'>CAREER STARS</span><strong>"+Number(me.career_stars||0).toLocaleString()+"</strong><small>Lifetime progression</small></article><article class='metric-card'><span class='metric-icon'>◎</span><span class='metric-label'>WIN RATE</span><strong>"+wr+"%</strong><small>"+wins+" wins · "+losses+" losses</small></article><article class='metric-card'><span class='metric-icon'>✦</span><span class='metric-label'>GASMP POINTS</span><strong>"+Number(me.points||0).toLocaleString()+"</strong><small>Earned from verified activity</small></article></section>"+
 "<div class='dash-layout'><section class='card dash-main'><div class='section-heading'><div><span class='eyebrow'>YOUR PROGRESSION</span><h2>Rank journey</h2></div><button data-page='ranks' onclick='nav(this.dataset.page)'>All ranks ↗</button></div><div class='rank-path'>"+(tiers||[]).map((t,i)=>"<div class='rank-step "+(t.code===rank?.code?"current":"")+(Number(t.sort_order)<Number(rank?.sort_order)?" completed":"")+"' title='"+esc(t.label)+"'><span>"+(Number(t.sort_order)<Number(rank?.sort_order)?"✓":i+1)+"</span><small>"+esc(t.label)+"</small></div>").join("")+"</div><div class='progress-caption'><span>"+esc(current)+"</span><b>"+stars+" / "+required+" stars</b></div><div class='bar'><i style='width:"+progress+"%'></i></div><p class='muted small'>Verified ranked wins add stars. Promotions advance automatically when you reach the next milestone.</p></section>"+
 "<section class='card dash-side'><div class='section-heading'><div><span class='eyebrow'>QUICK ACTIONS</span><h2>Jump back in</h2></div></div><button class='quick-link' data-page='matches' onclick='nav(this.dataset.page)'><span>⚔</span><b>Play a ranked match</b><small>Challenge a rival and climb</small><i>↗</i></button><button class='quick-link' data-page='players' onclick='nav(this.dataset.page)'><span>⌕</span><b>Find players</b><small>Compare stats and discover teammates</small><i>↗</i></button><button class='quick-link' data-page='shop' onclick='nav(this.dataset.page)'><span>✦</span><b>Points shop</b><small>Spend your earned points</small><i>↗</i></button><button class='quick-link' data-page='profile' onclick='nav(this.dataset.page)'><span>◉</span><b>Edit your profile</b><small>Update your public identity</small><i>↗</i></button></section></div>"+
 "<div class='dash-layout'><section class='card'><div class='section-heading'><div><span class='eyebrow'>GLOBAL COMPETITION</span><h2>Leaderboard spotlight</h2></div><button data-page='ranks' onclick='nav(this.dataset.page)'>Full rankings ↗</button></div><div id='homeSpotlight' class='spotlight-list'><div class='skeleton-line'></div><div class='skeleton-line'></div><div class='skeleton-line'></div></div></section><section class='card'><div class='section-heading'><div><span class='eyebrow'>ARENA STATUS</span><h2>Play smart</h2></div><span class='status-dot'>SYSTEM LIVE</span></div><div class='notice-row'><span>01</span><div><b>Verified results only</b><small>Staff reviews match outcomes before rewards are granted.</small></div></div><div class='notice-row'><span>02</span><div><b>Fair-play progression</b><small>Never share accounts or manipulate match results.</small></div></div><div class='notice-row'><span>03</span><div><b>Community first</b><small>Respect other players and keep the arena competitive.</small></div></div></section></div>";
 loadHomeSpotlight();
}
async function loadHomeSpotlight(){
 try{
  const x=await req("/leaderboard?region=Global"),host=document.querySelector("#homeSpotlight");
  if(!host||pg!=="home")return;
  host.innerHTML=(x.players||[]).slice(0,5).map((p,i)=>"<div class='spotlight-row'><span class='spotlight-place'>"+(i+1).toString().padStart(2,"0")+"</span><span class='mini-avatar'>"+(p.avatar_url?"<img src='"+esc(p.avatar_url)+"' alt=''>":esc((p.display_name||p.username||"?").slice(0,1).toUpperCase()))+"</span><span class='spotlight-name'><b>"+esc(p.display_name||p.username)+"</b><small>@"+esc(p.username)+"</small></span><span class='spotlight-rank'>"+esc(p.rank||"UNRANKED")+"</span><b class='spotlight-mmr'>"+Number(p.mmr||0).toLocaleString()+"</b></div>").join("")||"<div class='lb-empty'>The leaderboard is waiting for its first competitors.</div>";
 }catch(e){const host=document.querySelector("#homeSpotlight");if(host)host.textContent="Leaderboard is temporarily unavailable.";}
}
let communityLobbyTicker=null;
async function matches(){
 if(communityLobbyTicker){clearInterval(communityLobbyTicker);communityLobbyTicker=null;}
 $("#app").innerHTML=hero("Find your people. Start the lobby.","Create public squads or invite-only rooms, set your player cap, and roll a random GASMP points bounty. Lobbies stay separate from ranked matches until a result is submitted and staff verifies it.")+
 "<section class='card'><div style='display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap'><div><span class='pill'>COMMUNITY MATCHMAKING</span><h2 style='margin:12px 0 4px'>Live lobbies</h2><p class='muted small'>Join open public rooms or private rooms you were invited to. Capacity and player lists update live.</p></div><button onclick='loadCommunityLobbies()'>↻ Refresh</button></div><div id='lobbyList' class='grid' style='margin-top:12px'><div class='card' style='grid-column:span 12'>Loading live lobbies…</div></div></section>"+
 "<div class='grid'><section class='card'><span class='pill'>CREATE A COMMUNITY LOBBY</span><h2 style='margin-top:12px'>Build your squad</h2><div class='form'><label>Lobby name<input id='lobbyTitle' maxlength='64' placeholder='Bedwars squad, Survival event…'></label><label>Game mode<input id='lobbyMode' maxlength='32' value='Classic'></label><label>Lobby description<textarea id='lobbyDescription' maxlength='280' rows='3' placeholder='Region, requirements, voice chat, rules…'></textarea></label><label>Maximum players<select id='lobbyCapacity'><option value='2'>2 players</option><option value='4'>4 players</option><option value='6'>6 players</option><option value='8' selected>8 players</option><option value='10'>10 players</option><option value='16'>16 players</option><option value='24'>24 players</option><option value='32'>32 players</option></select></label><label>Access<select id='lobbyAccess' onchange='toggleLobbyPrivacy()'><option value='PUBLIC'>Public — anyone can join</option><option value='PRIVATE'>Private — invite list only</option></select></label><div id='privateInviteWrap' class='hidden'><label>Invited GASMP usernames<input id='lobbyInvites' maxlength='480' placeholder='playerOne, playerTwo, playerThree'></label><p class='muted small'>Only these website accounts can join. Separate usernames with commas. Invites are checked against registered GASMP accounts.</p></div><div class='item' style='display:block'><b>🎲 Random reward roll</b><p class='muted small' style='margin:6px 0'>A random bounty of 25, 50, 75, 100 or 150 GASMP points is selected when the lobby is created. Staff must verify the completed match before any points are awarded.</p></div><button class='primary' onclick='createCommunityLobby()'>⚔ Create lobby & publish</button></div></section><section class='card'><span class='pill'>RANKED MATCHES</span><h2 style='margin-top:12px'>Verified 1v1 rooms</h2><p class='muted small'>The original ranked duel flow is unchanged. Verified wins can award stars, points and MMR.</p><div class='form'><label>Opponent username (required)<input id='opp' placeholder='GASMP username'></label><label>Mode<input id='mode' value='Classic'></label><label>Format<select id='fmt'><option>BO1</option><option>BO3</option><option>BO5</option></select></label><button class='primary' onclick='createRoom()'>Create ranked duel & notify staff</button></div></section><section class='card'><h2>Active ranked rooms</h2><div id='rooms'>Loading…</div></section><section class='card'><h2>Submit ranked result</h2><div class='form'><label>Room ID<input id='rid'></label><label>Winner username<input id='winner'></label><label>Duration seconds<input id='duration' type='number' value='180'></label><label>Winner kills / deaths<input id='wk' type='number' value='5'><input id='wd' type='number' value='2'></label><label>Loser kills / deaths<input id='lk' type='number' value='2'><input id='ld' type='number' value='5'></label><label>Winner class / character<input id='winnerClass'></label><label>Loser class / character<input id='loserClass'></label><label>Weapon / loadout<input id='weapon'></label><label>Winner accuracy %<input id='winnerAccuracy' type='number' min='0' max='100' value='0'></label><label>Loser accuracy %<input id='loserAccuracy' type='number' min='0' max='100' value='0'></label><label>Winner objective score %<input id='winnerObjective' type='number' min='0' max='100' value='0'></label><label>Loser objective score %<input id='loserObjective' type='number' min='0' max='100' value='0'></label><label>Notes<textarea id='notes'></textarea></label><button class='primary' onclick='submitResult()'>Submit ranked result for review</button><p class='muted small'>Image/video evidence upload requires R2 storage setup.</p></div></section></div>";
 await loadCommunityLobbies();
 communityLobbyTicker=setInterval(()=>{if(pg==="matches")loadCommunityLobbies()},20000);
 try{let x=await req("/matches");$("#rooms").innerHTML=x.matches.map(a=>"<div class='item'><span><b>"+esc(a.code)+"</b><br><span class='muted small'>"+esc(a.creator)+" · "+esc(a.mode)+" · "+esc(a.format)+"</span></span><button data-room='"+esc(a.id)+"' onclick='selectRankedRoom(this.dataset.room)'>Select</button><span class='pill'>"+esc(a.status)+"</span></div>").join("")||"No open ranked rooms."}catch(e){say(e.message)}
}
function selectRankedRoom(id){const field=$("#rid");if(field)field.value=id}function toggleLobbyPrivacy(){const el=$("#privateInviteWrap");if(el)el.classList.toggle("hidden",$("#lobbyAccess").value!=="PRIVATE")}
async function loadCommunityLobbies(){
 const host=$("#lobbyList");if(!host)return;
 try{
  const data=await req("/lobbies"),items=data.lobbies||[];
  if(!items.length){host.innerHTML="<div class='card' style='grid-column:span 12;text-align:center;padding:38px'><h3>No open lobbies yet</h3><p class='muted'>Create the first squad and invite the community.</p></div>";return}
  host.innerHTML=items.map(l=>{
   const players=Array.isArray(l.players)?l.players:[];
   const count=Number(l.player_count||players.length||0),max=Number(l.max_players||2),pct=Math.min(100,Math.round(100*count/max));
   const access=l.access==="PRIVATE"?"🔒 PRIVATE":"🌐 PUBLIC";
   const joined=!!l.joined,full=count>=max,hosted=!!l.is_host;
   let action=hosted?"<button disabled>HOST</button>":joined?"<button data-lobby='"+esc(l.id)+"' data-action='leave' onclick='lobbyAction(this.dataset.lobby,this.dataset.action)'>Leave lobby</button>":l.can_join?"<button class='primary' data-lobby='"+esc(l.id)+"' data-action='join' onclick='lobbyAction(this.dataset.lobby,this.dataset.action)'>Join lobby →</button>":full?"<button disabled>Lobby full</button>":l.access==="PRIVATE"?"<button disabled>Invite only</button>":"<button disabled>Unavailable</button>";
   const finish=hosted&&players.length>=2?"<button class='primary' data-lobby='"+esc(l.id)+"' onclick='finishLobby(this.dataset.lobby)'>🏆 Finish & submit winner</button>":"";
   const close=hosted?"<button data-lobby='"+esc(l.id)+"' data-action='close' onclick='lobbyAction(this.dataset.lobby,this.dataset.action)'>Close lobby</button>":"";
   return "<section class='card' style='grid-column:span 6;margin:0'><div style='display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap'><span class='pill'>"+access+"</span><span class='pill'>"+esc(l.code)+"</span></div><h3 style='font:700 21px Space Grotesk;margin:14px 0 5px'>"+esc(l.title)+"</h3><p class='muted small'>Hosted by <b>@"+esc(l.host)+"</b> · "+esc(l.mode)+"</p><p style='min-height:38px'>"+esc(l.description||"No extra details.")+"</p><div style='display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap'><b>👥 "+count+" / "+max+" players</b><b>🎁 "+Number(l.reward_points)+" GASMP points</b></div><div class='bar'><i style='width:"+pct+"%'></i></div><p class='muted small'>"+(players.length?players.map(n=>"@"+esc(n)).join(" · "):"No players joined yet")+"</p><p class='muted small'>Random reward is held for staff verification. Lobbies do not award ranked stars.</p><div style='display:flex;gap:8px;flex-wrap:wrap'>"+action+finish+close+"</div></section>"
  }).join("");
 }catch(e){host.innerHTML="<div class='card' style='grid-column:span 12'>Could not load lobbies: "+esc(e.message)+"</div>";}
}
async function createCommunityLobby(){
 const title=$("#lobbyTitle")?.value.trim()||"",access=$("#lobbyAccess")?.value||"PUBLIC",invited=($("#lobbyInvites")?.value||"").split(",").map(x=>x.trim()).filter(Boolean);
 if(title.length<3){say("Give your lobby a name (at least 3 characters).");return}
 if(access==="PRIVATE"&&!invited.length){say("Add at least one invited GASMP username.");return}
 try{const x=await req("/lobbies","POST",{title,mode:$("#lobbyMode").value,description:$("#lobbyDescription").value,max_players:Number($("#lobbyCapacity").value),access,invited_usernames:invited});say("Lobby "+x.code+" created · random bounty: "+x.reward_points+" points.");matches()}catch(e){say(e.message)}
}
async function finishLobby(id){
 const winner=prompt("Enter the GASMP website username of the winner:");
 if(!winner||!winner.trim())return;
 if(!confirm("Close this lobby and submit "+winner.trim()+" for the random points bounty? Staff approval is required before points are credited."))return;
 try{const x=await req("/lobbies/"+encodeURIComponent(id)+"/finish","POST",{winner_username:winner.trim()});say("Winner submitted · "+x.reward_points+" points pending staff approval.");await loadCommunityLobbies()}catch(e){say(e.message)}
}
async function lobbyAction(id,action){
 if(action==="close"&&!confirm("Close this lobby? No one else will be able to join."))return;
 try{const x=await req("/lobbies/"+encodeURIComponent(id)+"/"+action,"POST",{});say(action==="join"?"You joined the lobby.":action==="leave"?"You left the lobby.":"Lobby closed.");await loadCommunityLobbies()}catch(e){say(e.message)}
}
async function createRoom(){if(!me)return auth();try{let x=await req("/matches","POST",{opponent:$("#opp").value,mode:$("#mode").value,format:$("#fmt").value});say("Ranked room "+x.code+" created; staff notified.");matches()}catch(e){say(e.message)}}
async function submitResult(){try{await req("/matches/result","POST",{room_id:$("#rid").value,winner_username:$("#winner").value,duration_seconds:+$("#duration").value,winner_kills:+$("#wk").value,winner_deaths:+$("#wd").value,loser_kills:+$("#lk").value,loser_deaths:+$("#ld").value,winner_class:$("#winnerClass").value,loser_class:$("#loserClass").value,weapon:$("#weapon").value,winner_accuracy:+$("#winnerAccuracy").value,loser_accuracy:+$("#loserAccuracy").value,winner_objective:+$("#winnerObjective").value,loser_objective:+$("#loserObjective").value,notes:$("#notes").value});say("Ranked result sent to staff.");matches()}catch(e){say(e.message)}}async function feed(){$("#app").innerHTML=hero("Community","Share updates and celebrate the competition.")+"<div class='grid'><section class='card'><h2>New post</h2><textarea id='caption' rows='5' placeholder='Write something…'></textarea><button class='primary' onclick='post()'>Publish</button></section><section class='card'><h2>Latest posts</h2><div id='posts'>Loading…</div></section></div>";try{let x=await req("/feed");$("#posts").innerHTML=x.posts.map(p=>"<div class='item' style='display:block'><b>"+esc(p.display_name||p.username)+"</b><p class='post'>"+esc(p.caption)+"</p><button data-id='"+esc(p.id)+"' onclick='like(this.dataset.id)'>"+(p.liked?"♥":"♡")+" "+p.likes+"</button></div>").join("")||"No posts yet."}catch(e){say(e.message)}}async function post(){try{await req("/posts","POST",{caption:$("#caption").value});feed();say("Post published.")}catch(e){say(e.message)}}async function like(id){try{await req("/posts/"+id+"/like","POST",{});feed()}catch(e){say(e.message)}}function profile(){if(!me)return auth();$("#app").innerHTML=hero("Your profile","Your player identity and competitive presence.")+"<section class='card'><div class='profile-head'><div class='avatar' id='avatarPreview' style='width:96px;height:96px;flex-basis:96px'>"+(me.avatar_url?"<img src='"+esc(me.avatar_url)+"' alt='Profile picture'>":esc((me.display_name||me.username||"?").slice(0,1).toUpperCase()))+"</div><div><h2>"+esc(me.display_name||me.username)+"</h2><p class='muted'>@"+esc(me.username)+" · IGN "+esc(me.minecraft_name||"Not set")+"</p><label>Profile picture<input id='avatarFile' type='file' accept='image/png,image/jpeg,image/webp'></label><button class='primary' onclick='uploadAvatar()'>Save picture</button><p class='muted small'>PNG, JPG or WebP · max 240 KB</p></div></div><div class='form'><label>Display name<input id='display' value='"+esc(me.display_name||me.username)+"'></label><label>Bio<textarea id='bio'>"+esc(me.bio||"")+"</textarea></label><label>Discord change request<input id='discord' placeholder='New Discord username'></label><label>Region<select id='region'><option>Asia</option><option>Europe</option><option>North America</option><option>South America</option><option>India</option><option>Oceania</option><option>Africa</option></select></label><label>Main class / weapon<input id='mainClass' value='"+esc(me.main_class||"Unspecified")+"'></label><label>Player tag<input id='playerTag' maxlength='24' value='"+esc(me.player_tag||"")+"'></label><label>Server<input id='serverName' maxlength='40' value='"+esc(me.server_name||"GASMP")+"'></label><label>Accent color<input id='accent' type='color' value='"+esc(me.accent||"#8b5cf6")+"'></label><button class='primary' onclick='saveProfile()'>Save profile</button><p class='muted small'>Discord changes are sent to staff for approval. Age range and gender remain private.</p></div></section>";$("#region").value=me.region||"Asia"}async function uploadAvatar(){
 const input=$("#avatarFile"),file=input?.files?.[0];
 if(!file){say("Choose a picture first.");return;}
 if(!["image/png","image/jpeg","image/webp"].includes(file.type)||file.size>8*1024*1024){say("Choose a PNG, JPG or WebP image under 8 MB.");return;}
 const button=input.closest(".profile-head")?.querySelector("button");
 if(button){button.disabled=true;button.textContent="Saving picture…";}
 let source=null,objectUrl=null;
 try{
  if(typeof createImageBitmap==="function"){try{source=await createImageBitmap(file);}catch{}}
  if(!source){objectUrl=URL.createObjectURL(file);source=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error("This image could not be decoded. Try another PNG, JPG or WebP."));img.src=objectUrl;});}
  const sw=source.width||source.naturalWidth,sh=source.height||source.naturalHeight;
  if(!sw||!sh)throw new Error("The selected image has invalid dimensions.");
  let encoded="";
  for(const edge of [512,384,256]){
   const scale=Math.min(1,edge/Math.max(sw,sh)),canvas=document.createElement("canvas");
   canvas.width=Math.max(1,Math.round(sw*scale));canvas.height=Math.max(1,Math.round(sh*scale));
   const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw new Error("Your browser could not prepare the profile picture.");
   ctx.fillStyle="#151a2b";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(source,0,0,canvas.width,canvas.height);
   for(const mime of ["image/webp","image/jpeg"]){for(let quality=.9;quality>=.36;quality-=.09){const candidate=canvas.toDataURL(mime,quality);if(/^data:image\/(webp|jpeg);base64,/.test(candidate)&&candidate.length<=245000){encoded=candidate;break;}}if(encoded)break;}
   if(encoded)break;
  }
  if(!encoded)throw new Error("The picture is still too large after compression. Try a simpler or smaller image.");
  const result=await req("/avatar","POST",{data_url:encoded});me={...me,avatar_url:result.avatar_url||encoded};account();profile();say("Profile picture saved.");
 }catch(e){say(e.message||"Could not process that image.");}
 finally{if(source&&typeof source.close==="function")source.close();if(objectUrl)URL.revokeObjectURL(objectUrl);if(button){button.disabled=false;button.textContent="Save picture";}}
}
async function saveProfile(){try{let x=await req("/profile","PATCH",{display_name:$("#display").value,bio:$("#bio").value,discord_tag:$("#discord").value,region:$("#region").value,main_class:$("#mainClass").value,player_tag:$("#playerTag").value,server_name:$("#serverName").value,accent:$("#accent").value});me={...me,display_name:$("#display").value,bio:$("#bio").value,region:$("#region").value,main_class:$("#mainClass").value,player_tag:$("#playerTag").value,server_name:$("#serverName").value,accent:$("#accent").value};account();profile();say(x.discord_change_requested?"Profile saved; Discord change sent to staff.":"Profile saved.")}catch(e){say(e.message)}}let selectedStaffUser=null;
function staffTab(name){
 document.querySelectorAll("[data-staff-panel]").forEach(el=>el.classList.toggle("hidden",el.dataset.staffPanel!==name));
 document.querySelectorAll("[data-staff-tab]").forEach(el=>el.classList.toggle("active",el.dataset.staffTab===name));
}
async function staff(){
 const rankOptions=(tiers||[]).map(t=>"<option value='"+esc(t.code)+"'>"+esc(t.label)+"</option>").join("");
 const canManage=["owner","admin","developer"].includes(me.role);
 const management=canManage?"<div class='staff-user-tools'><div class='staff-search-row'><input id='staffUserSearch' placeholder='Search username, display name or Minecraft IGN' maxlength='48'><button class='primary' onclick='searchManagedUsers()'>Search players</button></div><div id='staffUserResults' class='staff-results'>Search for a player to manage their account.</div><section id='staffUserControls' class='staff-selected hidden'><div class='staff-selected-head'><div><span class='eyebrow'>SELECTED PLAYER</span><h3 id='staffTargetName'>Player</h3><p id='staffTargetStats' class='muted small'></p></div><span class='pill'>MANAGEMENT</span></div><div class='staff-control-grid'><div><label>Competitive rank<select id='staffTier'>"+rankOptions+"</select></label><button class='primary' onclick='grantManagedRank()'>Apply rank</button></div><div><label>Grant stars<input id='staffStarAmount' type='number' min='1' max='10000' value='1'></label><button class='primary' onclick='grantManagedStars()'>Grant stars</button></div><div><label>Points adjustment (+ / -)<input id='staffPointDelta' type='number' min='-100000' max='100000' value='100'></label><button onclick='adjustManagedPoints()'>Apply points</button></div><div><label>Set MMR<input id='staffMmrInput' type='number' min='0' max='5000' value='1000'></label><button onclick='setManagedMmr()'>Set MMR</button></div><div><label>Profile visibility<select id='staffVisibility'><option value='PUBLIC'>Public</option><option value='PRIVATE'>Private</option></select></label><button onclick='setManagedVisibility()'>Update visibility</button></div><div><label>Username<input id='staffUsernameInput' maxlength='24' autocomplete='off'></label><label>Email<input id='staffEmailInput' type='email' maxlength='160' autocomplete='off'></label><button class='primary' onclick='saveManagedAccount()'>Save account details</button></div><div><label>Account access</label><p id='staffAccountStatus' class='muted small'>ACTIVE</p><button id='staffStatusButton' class='danger-btn' onclick='toggleManagedStatus()'>Suspend account</button></div>"+(me.role==="owner"?"<div class='danger-zone'><label>Permanent account action</label><button class='danger-btn' onclick='deleteManagedUser()'>Delete player account</button><small>This permanently removes the player's account and linked records. Owner accounts are protected.</small></div>":"")+"</div></section></div>":"<p class='muted'>Player management is limited to Owner, Admin and Developer roles.</p>";
 $("#app").innerHTML=hero("Staff operations center.","Review competitive activity, moderate the community, manage players and maintain the Arena.")+
 "<section class='staff-overview' data-staff-panel='overview'><div class='staff-metric-grid' id='staffMetricGrid'><div class='metric-card'><span class='metric-label'>PLAYERS</span><strong>—</strong></div><div class='metric-card'><span class='metric-label'>MATCHES VERIFIED</span><strong>—</strong></div><div class='metric-card'><span class='metric-label'>PENDING REVIEWS</span><strong>—</strong></div><div class='metric-card'><span class='metric-label'>OPEN REPORTS</span><strong>—</strong></div></div><div class='staff-split'><section class='card'><div class='section-heading'><div><span class='eyebrow'>ACTION CENTER</span><h2>Needs attention</h2></div><button data-staff-tab='reviews' onclick='staffTab(this.dataset.staffTab)'>Open queue ↗</button></div><div id='staffAttention' class='attention-list'>Loading staff activity…</div></section><section class='card'><div class='section-heading'><div><span class='eyebrow'>RECENT ADMIN ACTIONS</span><h2>Audit trail</h2></div><button data-staff-tab='operations' onclick='staffTab(this.dataset.staffTab)'>Operations ↗</button></div><div id='staffAuditLog'>Loading audit log…</div></section></div></section>"+
 "<nav class='staff-tabs'><button class='active' data-staff-tab='overview' onclick='staffTab(this.dataset.staffTab)'>Overview</button><button data-staff-tab='reviews' onclick='staffTab(this.dataset.staffTab)'>Review queues</button>"+(canManage?"<button data-staff-tab='players' onclick='staffTab(this.dataset.staffTab)'>Player management</button>":"")+"<button data-staff-tab='economy' onclick='staffTab(this.dataset.staffTab)'>Economy & store</button><button data-staff-tab='operations' onclick='staffTab(this.dataset.staffTab)'>Operations</button></nav>"+
 "<section class='staff-panel hidden' data-staff-panel='reviews'><div class='section-heading'><div><span class='eyebrow'>VERIFICATION CENTER</span><h2>Review queues</h2></div><button onclick='staff()'>↻ Refresh queues</button></div><div class='staff-review-grid'><section class='card'><h3>Ranked match results</h3><div id='queue'>Loading…</div></section><section class='card'><h3>Community lobby rewards</h3><p class='muted small'>Approve only after checking the reported winner. Approved rewards are paid once.</p><div id='lobbyRewards'>Loading…</div></section><section class='card'><h3>Account change requests</h3><div id='accountq'>Loading…</div></section><section class='card'><h3>Player reports</h3><div id='reports'>Loading…</div></section><section class='card'><h3>Shop orders</h3><div id='shopqueue'>Loading…</div></section><section class='card'><h3>Creator verification</h3><div id='creatorQueue'>Loading…</div></section><section class='card'><h3>Premium rank orders</h3><div id='rankOrderQueue'>Loading…</div></section></div></section>"+
 (canManage?"<section class='staff-panel hidden' data-staff-panel='players'><div class='section-heading'><div><span class='eyebrow'>ACCOUNT CONTROL</span><h2>Player management</h2></div><span class='pill'>OWNER · ADMIN · DEVELOPER</span></div>"+management+"</section>":"")+
 "<section class='staff-panel hidden' data-staff-panel='economy'><div class='staff-review-grid'><section class='card'><span class='eyebrow'>IN-GAME CATALOGUE</span><h2>Create points-shop item</h2><div class='form'><label>Item name<input id='shopName' maxlength='80'></label><label>Description<textarea id='shopDesc' maxlength='500'></textarea></label><label>Category<input id='shopCategory' value='In-game' maxlength='40'></label><label>Price in points<input id='shopPrice' type='number' min='0' value='100'></label><label>Stock (blank = unlimited)<input id='shopStock' type='number' min='0'></label><button class='primary' onclick='addShopItem()'>Publish shop item</button></div></section><section class='card'><span class='eyebrow'>PREMIUM RANK STORE</span><h2>Create premium rank product</h2><div class='form'><label>Name<input id='rankProductName'></label><label>Code<input id='rankProductCode'></label><label>Price in cents<input id='rankProductPrice' type='number' min='0'></label><label>Currency<input id='rankProductCurrency' value='USD' maxlength='3'></label><label>Perks (one per line)<textarea id='rankProductPerks'></textarea></label><label>Limited until (optional)<input id='rankProductUntil' placeholder='2027-01-01T00:00:00Z'></label><button class='primary' onclick='addRankProduct()'>Publish premium product</button></div></section></div></section>"+
 "<section class='staff-panel hidden' data-staff-panel='operations'><div class='staff-review-grid'><section class='card'><span class='eyebrow'>SEASON MANAGEMENT</span><h2>Season operations</h2><p class='muted small'>Rollover archives placements, drops each player by 3–6 tiers and clears current stars. This cannot be undone.</p>"+(["owner","admin"].includes(me.role)?"<button class='danger-btn' onclick='rolloverSeason()'>Start next season</button>":"<span class='muted small'>Owner/Admin only</span>")+"</section><section class='card'><span class='eyebrow'>AUDIT & HEALTH</span><h2>Platform controls</h2><p class='muted small'>Review changes made by staff, refresh pending queues and monitor platform totals from the overview.</p><button onclick='staff()'>Refresh all staff data</button></section></div></section>";
 staffTab("overview");
 try{
  const [q,overview,audit]=await Promise.all([req("/staff/queue"),req("/staff/overview"),req("/staff/audit")]);
  if(pg!=="staff")return;
  const m=overview.metrics||{};
  $("#staffMetricGrid").innerHTML=[["PLAYERS",m.players],["MATCHES VERIFIED",m.verified_matches],["PENDING REVIEWS",Number(m.pending_matches||0)+Number(m.pending_lobby_rewards||0)],["OPEN REPORTS",m.open_reports]].map(x=>"<article class='metric-card'><span class='metric-label'>"+x[0]+"</span><strong>"+Number(x[1]||0).toLocaleString()+"</strong></article>").join("");
  const attention=[["Ranked matches",m.pending_matches],["Lobby rewards",m.pending_lobby_rewards],["Reports",m.open_reports],["Shop orders",m.open_shop_orders],["Creators",m.creators_to_verify]];
  $("#staffAttention").innerHTML=attention.map(x=>"<button class='attention-row' data-staff-tab='reviews' onclick='staffTab(this.dataset.staffTab)'><span><b>"+x[0]+"</b><small>Pending items</small></span><strong>"+Number(x[1]||0)+"</strong><i>↗</i></button>").join("");
  $("#staffAuditLog").innerHTML=(audit.events||[]).slice(0,8).map(a=>"<div class='audit-row'><b>"+esc(String(a.action||"").replaceAll("_"," "))+"</b><small>"+(a.actor?"@"+esc(a.actor):"System")+" · "+esc(a.detail||"")+"</small><time>"+esc(a.created_at||"")+"</time></div>").join("")||"<p class='muted small'>No recorded staff actions yet.</p>";
  $("#queue").innerHTML=(q.matches||[]).map(x=>"<div class='queue-row'><div><b>"+esc(x.code)+"</b><small>Winner ID "+esc(x.winner_id)+"</small></div><span class='queue-status'>PENDING</span><div class='queue-actions'><button class='primary' data-id='"+esc(x.id)+"' data-action='approve' onclick='review(this.dataset.id,this.dataset.action)'>Approve</button><button data-id='"+esc(x.id)+"' data-action='reject' onclick='review(this.dataset.id,this.dataset.action)'>Reject</button></div></div>").join("")||"<p class='muted small'>No pending ranked results.</p>";
  $("#lobbyRewards").innerHTML=(q.lobby_rewards||[]).map(x=>"<div class='queue-row'><div><b>"+esc(x.title||x.code)+"</b><small>Host @"+esc(x.host)+" · Winner @"+esc(x.winner)+" · "+Number(x.reward_points)+" pts</small></div><span class='queue-status'>PENDING</span><div class='queue-actions'><button class='primary' data-id='"+esc(x.id)+"' data-action='approve' onclick='reviewLobbyReward(this.dataset.id,this.dataset.action)'>Approve & pay</button><button data-id='"+esc(x.id)+"' data-action='reject' onclick='reviewLobbyReward(this.dataset.id,this.dataset.action)'>Reject</button></div></div>").join("")||"<p class='muted small'>No pending lobby rewards.</p>";
  $("#accountq").innerHTML=(q.account_requests||[]).map(x=>"<div class='queue-row'><div><b>@"+esc(x.username)+"</b><small>"+esc(x.field)+" → "+esc(x.new_value)+"</small></div><div class='queue-actions'><button class='primary' data-id='"+esc(x.id)+"' data-action='approve' onclick='reviewAccount(this.dataset.id,this.dataset.action)'>Approve</button><button data-id='"+esc(x.id)+"' data-action='reject' onclick='reviewAccount(this.dataset.id,this.dataset.action)'>Reject</button></div></div>").join("")||"<p class='muted small'>No account changes waiting.</p>";
  $("#reports").innerHTML=(q.reports||[]).map(x=>"<div class='queue-row'><div><b>"+esc(x.target_type)+" · "+esc(x.reason)+"</b><small>"+esc(x.details||"")+"</small></div><div class='queue-actions'><button data-id='"+esc(x.id)+"' onclick='resolveReport(this.dataset.id)'>Resolve</button></div></div>").join("")||"<p class='muted small'>No open reports.</p>";
  $("#shopqueue").innerHTML=(q.shop_orders||[]).map(x=>"<div class='queue-row'><div><b>"+esc(x.item_name)+" × "+x.quantity+"</b><small>@"+esc(x.username)+" · "+x.total_points+" pts · "+esc(x.minecraft_name||"No IGN")+"</small></div><span class='queue-status'>"+esc(x.status)+"</span><div class='queue-actions'>"+(x.status==="pending"?"<button class='primary' data-id='"+esc(x.id)+"' data-action='approve' onclick='reviewShop(this.dataset.id,this.dataset.action)'>Approve</button>":"")+(x.status==="approved"?"<button class='primary' data-id='"+esc(x.id)+"' data-action='fulfill' onclick='reviewShop(this.dataset.id,this.dataset.action)'>Fulfill</button>":"")+"<button data-id='"+esc(x.id)+"' data-action='reject' onclick='reviewShop(this.dataset.id,this.dataset.action)'>Reject/refund</button></div></div>").join("")||"<p class='muted small'>No pending shop orders.</p>";
  $("#creatorQueue").innerHTML=(q.creators||[]).map(x=>"<div class='queue-row'><div><b>@"+esc(x.username)+"</b><small>"+esc(x.platform)+" · "+esc(x.channel_url)+"</small></div><button data-id='"+esc(x.user_id)+"' onclick='verifyCreator(this.dataset.id)'>Verify</button></div>").join("")||"<p class='muted small'>No creators awaiting verification.</p>";
  $("#rankOrderQueue").innerHTML=(q.rank_orders||[]).map(x=>"<div class='queue-row'><div><b>"+esc(x.product)+"</b><small>Buyer @"+esc(x.buyer)+" · IGN "+esc(x.target_ign)+" · "+esc(x.status)+"</small></div><div class='queue-actions'><button data-id='"+esc(x.id)+"' data-action='approve' onclick='rankOrderAction(this.dataset.id,this.dataset.action)'>Mark paid</button><button data-id='"+esc(x.id)+"' data-action='fulfill' onclick='rankOrderAction(this.dataset.id,this.dataset.action)'>Fulfill</button><button data-id='"+esc(x.id)+"' data-action='reject' onclick='rankOrderAction(this.dataset.id,this.dataset.action)'>Reject</button></div></div>").join("")||"<p class='muted small'>No premium rank orders.</p>";
 }catch(e){if(pg==="staff")say(e.message);}
}
async function searchManagedUsers(){
 if(pg!=="staff"||!document.querySelector("#staffUserResults"))return;
 const query=$("#staffUserSearch").value.trim()||"";
 if(query.length<2){say("Enter at least 2 characters to search.");return;}
 const previouslySelected=selectedStaffUser?.id||"";
 try{
  const x=await req("/staff/users/search?q="+encodeURIComponent(query));
  if(pg!=="staff"||!document.querySelector("#staffUserResults"))return;
  $("#staffUserResults").innerHTML=(x.users||[]).map(p=>"<div class='item'><span style='display:flex;align-items:center;gap:10px'>"+(p.avatar_url?"<span class='avatar' style='width:32px;height:32px;flex-basis:32px'><img src='"+esc(p.avatar_url)+"' alt=''></span>":"")+"<span><b>"+esc(p.display_name||p.username)+"</b><br><span class='muted small'>@"+esc(p.username)+" · "+esc(p.rank||"Unranked")+" · "+Number(p.stars||0)+" ★ · "+Number(p.career_stars||0)+" career stars · "+Number(p.points||0)+" pts · "+Number(p.mmr||1000)+" MMR · "+esc(p.role)+"</span></span></span><button data-id='"+esc(p.id)+"' data-username='"+esc(p.username)+"' data-email='"+esc(p.email||"")+"' data-status='"+esc(p.account_status||"ACTIVE")+"' data-rank='"+esc(p.rank_code||"UNRANKED")+"' data-stars='"+Number(p.stars||0)+"' data-career='"+Number(p.career_stars||0)+"' data-points='"+Number(p.points||0)+"' data-mmr='"+Number(p.mmr||1000)+"' data-visibility='"+esc(p.visibility||"PUBLIC")+"' onclick='selectManagedUser(this)'>Manage</button></div>").join("")||"<p class='muted small'>No matching players.</p>";
  if(previouslySelected){const selected=[...document.querySelectorAll("#staffUserResults button[data-id]")].find(el=>el.dataset.id===previouslySelected);if(selected)selectManagedUser(selected);}
 }catch(e){if(pg==="staff")say(e.message)}
}
function selectManagedUser(button){
 selectedStaffUser={id:button.dataset.id,username:button.dataset.username,email:button.dataset.email||"",status:button.dataset.status||"ACTIVE"};
 $("#staffTargetName").textContent="@"+selectedStaffUser.username;$("#staffUsernameInput").value=selectedStaffUser.username;$("#staffEmailInput").value=selectedStaffUser.email;$("#staffAccountStatus").textContent=selectedStaffUser.status;$("#staffStatusButton").textContent=selectedStaffUser.status==="SUSPENDED"?"Restore account":"Suspend account";
 $("#staffTargetStats").textContent="Rank "+(button.dataset.rank||"UNRANKED")+" · "+(button.dataset.stars||"0")+" stars · "+(button.dataset.career||"0")+" career stars · "+(button.dataset.points||"0")+" points · "+(button.dataset.mmr||"1000")+" MMR";
 $("#staffTier").value=button.dataset.rank||"UNRANKED";
 $("#staffPointDelta").value=100;$("#staffMmrInput").value=button.dataset.mmr||1000;$("#staffVisibility").value=button.dataset.visibility||"PUBLIC";
 $("#staffUserControls").classList.remove("hidden");
}


async function saveManagedAccount(){
 if(!selectedStaffUser)return;
 const username=$("#staffUsernameInput").value.trim(),email=$("#staffEmailInput").value.trim();
 if(!/^[A-Za-z0-9_]{3,24}$/.test(username)){say("Username must be 3–24 letters, numbers or underscores.");return;}
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){say("Enter a valid email address.");return;}
 try{const x=await req("/staff/users/"+encodeURIComponent(selectedStaffUser.id)+"/account","POST",{username,email});say("Account details updated for @"+x.username+".");await searchManagedUsers();}
 catch(e){say(e.message)}
}
async function toggleManagedStatus(){
 if(!selectedStaffUser)return;
 const suspend=selectedStaffUser.status!=="SUSPENDED";
 const reason=suspend?(prompt("Reason for suspension (optional):","")||""):"";
 if(suspend&&!confirm("Suspend @"+selectedStaffUser.username+"? Their active sessions will be revoked."))return;
 if(!suspend&&!confirm("Restore @"+selectedStaffUser.username+"?"))return;
 try{const x=await req("/staff/users/"+encodeURIComponent(selectedStaffUser.id)+"/status","POST",{suspended:suspend,reason});say("@"+x.username+" account "+(suspend?"suspended.":"restored."));await searchManagedUsers();}
 catch(e){say(e.message)}
}

async function adjustManagedPoints(){
 if(!selectedStaffUser)return;
 const delta=Number($("#staffPointDelta").value);
 if(!Number.isInteger(delta)||delta===0||Math.abs(delta)>100000){say("Enter a non-zero adjustment up to 100,000.");return;}
 try{const x=await req("/staff/users/"+encodeURIComponent(selectedStaffUser.id)+"/points","POST",{delta});say("@"+x.username+" now has "+x.points+" points.");await searchManagedUsers();}
 catch(e){say(e.message)}
}
async function setManagedMmr(){
 if(!selectedStaffUser)return;
 const mmr=Number($("#staffMmrInput").value);
 if(!Number.isInteger(mmr)||mmr<0||mmr>5000){say("MMR must be between 0 and 5,000.");return;}
 try{const x=await req("/staff/users/"+encodeURIComponent(selectedStaffUser.id)+"/mmr","POST",{mmr});say("@"+x.username+" MMR set to "+x.mmr+".");await searchManagedUsers();}
 catch(e){say(e.message)}
}
async function setManagedVisibility(){
 if(!selectedStaffUser)return;
 try{const x=await req("/staff/users/"+encodeURIComponent(selectedStaffUser.id)+"/visibility","POST",{visibility:$("#staffVisibility").value});say("@"+x.username+" profile set to "+x.visibility+".");await searchManagedUsers();}
 catch(e){say(e.message)}
}
async function grantManagedRank(){
 if(!selectedStaffUser)return;
 try{
  const x=await req("/staff/users/"+encodeURIComponent(selectedStaffUser.id)+"/rank","POST",{tier_code:$("#staffTier").value});
  say("@"+x.username+" is now "+x.rank+".");await searchManagedUsers();
 }catch(e){say(e.message)}
}
async function grantManagedStars(){
 if(!selectedStaffUser)return;
 const amount=Number($("#staffStarAmount").value);
 if(!Number.isInteger(amount)||amount<1||amount>10000){say("Enter 1–10,000 stars.");return;}
 try{
  const x=await req("/staff/users/"+encodeURIComponent(selectedStaffUser.id)+"/stars","POST",{stars:amount});
  say("Granted "+x.granted+" stars to @"+x.username+" · "+x.rank+" "+x.stars+" ★.");await searchManagedUsers();
 }catch(e){say(e.message)}
}
async function deleteManagedUser(){
 if(!selectedStaffUser)return;
 const username=selectedStaffUser.username;
 const confirmation=prompt("This permanently deletes @"+username+" and their player data. Type the exact username to confirm.");
 if(confirmation===null)return;
 try{
  await req("/staff/users/"+encodeURIComponent(selectedStaffUser.id),"DELETE",{confirm_username:confirmation});
  selectedStaffUser=null;$("#staffUserControls").classList.add("hidden");say("@"+username+" was deleted.");await searchManagedUsers();
 }catch(e){say(e.message)}
}
async function reviewLobbyReward(id,action){
 const note=prompt("Staff note (optional):","")||"";
 const verb=action==="approve"?"approve and pay this bounty":"reject this bounty";
 if(!confirm("Are you sure you want to "+verb+"?"))return;
 try{const x=await req("/staff/lobby-rewards/"+encodeURIComponent(id)+"/"+action,"POST",{note});say(action==="approve"?"Bounty approved · "+x.reward_points+" points paid.":"Bounty rejected.");staff()}catch(e){say(e.message)}
}
async function verifyCreator(id){try{await req("/staff/creators/"+id+"/verify","POST",{});say("Creator verified.");staff()}catch(e){say(e.message)}}
async function rankOrderAction(id,action){let note=prompt("Staff note","")||"";try{await req("/staff/store/orders/"+id+"/"+action,"POST",{note});say("Rank order "+action+"d.");staff()}catch(e){say(e.message)}}
async function addRankProduct(){try{await req("/staff/store/products","POST",{name:$("#rankProductName").value,code:$("#rankProductCode").value,price_cents:Number($("#rankProductPrice").value),currency:$("#rankProductCurrency").value,perks:$("#rankProductPerks").value.split("\n").map(x=>x.trim()).filter(Boolean),limited_until:$("#rankProductUntil").value});say("Rank product published.");staff()}catch(e){say(e.message)}}
async function review(id,a){try{let x=await req("/staff/results/"+id+"/"+a,"POST",{});say(a+"d. "+(x.stars||0)+" stars awarded.");staff()}catch(e){say(e.message)}}async function reviewAccount(id,a){try{await req("/staff/account-requests/"+id+"/"+a,"POST",{});say("Account request "+a+"d.");staff()}catch(e){say(e.message)}}async function resolveReport(id){try{await req("/staff/reports/"+id+"/resolve","POST",{});say("Report resolved.");staff()}catch(e){say(e.message)}}async function board(){
 if(rankTickerTimer){clearInterval(rankTickerTimer);rankTickerTimer=null;}
 $("#app").innerHTML=hero("The competitive ladder.","Track the strongest players, compare regional standings, and see who is moving up.")+
 "<section class='leaderboard-toolbar'><div class='toolbar-title'><span class='eyebrow'>LIVE ARENA RANKINGS</span><h2>Global leaderboard</h2><p class='muted small'>Ranked by MMR, with rank progression and match performance.</p></div><div class='toolbar-filters'><label>Region<select id='lbRegion' onchange='loadBoard()'><option>Global</option><option>Asia</option><option>Europe</option><option>North America</option><option>South America</option><option>India</option><option>Oceania</option><option>Africa</option></select></label><label>Game mode<input id='lbMode' placeholder='All modes' oninput='debouncedBoard()'></label><label>Class / weapon<input id='lbClass' placeholder='All classes' oninput='debouncedBoard()'></label><label>Server<input id='lbServer' placeholder='All servers' oninput='debouncedBoard()'></label><button onclick='resetBoardFilters()'>Reset</button></div></section>"+
 "<section class='leaderboard-surface'><div id='board'><div class='lb-loading'>Loading competitors…</div></div></section>"+
 "<div class='rank-insights'><section class='card'><div class='section-heading'><div><span class='eyebrow'>PLAYER DISTRIBUTION</span><h2>Rank distribution</h2></div></div><div id='rankDistribution'></div></section><section class='card'><div class='section-heading'><div><span class='eyebrow'>RECENT MILESTONES</span><h2>Promotions feed</h2></div></div><div id='rankTicker'></div></section><section class='card'><div class='section-heading'><div><span class='eyebrow'>PAST COMPETITIONS</span><h2>Season archive</h2></div></div><select id='seasonArchive' onchange='loadArchive()'></select><div id='archiveRows'></div></section></div>";
 await loadBoard();await loadRankExtras();
 rankTickerTimer=setInterval(()=>{if(pg==="ranks")loadRankExtras();},45000);
}
let rankTickerTimer=null,boardTimer=null;
function debouncedBoard(){clearTimeout(boardTimer);boardTimer=setTimeout(loadBoard,300);}
function resetBoardFilters(){["#lbRegion","#lbMode","#lbClass","#lbServer"].forEach((sel,i)=>{const el=document.querySelector(sel);if(el)el.value=i===0?"Global":"";});loadBoard();}
async function loadBoard(){
 try{
  const region=$("#lbRegion").value||"Global",mode=$("#lbMode").value.trim(),cls=$("#lbClass").value.trim(),server=$("#lbServer").value.trim();
  const x=await req("/leaderboard?region="+encodeURIComponent(region)+(mode?"&mode="+encodeURIComponent(mode):"")+(cls?"&class="+encodeURIComponent(cls):"")+(server?"&server="+encodeURIComponent(server):""));
  const host=document.querySelector("#board");if(!host||pg!=="ranks")return;
  const ps=x.players||[],avatar=p=>p.avatar_url?"<img src='"+esc(p.avatar_url)+"' alt='' loading='lazy'>":esc((p.display_name||p.username||"?").slice(0,1).toUpperCase());
  if(!ps.length){host.innerHTML="<div class='lb-empty'><strong>No players match those filters.</strong><p>Clear a filter or choose another region.</p></div>";return;}
  const top=ps.slice(0,3),rest=ps.slice(3);
  const podium=top.map((p,i)=>"<article class='podium-card podium-"+(i+1)+"'><div class='podium-crown'>"+(i===0?"♛":i===1?"Ⅱ":"Ⅲ")+"</div><div class='podium-avatar'>"+avatar(p)+"</div><span class='podium-place'>#"+(i+1)+" "+(i===0?"CHAMPION":i===1?"RUNNER UP":"THIRD PLACE")+"</span><button class='player-link' data-username='"+esc(p.username)+"' onclick='openPlayer(this.dataset.username)'>"+esc(p.display_name||p.username)+"</button><small class='muted'>@"+esc(p.username)+" · "+esc(p.region||"Global")+"</small><span class='podium-tier'>"+esc(p.rank||"UNRANKED")+"</span><strong class='podium-mmr'>"+Number(p.mmr||0).toLocaleString()+" <small>MMR</small></strong><div class='podium-meta'><span>"+Number(p.stars||0)+"/"+Number(p.stars_required||10)+" ★</span><span>"+Number(p.win_rate||0)+"% WR</span></div><div class='bar'><i style='width:"+Math.min(100,100*Number(p.stars||0)/Math.max(1,Number(p.stars_required||10)))+"%'></i></div></article>").join("");
  let table="<div class='lb-table-wrap'><table class='lb-table'><thead><tr><th>RANK</th><th>PLAYER</th><th>COMPETITIVE TIER</th><th>MMR</th><th>RECORD</th><th>WIN RATE</th><th>CAREER STARS</th><th></th></tr></thead><tbody>";
  table+=rest.map((p,i)=>"<tr><td><span class='table-position'>#"+(i+4)+"</span></td><td><div class='table-player'><span class='table-avatar'>"+avatar(p)+"</span><span><button class='player-link' data-username='"+esc(p.username)+"' onclick='openPlayer(this.dataset.username)'>"+esc(p.display_name||p.username)+"</button><small>@"+esc(p.username)+"</small></span></div></td><td><span class='rank-chip'>"+esc(p.rank||"UNRANKED")+" · "+Number(p.stars||0)+"/"+Number(p.stars_required||10)+" ★</span></td><td><b class='mono'>"+Number(p.mmr||0).toLocaleString()+"</b></td><td>"+Number(p.wins||0)+"W / "+Number(p.losses||0)+"L</td><td><b>"+Number(p.win_rate||0)+"%</b></td><td>"+Number(p.career_stars||0).toLocaleString()+" ★</td><td><button class='table-view' data-username='"+esc(p.username)+"' onclick='openPlayer(this.dataset.username)'>View</button></td></tr>").join("");
  table+="</tbody></table></div>";
  host.innerHTML="<div class='leaderboard-summary'><div><span class='eyebrow'>TOP COMPETITORS</span><h3>"+esc(region)+" <span class='muted'>/ "+ps.length+" players</span></h3></div><div class='leaderboard-updated'><span class='status-dot'>LIVE</span> Current standings</div></div><div class='podium-grid'>"+podium+"</div>"+(rest.length?table:"<div class='lb-empty'>The podium is set. More competitors will appear here as the Arena grows.</div>");
 }catch(e){if(document.querySelector("#board")&&pg==="ranks")say(e.message);}
}
async function loadRankExtras(){
 try{
  const [d,p,seasons]=await Promise.all([req("/rank-distribution"),req("/promotions"),req("/seasons")]);
  if(pg!=="ranks"||!document.querySelector("#rankDistribution"))return;
  $("#rankDistribution").innerHTML=d.tiers.map(t=>"<div class='distribution-row'><span>"+esc(t.label)+"</span><b>"+t.percentage+"% <small>"+t.players+" players</small></b></div><div class='bar'><i style='width:"+t.percentage+"%'></i></div>").join("");
  $("#rankTicker").innerHTML=p.promotions.map(x=>"<div class='item'><b>@"+esc(x.username)+"</b><span class='pill'>"+esc(x.from_tier)+" → "+esc(x.to_tier)+"</span></div>").join("")||"<p class='muted small'>Promotions appear after verified match results.</p>";
  $("#seasonArchive").innerHTML=seasons.seasons.map(x=>"<option value='"+esc(x.id)+"'>"+esc(x.name)+" · "+esc(x.status)+"</option>").join("");
  if(seasons.seasons?.length)loadArchive();
 }catch(e){if(pg==="ranks")say(e.message);}
}
async function loadArchive(){
 const seasonId=$("#seasonArchive").value;if(!seasonId||pg!=="ranks")return;
 try{
  const x=await req("/seasons/archive?id="+encodeURIComponent(seasonId));
  if(!document.querySelector("#archiveRows")||pg!=="ranks")return;
  $("#archiveRows").innerHTML=x.players.map((p,i)=>"<div class='item'><span class='muted'>#"+(p.position||i+1)+"</span><b>@"+esc(p.username)+"</b><span class='pill'>"+esc(p.rank)+" · "+p.stars+" ★ · "+p.mmr+" MMR</span></div>").join("")||"<p class='muted small'>No archive standings yet.</p>";
 }catch(e){if(pg==="ranks")say(e.message);}
}
async function playersPage(){
$("#app").innerHTML=hero("Player intelligence","Search players, compare rivals and inspect verified match history.")+"<section class='card'><h2>Player search</h2><input id='playerSearch' placeholder='Search username…' oninput='searchPlayers()'><div id='searchResults'></div></section><section class='card'><h2>Player comparison</h2><div class='grid'><div><label>Player A<input id='compareA'></label></div><div><label>Player B<input id='compareB'></label></div></div><button class='primary' onclick='comparePlayers()'>Compare</button><div id='compareResult'></div></section><section class='card'><h2>Live lobby tracker</h2><label>Room code<input id='liveCode'></label><button onclick='trackLobby()'>Track lobby</button><div id='liveResult'></div></section><section class='card'><h2>Teammate synergy</h2><div id='synergyList'>Loading…</div></section><section class='card'><h2>Pro & streamer directory</h2><div id='creatorList'></div><h3>Submit your channel</h3><select id='creatorPlatform'><option>Twitch</option><option>YouTube</option><option>TikTok</option></select><input id='creatorUrl' placeholder='https:// channel URL'><input id='creatorDesc' placeholder='Channel description'><button onclick='registerCreator()'>Submit for verification</button></section><div id='playerDetail'></div>";
try{let [x,y]=await Promise.all([req("/creators"),req("/synergy")]);$("#synergyList").innerHTML=y.teammates.map(t=>"<div class='item'>@"+esc(t.username)+" · "+t.games+" games · "+t.win_rate+"% synergy</div>").join("")||"Play verified team matches with friends to build synergy stats.";$("#creatorList").innerHTML=x.creators.map(c=>"<div class='item'><b>@"+esc(c.username)+" · "+esc(c.platform)+"</b> "+(c.verified?"<span class='pill'>VERIFIED</span>":"")+"<a href='"+esc(c.channel_url)+"' target='_blank' rel='noopener'>Channel ↗</a></div>").join("")||"No creators yet."}catch(e){say(e.message)}
}
let searchTimer=null;function searchPlayers(){clearTimeout(searchTimer);searchTimer=setTimeout(async()=>{try{let x=await req("/search?q="+encodeURIComponent($("#playerSearch").value));$("#searchResults").innerHTML=x.players.map(p=>"<div class='item'><b>@"+esc(p.username)+" · "+esc(p.rank||"Unranked")+"</b><button onclick='openPlayer(\""+esc(p.username)+"\")'>View</button></div>").join("")}catch(e){say(e.message)}},200)}
async function openPlayer(name){try{let x=await req("/players/"+encodeURIComponent(name)),p=x.player,events=x.events,vals=events.slice().reverse().map(e=>Number(e.progress)||0),max=Math.max(5,...vals),pts=vals.map((v,i)=>(i/Math.max(1,vals.length-1)*600)+","+(150-v/max*130)).join(" ");$("#playerDetail").innerHTML="<section class='card'>"+(p.avatar_url?"<img class='avatar' style='width:72px;height:72px;display:block;margin-bottom:12px' src='"+esc(p.avatar_url)+"' alt='Profile picture'>":"")+"<h2>"+esc(p.display_name||p.username)+" · @"+esc(p.username)+"</h2><p>"+esc(p.region||"Asia")+" · "+esc(p.main_class||"Unspecified")+" · <span class='pill'>"+esc(p.rank||"Unranked")+" "+p.stars+"/"+p.stars_required+" ★</span></p><div class='grid'><div class='card'><h2>"+x.stats.win_rate+"%</h2>Win rate</div><div class='card'><h2>"+x.stats.kd+"</h2>K/D</div><div class='card'><h2>"+p.mmr+"</h2>MMR</div><div class='card'><h2>"+x.stats.kills+"/"+x.stats.deaths+"</h2>Kills / deaths</div></div><h3>Performance radar</h3><svg viewBox='0 0 320 250' width='100%'><polygon points='160,20 290,215 30,215' fill='none' stroke='#77819a' stroke-width='2'/><polygon points='160,'+(215-(x.rankAverage?.accuracy||0)*1.8)+' '+(160+(x.rankAverage?.survival||0)*1.3)+','+(215-(x.rankAverage?.survival||0)*0.9)+' '+(160-(x.rankAverage?.objective||0)*1.3)+','+(215-(x.rankAverage?.objective||0)*0.9)+' ' fill='none' stroke='#53c6d8' stroke-width='2' stroke-dasharray='5 5'/><polygon points='160,'+(215-(x.stats.accuracy||0)*1.8)+' '+(160+(x.stats.survival||0)*1.3)+','+(215-(x.stats.survival||0)*0.9)+' '+(160-(x.stats.objective||0)*1.3)+','+(215-(x.stats.objective||0)*0.9)+' ' fill='#9b7cff55' stroke='#b69aff' stroke-width='3'/><text x='160' y='14' text-anchor='middle' fill='currentColor'>Aim "+x.stats.accuracy+"%</text><text x='295' y='235' text-anchor='end' fill='currentColor'>Survival "+x.stats.survival+"%</text><text x='25' y='235' fill='currentColor'>Objective "+x.stats.objective+"%</text></svg><p class='muted small'>Solid polygon: player. Dashed polygon: average for players in the same rank tier, calculated from verified match reports.</p><h3>Most-played characters / classes</h3>"+(x.classStats||[]).map(c=>"<div class='item'>"+esc(c.class)+" · "+c.games+" games · "+c.win_rate+"% WR</div>").join("")+"<h3>Most-played weapons / loadouts</h3>"+(x.weaponStats||[]).map(w=>"<div class='item'>"+esc(w.weapon)+" · "+w.games+" games · "+w.win_rate+"% WR</div>").join("")+"<h3>Rank progression</h3><svg viewBox='0 0 620 170' width='100%'><polyline points='"+pts+"' fill='none' stroke='#9b7cff' stroke-width='4' stroke-linejoin='round'/></svg><h3>Match history</h3>"+x.matches.map(m=>"<div class='item'>"+esc(m.mode)+" · "+esc(m.code)+" · vs @"+esc(m.opponent||"unknown")+" · "+m.duration_seconds+"s · K/D "+(m.winner_id===p.id?m.winner_kills+"/"+m.winner_deaths:m.loser_kills+"/"+m.loser_deaths)+" <span class='pill'>"+(m.winner_id===p.id?"WIN":"LOSS")+"</span></div>").join("")+"<h3>GG guestbook</h3>"+x.comments.map(c=>"<div class='item'>@"+esc(c.username)+" · "+esc(c.body)+"</div>").join("")+"<textarea id='guestComment' placeholder='Leave a GG…'></textarea><button onclick='commentPlayer(\""+esc(p.username)+"\")'>Post comment</button><button class='primary' onclick='sharePlayer(\""+esc(p.username)+"\")'>Share stat card</button></section>";$("#playerDetail").scrollIntoView({behavior:"smooth"})}catch(e){say(e.message)}}
async function comparePlayers(){try{let x=await req("/compare?a="+encodeURIComponent($("#compareA").value)+"&b="+encodeURIComponent($("#compareB").value));$("#compareResult").innerHTML=x.players.map(p=>"<div class='item'><b>@"+esc(p.username)+"</b> "+esc(p.rank||"Unranked")+" · "+p.mmr+" MMR · "+p.wins+"W/"+p.losses+"L · "+(p.win_rate||0)+"% WR · "+p.stars+" ★</div>").join("")||"Players not found."}catch(e){say(e.message)}}
async function trackLobby(){try{let x=await req("/live-match?code="+encodeURIComponent($("#liveCode").value));$("#liveResult").innerHTML="<h3>"+esc(x.room.mode)+" · "+esc(x.room.status)+"</h3>"+x.players.map(p=>"<div class='item'>@"+esc(p.username)+" · "+esc(p.rank||"Unranked")+" · "+p.stars+" ★ · "+p.wins+"W/"+p.losses+"L · "+(p.win_rate||0)+"% WR</div>").join("")}catch(e){say(e.message)}}
async function registerCreator(){try{await req("/creator-profile","POST",{platform:$("#creatorPlatform").value,channel_url:$("#creatorUrl").value,description:$("#creatorDesc").value});say("Submitted for verification.");playersPage()}catch(e){say(e.message)}}
async function commentPlayer(username){try{await req("/profile-comments","POST",{username,body:$("#guestComment").value});openPlayer(username)}catch(e){say(e.message)}}
async function sharePlayer(username){let x=await req("/players/"+encodeURIComponent(username)),p=x.player,c=document.createElement("canvas");c.width=1200;c.height=630;let g=c.getContext("2d"),bg=g.createLinearGradient(0,0,1200,630);bg.addColorStop(0,"#17102f");bg.addColorStop(1,"#073044");g.fillStyle=bg;g.fillRect(0,0,1200,630);g.fillStyle="#b99cff";g.font="bold 34px sans-serif";g.fillText("GASMP ARENA",70,85);g.fillStyle="#fff";g.font="bold 76px sans-serif";g.fillText(p.display_name||p.username,70,220);g.font="bold 56px sans-serif";g.fillText(p.rank||"UNRANKED",70,330);g.font="32px sans-serif";g.fillText((p.stars||0)+"/"+(p.stars_required||5)+" STARS",70,400);g.fillText(p.mmr+" MMR · "+p.wins+" WINS · "+p.losses+" LOSSES",70,480);g.fillStyle="#aab4cd";g.font="24px sans-serif";g.fillText("Play fair. Respect everyone.",70,565);let a=document.createElement("a");a.download="gasmp-"+p.username+"-stats.png";a.href=c.toDataURL("image/png");a.click()}
async function toolsPage(){$("#app").innerHTML=hero("Find your squad","LFG posts and clan leaderboards.")+"<div class='grid'><section class='card'><h2>Looking for group</h2><select id='lfgRegion'><option>Asia</option><option>Europe</option><option>North America</option><option>India</option><option>Oceania</option></select><input id='lfgMode' value='Any' placeholder='Mode'><input id='lfgRank' value='Any' placeholder='Required rank'><input id='lfgRole' value='Any' placeholder='Role'><input id='lfgDesc' placeholder='Message'><button class='primary' onclick='createLfg()'>Post LFG</button><div id='lfgList'></div></section><section class='card'><h2>Clan / guild rankings</h2><div id='clanList'></div><h3>Create clan</h3><input id='clanName' placeholder='Clan name'><input id='clanTag' maxlength='6' placeholder='Clan tag'><input id='clanDesc' placeholder='Description'><button class='primary' onclick='createClan()'>Create</button></section></div>";loadLfgClans()}
async function loadLfgClans(){try{let [l,c]=await Promise.all([req("/lfg"),req("/clans")]);$("#lfgList").innerHTML=l.posts.map(p=>"<div class='item'>@"+esc(p.username)+" · "+esc(p.region)+" · "+esc(p.mode)+" · "+esc(p.required_rank)+" · "+esc(p.role)+"</div>").join("")||"No groups posted.";$("#clanList").innerHTML=c.clans.map((p,i)=>"<div class='item'>#"+(i+1)+" ["+esc(p.tag)+"] "+esc(p.name)+" · "+p.members+" members <button onclick='joinClan(\""+p.id+"\")'>Join</button></div>").join("")||"No clans yet."}catch(e){say(e.message)}}
async function createLfg(){try{await req("/lfg","POST",{region:$("#lfgRegion").value,mode:$("#lfgMode").value,required_rank:$("#lfgRank").value,role:$("#lfgRole").value,description:$("#lfgDesc").value});loadLfgClans();say("LFG posted.")}catch(e){say(e.message)}}
async function createClan(){try{await req("/clans","POST",{name:$("#clanName").value,tag:$("#clanTag").value,description:$("#clanDesc").value});loadLfgClans();say("Clan created.")}catch(e){say(e.message)}}
async function joinClan(id){try{await req("/clans/"+id+"/join","POST",{});loadLfgClans();say("Joined clan.")}catch(e){say(e.message)}}
async function metaPage(){$("#app").innerHTML=hero("Meta, patch notes & creators","Insights from verified Arena results.")+"<div class='grid'><section class='card'><h2>Mode meta</h2><div id='metaStats'></div></section><section class='card'><h2>Patch notes</h2><div id='patchNotes'></div>"+(["owner","admin","moderator"].includes(me.role)?"<h3>Publish patch notes</h3><input id='patchVersion' placeholder='Version'><input id='patchTitle' placeholder='Update title'><textarea id='patchBody' maxlength='5000' placeholder='Patch notes and balance changes'></textarea><button class='primary' onclick='publishPatch()'>Publish update</button>":"")+"</section><section class='card'><h2>Discord bot API</h2><p>Public player endpoint: <code>/api/public/player?name=USERNAME</code>. Your Discord bot can use it to answer rank, star, win and loss commands. Configure a Discord application and keep its bot token server-side.</p></section><section class='card'><h2>Streamer overlay</h2><p>Generate a private browser-source URL that displays live rank stats.</p><button class='primary' onclick='makeOverlay()'>Generate overlay URL</button><div id='overlayUrl'></div></section></div>";try{let [m,n]=await Promise.all([req("/meta"),req("/patch-notes")]);$("#metaStats").innerHTML="<h3>Modes</h3>"+m.modes.map(x=>"<div class='item'>"+esc(x.mode)+" · "+x.matches+" verified matches</div>").join("")+"<h3>Class / character win rates</h3>"+(m.classes||[]).map(x=>"<div class='item'>"+esc(x.class)+" · "+x.win_rate+"% · "+x.matches+" picks</div>").join("")+"<h3>Weapons</h3>"+(m.weapons||[]).map(x=>"<div class='item'>"+esc(x.weapon)+" · "+x.matches+" picks</div>").join("")||"Not enough match data yet.";$("#patchNotes").innerHTML=n.notes.map(x=>"<div class='item' style='display:block'><b>"+esc(x.title)+" · "+esc(x.version)+"</b><p>"+esc(x.body)+"</p></div>").join("")||"No patch notes yet."}catch(e){say(e.message)}}
async function publishPatch(){try{await req("/patch-notes","POST",{version:$("#patchVersion").value,title:$("#patchTitle").value,body:$("#patchBody").value});say("Patch notes published.");metaPage()}catch(e){say(e.message)}}
async function makeOverlay(){try{let x=await req("/stream-token","POST",{});$("#overlayUrl").innerHTML="<a target='_blank' rel='noopener' href='"+esc(x.url)+"'>Open overlay</a><p class='muted small'>Keep this URL private. Regenerating it revokes the old one.</p>"}catch(e){say(e.message)}}
async function storePage(){$("#app").innerHTML=hero("Premium rank store","Compare VIP, MVP and Elite offers. Choose a rank for yourself or send it as a gift.")+"<section class='card'><div id='rankProducts'>Loading…</div><p class='muted small'>Checkout requests are recorded for staff. A payment gateway and in-game delivery connection still need to be configured before live sales.</p></section>";try{let x=await req("/store");if(!x.products.length){$("#rankProducts").textContent="No premium rank products have been configured yet.";return}$("#rankProducts").innerHTML="<table style='width:100%;border-collapse:collapse'><thead><tr><th align='left'>Rank</th><th>Price</th><th>Perks</th><th>Offer</th><th></th></tr></thead><tbody>"+x.products.map(p=>"<tr><td><b>"+esc(p.name)+"</b></td><td>"+(p.price_cents/100).toFixed(2)+" "+esc(p.currency)+"</td><td>"+esc((()=>{try{return JSON.parse(p.perks_json).join(' · ')}catch{return p.perks_json}})())+" <button onclick='previewPerks("+JSON.stringify(p.perks_json)+")'>Perks</button> "+(p.preview_url?"<a href='"+esc(p.preview_url)+"' target='_blank' rel='noopener'>Media preview ↗</a>":"")+"</td><td>"+(p.limited_until?"<span class='offer-timer' data-until='"+esc(p.limited_until)+"'>Limited offer</span>":"—")+"</td><td><button class='primary' data-id='"+esc(p.id)+"' onclick='buyRank(this.dataset.id)'>Checkout</button></td></tr>").join("")+"</tbody></table>";updateOfferCountdowns()}catch(e){say(e.message)}}
function previewPerks(raw){try{let perks=JSON.parse(raw);alert(perks.join("\n"))}catch{alert(raw)}}
function updateOfferCountdowns(){document.querySelectorAll(".offer-timer").forEach(el=>{let left=Date.parse(el.dataset.until)-Date.now();if(!Number.isFinite(left)){el.textContent="Limited offer";return}if(left<=0){el.textContent="Expired";return}let d=Math.floor(left/86400000),h=Math.floor(left%86400000/3600000),m=Math.floor(left%3600000/60000),sec=Math.floor(left%60000/1000);el.textContent=d+"d "+h+"h "+m+"m "+sec+"s left"})}
setInterval(updateOfferCountdowns,1000);
async function buyRank(id){let ign=prompt("Minecraft username receiving the rank");if(!ign)return;let gift=confirm("Is this a gift for a friend?"),friend=gift?prompt("Friend's Arena username")||"":"";try{let x=await req("/store/orders","POST",{product_id:id,target_ign:ign,gift_username:friend});say(x.message)}catch(e){say(e.message)}}
let activeChat="";
async function friends(){
$("#app").innerHTML=hero("Your circle","Manage friend requests and message accepted friends.")+"<div class='grid'><section class='card'><h2>Add a friend</h2><label>Username<input id='friendName' placeholder='Player username'></label><button class='primary' onclick='addFriend()'>Send request</button><h2 style='margin-top:24px'>Friend list</h2><div id='friendList'>Loading…</div></section><section class='card'><h2 id='chatTitle'>Direct messages</h2><div id='chatMessages' style='min-height:240px;max-height:420px;overflow:auto'>Choose an accepted friend to start chatting.</div><div class='form'><textarea id='chatBody' rows='3' maxlength='2000' placeholder='Write a message…'></textarea><button class='primary' onclick='sendMessage()'>Send message</button></div></section></div>";
try{let x=await req("/friends");$("#friendList").innerHTML=x.friends.map(f=>{let incoming=f.status==="pending"&&f.addressee_id===me.id;let outgoing=f.status==="pending"&&f.requester_id===me.id;return "<div class='item'><span><b>"+esc(f.display_name||f.username)+"</b><br><span class='muted small'>@"+esc(f.username)+" · "+(incoming?"Incoming request":outgoing?"Request sent":"Friend")+"</span></span>"+(incoming?"<button class='primary' data-id='"+esc(f.id)+"' data-action='accept' onclick='friendAction(this.dataset.id,this.dataset.action)'>Accept</button><button data-id='"+esc(f.id)+"' data-action='reject' onclick='friendAction(this.dataset.id,this.dataset.action)'>Decline</button>":f.status==="accepted"?"<button data-username='"+esc(f.username)+"' onclick='openMessages(this.dataset.username)'>Message</button><button data-id='"+esc(f.id)+"' data-action='remove' onclick='friendAction(this.dataset.id,this.dataset.action)'>Remove</button>":"")+"</div>"}).join("")||"No friends yet. Add someone by username.";}catch(e){say(e.message)}
}
async function addFriend(){try{await req("/friends","POST",{username:$("#friendName").value});say("Friend request sent.");friends()}catch(e){say(e.message)}}
async function friendAction(id,action){try{await req("/friends/"+id+"/"+action,"POST",{});say(action==="accept"?"Friend added.":action==="reject"?"Request declined.":"Friend removed.");friends()}catch(e){say(e.message)}}
async function openMessages(username){activeChat=username;$("#chatTitle").textContent="Chat with @"+username;try{let x=await req("/messages?with="+encodeURIComponent(username));$("#chatMessages").innerHTML=x.messages.map(m=>"<div class='item' style='display:block'><b>"+(m.sender_id===me.id?"You": "@"+esc(m.sender))+"</b><p>"+esc(m.body)+"</p><span class='muted small'>"+esc(m.created_at)+"</span></div>").join("")||"No messages yet. Say hello.";$("#chatMessages").scrollTop=$("#chatMessages").scrollHeight;}catch(e){say(e.message)}}
async function sendMessage(){if(!activeChat){say("Choose a friend first.");return}let body=$("#chatBody").value.trim();if(!body)return;try{await req("/messages","POST",{to:activeChat,body});$("#chatBody").value="";openMessages(activeChat)}catch(e){say(e.message)}}
async function shop(){
$("#app").innerHTML=hero("Points shop","Spend points earned from verified PvP wins on in-game rewards. Staff will process and deliver your order.")+"<section class='card'><h2>Your balance: <span id='shopBalance'>…</span> points</h2><div id='shopItems'>Loading…</div></section><section class='card'><h2>Your orders</h2><div id='myOrders'>Loading…</div></section>";
try{let x=await req("/shop");$("#shopBalance").textContent=x.balance;$("#shopItems").innerHTML=x.items.map(i=>"<div class='item'><span><b>"+esc(i.name)+"</b><br><span class='muted small'>"+esc(i.description)+" · "+esc(i.category)+" · "+(i.stock===null?"Unlimited stock":i.stock+" left")+"</span></span><span><b>"+i.price_points+" pts</b><br><button class='primary' data-id='"+esc(i.id)+"' onclick='buyItem(this.dataset.id)'>Order</button></span></div>").join("")||"The shop is being stocked. Check back soon.";$("#myOrders").innerHTML=x.orders.map(o=>"<div class='item'><span><b>"+esc(o.item_name)+" × "+o.quantity+"</b><br><span class='muted small'>"+o.total_points+" pts · IGN "+esc(o.minecraft_name||"—")+"</span></span><span class='pill'>"+esc(o.status)+"</span></div>").join("")||"You have no orders yet.";}catch(e){say(e.message)}
}
async function buyItem(id){let q=prompt("Quantity (1–10)","1");if(q===null)return;try{let x=await req("/shop/orders","POST",{item_id:id,quantity:Number(q),minecraft_name:me.minecraft_name});say("Order placed. "+x.total_points+" points spent.");shop();}catch(e){say(e.message)}}
async function addShopItem(){try{await req("/staff/shop/items","POST",{name:$("#shopName").value,description:$("#shopDesc").value,category:$("#shopCategory").value,price_points:Number($("#shopPrice").value),stock:$("#shopStock").value});say("Shop item added.");staff()}catch(e){say(e.message)}}
async function rolloverSeason(){if(!confirm("Start a new season and reset every player's rank by 3–6 tiers? This cannot be undone."))return;try{await req("/staff/seasons/rollover","POST",{});say("New season started; ranks reset.");await init();staff()}catch(e){say(e.message)}}
async function reviewShop(id,action){let note=prompt("Staff note (optional)","")||"";try{await req("/staff/shop/orders/"+id+"/"+action,"POST",{note});say("Order "+action+"d.");staff()}catch(e){say(e.message)}}
let savedSettings={theme_mode:"dark",accent:"violet",sound_enabled:1},arenaAudio=null;
document.addEventListener("click",ev=>{if(!savedSettings.sound_enabled||!ev.target.closest("button"))return;try{arenaAudio=arenaAudio||new(window.AudioContext||window.webkitAudioContext)();let o=arenaAudio.createOscillator(),g=arenaAudio.createGain();o.type="sine";o.frequency.value=ev.target.closest("button").classList.contains("primary")?660:440;g.gain.setValueAtTime(.035,arenaAudio.currentTime);g.gain.exponentialRampToValueAtTime(.001,arenaAudio.currentTime+.045);o.connect(g);g.connect(arenaAudio.destination);o.start();o.stop(arenaAudio.currentTime+.05)}catch{}});

function applySettings(v){savedSettings=v||savedSettings;document.body.classList.toggle("theme-light",savedSettings.theme_mode==="light"||(savedSettings.theme_mode==="system"&&matchMedia("(prefers-color-scheme: light)").matches));document.body.dataset.accent=savedSettings.accent||"violet";document.body.classList.toggle("theme-contrast",savedSettings.contrast_mode==="high");}
async function settingsPage(){
$("#app").innerHTML=hero("Settings","Control the look and feel of your Arena experience.")+"<section class='card'><h2>Appearance</h2><label>Theme<select id='themeMode'><option value='dark'>Dark</option><option value='light'>Light</option><option value='system'>Follow device</option></select></label><label>Accent<select id='accentMode'><option value='violet'>Violet</option><option value='blue'>Blue</option><option value='cyan'>Cyan</option><option value='red'>Red</option><option value='green'>Green</option><option value='orange'>Orange</option><option value='rainbow'>Rainbow</option></select></label><label>Contrast<select id='contrastMode'><option value='normal'>Standard</option><option value='high'>High contrast</option></select></label><label><input id='soundEnabled' type='checkbox' style='width:auto'> Enable interface sounds</label><button class='primary' onclick='saveSettings()'>Save settings</button></section>";
try{let x=await req("/settings");savedSettings=x.settings;$("#themeMode").value=savedSettings.theme_mode;$("#accentMode").value=savedSettings.accent;$("#contrastMode").value=savedSettings.contrast_mode||"normal";$("#soundEnabled").checked=!!savedSettings.sound_enabled;applySettings(savedSettings)}catch(e){say(e.message)}
}
async function saveSettings(){try{let x=await req("/settings","PATCH",{theme_mode:$("#themeMode").value,accent:$("#accentMode").value,contrast_mode:$("#contrastMode").value,sound_enabled:$("#soundEnabled").checked});applySettings(x.settings);say("Settings saved.")}catch(e){say(e.message)}}
let authTab="login";
function auth(){
 pg="auth";document.querySelector(".top")?.classList.add("hidden");
 $("#app").innerHTML=$("#auth-template").innerHTML;
 $("#tabLogin").onclick=()=>authMode("login");$("#tabRegister").onclick=()=>authMode("register");
 authMode(authTab);
}
function authMode(mode){
 authTab=mode==="register"?"register":"login";
 $("#tabLogin").classList.toggle("primary",authTab==="login");$("#tabRegister").classList.toggle("primary",authTab==="register");
 $("#authform").innerHTML=authTab==="login"
 ?"<form id='authForm' novalidate><label>Email or username<input name='login' type='text' autocomplete='username' autocapitalize='none' spellcheck='false' required maxlength='160' placeholder='Enter your username or email'></label><label>Password<input name='password' type='password' autocomplete='current-password' required maxlength='256' placeholder='Your password'></label><div id='authMessage' class='auth-message' role='alert' aria-live='polite'></div><button class='primary auth-submit' style='width:100%' type='submit'>Sign in to Arena</button><button id='forgotPassword' type='button' class='muted small' style='width:100%;margin-top:9px;background:transparent;border:0;text-decoration:underline'>Forgot your password?</button><p class='muted small auth-hint'>Use the username or email linked to your GASMP account.</p></form>"
 :"<form id='authForm' novalidate><label>Username<input name='username' type='text' autocomplete='username' autocapitalize='none' spellcheck='false' required minlength='3' maxlength='24' pattern='[A-Za-z0-9_]+' placeholder='Choose a username'></label><label>Email<input name='email' type='email' autocomplete='email' required maxlength='160' placeholder='you@example.com'></label><label>Password<input name='password' type='password' autocomplete='new-password' required minlength='10' maxlength='256' placeholder='At least 10 characters'></label><label>Confirm password<input name='confirm_password' type='password' autocomplete='new-password' required minlength='10' maxlength='256' placeholder='Enter your password again'></label><div id='authMessage' class='auth-message' role='alert' aria-live='polite'></div><button class='primary auth-submit' style='width:100%' type='submit'>Create my account</button><p class='muted small auth-hint'>Your login and player profile are created together.</p></form>";
 
 $("#authForm").addEventListener("submit",authSubmit);
 if(authTab==="login")$("#forgotPassword").addEventListener("click",showPasswordReset);
}
function showPasswordReset(){
 $("#authform").innerHTML="<form id='resetRequestForm' novalidate><h3>Reset your password</h3><p class='muted small'>Enter the email address linked to your GASMP account. We'll send a six-digit code.</p><label>Email address<input name='email' type='email' autocomplete='email' required maxlength='160' placeholder='you@example.com'></label><div id='resetMessage' class='auth-message' role='alert' aria-live='polite'></div><button class='primary auth-submit' style='width:100%' type='submit'>Send reset code</button><button id='resetBack' type='button' style='width:100%;margin-top:8px'>Back to sign in</button></form>";
 $("#resetBack").onclick=()=>authMode("login");
 $("#resetRequestForm").addEventListener("submit",async event=>{
  event.preventDefault();const form=event.currentTarget,email=String(new FormData(form).get("email")||"").trim().toLowerCase(),msg=form.querySelector("#resetMessage"),button=form.querySelector("button[type=submit]");
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){msg.textContent="Enter a valid email address.";return;}
  button.disabled=true;button.textContent="Sending code…";msg.textContent="";
  try{
   await req("/password/forgot","POST",{email});
   $("#authform").innerHTML="<form id='resetVerifyForm' novalidate><h3>Check your email</h3><p class='muted small'>If the address belongs to a GASMP account, a six-digit code has been sent. The code expires in 10 minutes.</p><label>Email<input name='email' type='email' readonly value='"+esc(email)+"'></label><label>Six-digit code<input name='code' inputmode='numeric' autocomplete='one-time-code' pattern='[0-9]{6}' maxlength='6' required placeholder='000000'></label><label>New password<input name='password' type='password' autocomplete='new-password' minlength='10' maxlength='256' required placeholder='At least 10 characters'></label><label>Confirm new password<input name='confirm' type='password' autocomplete='new-password' minlength='10' maxlength='256' required placeholder='Enter it again'></label><div id='resetMessage' class='auth-message' role='alert' aria-live='polite'></div><button class='primary auth-submit' style='width:100%' type='submit'>Reset password</button><button id='resetBack' type='button' style='width:100%;margin-top:8px'>Back to sign in</button></form>";
   $("#resetBack").onclick=()=>authMode("login");
   $("#resetVerifyForm").addEventListener("submit",async ev=>{
    ev.preventDefault();const f=ev.currentTarget,d=new FormData(f),message=f.querySelector("#resetMessage"),submit=f.querySelector("button[type=submit]"),code=String(d.get("code")||"").trim(),password=String(d.get("password")||"");
    if(!/^\d{6}$/.test(code)){message.textContent="Enter the six-digit code.";return;}
    if(password.length<10||password.length>256){message.textContent="Password must be between 10 and 256 characters.";return;}
    if(password!==String(d.get("confirm")||"")){message.textContent="The passwords do not match.";return;}
    submit.disabled=true;submit.textContent="Updating password…";message.textContent="";
    try{await req("/password/reset","POST",{email,code,password});authMode("login");say("Password reset. Sign in with your new password.");}
    catch(error){message.textContent=error.message||"Could not reset password.";submit.disabled=false;submit.textContent="Reset password";}
   });
  }catch(error){msg.textContent=error.message||"Could not send a reset code.";button.disabled=false;button.textContent="Send reset code";}
 });
}

async function authSubmit(event){
 event.preventDefault();
 const form=event.currentTarget,formData=new FormData(form),mode=authTab,message=form.querySelector("#authMessage"),button=form.querySelector("button[type=submit]");
 const setError=value=>{if(message)message.textContent=value;say(value);};
 const payload=mode==="login"?{login:String(formData.get("login")||"").trim(),password:String(formData.get("password")||"")}:{username:String(formData.get("username")||"").trim(),email:String(formData.get("email")||"").trim(),password:String(formData.get("password")||"")};
 if(mode==="login"&&(!payload.login||!payload.password)){setError("Enter your email or username and password.");return;}
 if(mode==="register"){
  if(!/^[A-Za-z0-9_]{3,24}$/.test(payload.username)){setError("Username must be 3–24 letters, numbers or underscores.");return;}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)){setError("Enter a valid email address.");return;}
  if(payload.password.length<10||payload.password.length>256){setError("Password must be between 10 and 256 characters.");return;}
  if(payload.password!==String(formData.get("confirm_password")||"")){setError("The passwords do not match.");return;}
 }
 button.disabled=true;button.dataset.original=button.textContent;button.textContent=mode==="login"?"Signing in…":"Creating account…";
 if(message)message.textContent="";
 try{
  const result=await req("/"+mode,"POST",payload);
  if(!result.ok)throw new Error("The server did not confirm the sign-in request.");
  const signedIn=await init({strict:true});
  if(!signedIn)throw new Error("Your credentials were accepted, but the browser did not receive a valid session. Enable cookies for this site and try again.");
  say(mode==="login"?"Welcome back, @"+signedIn.username+".":"Account created. Complete your player setup.");
 }catch(error){
  setError(error.message||"Sign-in failed. Please try again.");
  button.disabled=false;button.textContent=button.dataset.original||(mode==="login"?"Sign in to Arena":"Create my account");
 }
}function setupScreen(){pg="setup";document.querySelector(".top").classList.add("hidden");$("#app").innerHTML="<div class='setup-wrap'><section class='auth-box'><span class='pill'>PLAYER SETUP · 1 OF 1</span><h1 style='font:700 38px Space Grotesk;margin:18px 0 8px'>Make it yours.</h1><p class='muted'>Set up your player identity before entering the Arena.</p><form id='setupForm'><label>Minecraft username / IGN<input name='ign' required maxlength='32' pattern='[A-Za-z0-9_]+' placeholder='YourInGameName' value='"+esc(me?.minecraft_name||"")+"'></label><div class='grid'><div style='grid-column:span 6'><label>Age range<select name='age_range' required><option value=''>Choose age range</option><option value='13-15'>13–15</option><option value='16-17'>16–17</option><option value='18+'>18+</option><option value='PREFER_NOT'>Prefer not to say</option></select></label></div><div style='grid-column:span 6'><label>Gender <span class='muted'>(optional)</span><select name='gender'><option value=''>Prefer not to say</option><option>Woman</option><option>Man</option><option>Non-binary</option><option>Self-describe</option><option value='PREFER_NOT'>Prefer not to say</option></select></label></div></div><label>Discord username<input name='discord_tag' maxlength='80' placeholder='yourname'></label><p class='muted small'>Age range and gender are private and are not shown on your public profile or leaderboard.</p><button class='primary' style='width:100%' type='submit'>Save profile & enter Arena →</button></form></section></div>";$("#setupForm").addEventListener("submit",saveSetup)}
async function saveSetup(event){
 event.preventDefault();
 const form=event.currentTarget,data=Object.fromEntries(new FormData(form).entries()),button=form.querySelector("button[type=submit]");
 button.disabled=true;button.textContent="Saving profile…";
 try{await req("/setup","POST",data);const user=await init({strict:true});if(!user)throw new Error("Your profile was saved, but your session could not be restored. Please sign in again.");say("Player profile saved.");}
 catch(error){say(error.message||"Could not save your player profile.");button.disabled=false;button.textContent="Save profile & enter Arena →";}
}
async function logout(){
 try{await req("/logout","POST",{});}catch(error){say(error.message||"Could not sign out.");return;}
 me=null;rank=null;tiers=[];auth();say("You have signed out.");
}
$("#tabLogin")?.addEventListener("click",()=>authMode("login"));
$("#tabRegister")?.addEventListener("click",()=>authMode("register"));
authMode("login");init();

(()=> {
 const menuButton=document.getElementById("navMoreButton");
 const more=document.getElementById("arenaNavMore");
 const progress=document.getElementById("arenaScrollProgress");
 const back=document.getElementById("arenaBackTop");
 const closeMore=()=>{more?.classList.remove("open");menuButton?.setAttribute("aria-expanded","false");};
 menuButton?.addEventListener("click",()=>{
  const open=!more.classList.contains("open");
  more.classList.toggle("open",open);
  menuButton.setAttribute("aria-expanded",String(open));
 });
 document.addEventListener("click",event=>{
  if(more&&!more.contains(event.target))closeMore();
 });
 document.addEventListener("keydown",event=>{if(event.key==="Escape")closeMore();});
 const update=()=>{
  const max=document.documentElement.scrollHeight-innerHeight;
  if(progress)progress.style.width=(max>0?Math.min(100,scrollY/max*100):0)+"%";
  if(back)back.classList.toggle("visible",scrollY>460);
 };
 addEventListener("scroll",update,{passive:true});addEventListener("resize",update);update();
 back?.addEventListener("click",()=>scrollTo({top:0,behavior:"smooth"}));
 document.querySelectorAll("a[href='#']").forEach(a=>a.addEventListener("click",event=>event.preventDefault()));
})();
</script></body></html>`;
export default {async fetch(request,env){try{let u=new URL(request.url);let ov=u.pathname.match(/^\/overlay\/([A-Za-z0-9_-]{20,100})$/);if(ov&&request.method==="GET"){let token=ov[1],page="<!doctype html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'><style>body{margin:0;background:transparent;color:#fff;font:700 22px Arial}.wrap{display:inline-flex;align-items:center;gap:18px;padding:18px 24px;border:1px solid #a78bfa88;border-radius:18px;background:linear-gradient(120deg,#15102ff0,#092d3df0);box-shadow:0 12px 38px #0008}.rank{color:#c6aaff;font-size:28px}.muted{color:#b4bfd7;font-size:14px;margin-top:5px}</style></head><body><div class='wrap'><div><div id='name'>GASMP ARENA</div><div class='muted' id='stats'>Loading live rank…</div></div><div class='rank' id='rank'>—</div></div><script>async function refresh(){try{let r=await fetch('/api/overlay/"+token+"'),j=await r.json();if(!r.ok)throw 0;document.getElementById('name').textContent='@'+j.player.username;document.getElementById('rank').textContent=j.player.rank||'UNRANKED';document.getElementById('stats').textContent=(j.player.stars||0)+'/'+(j.player.stars_required||5)+' ★  ·  '+j.player.mmr+' MMR  ·  '+j.player.wins+'W / '+j.player.losses+'L  ·  '+j.player.points+' pts'}catch{document.getElementById('stats').textContent='Overlay unavailable'}}refresh();setInterval(refresh,30000)</script></body></html>";return new Response(page,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","content-security-policy":"default-src 'none'; script-src 'unsafe-inline'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors *"}});}if(u.pathname.startsWith("/api/")){
const publicCorsPaths=["/api/public/player","/api/public/leaderboard"];
const corsPath=publicCorsPaths.includes(u.pathname);
const origin=request.headers.get("Origin")||"";
const allowedOrigin=origin==="https://store-gasmp.pages.dev";
if(corsPath&&request.method==="OPTIONS"){
const headers=new Headers({"access-control-allow-methods":"GET, OPTIONS","access-control-allow-headers":"Content-Type","vary":"Origin"});
if(allowedOrigin)headers.set("access-control-allow-origin",origin);
return new Response(null,{status:204,headers});
}
const response=await api(request,env);
if(corsPath&&allowedOrigin){response.headers.set("access-control-allow-origin",origin);response.headers.set("vary","Origin");}
return response;
}if(request.method!=="GET")return new Response("Method not allowed",{status:405});return new Response(html,{headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff","referrer-policy":"strict-origin-when-cross-origin","content-security-policy":"default-src 'self'; script-src 'unsafe-inline' 'self'; style-src 'unsafe-inline' 'self'; img-src 'self' data: https:; connect-src 'self'; frame-ancestors 'none'"}});}catch(e){console.error("GASMP Worker request failed",e);return J({error:"Internal server error."},500);}}};