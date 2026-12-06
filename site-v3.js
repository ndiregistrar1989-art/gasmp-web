(() => {
'use strict';
const $=(q,r=document)=>r.querySelector(q),$$=(q,r=document)=>[...r.querySelectorAll(q)];
const page=document.body.dataset.page||'home';
const toast=(message)=>{let el=$('#siteToast');if(!el){el=document.createElement('div');el.id='siteToast';el.className='site-toast';document.body.append(el);}el.textContent=message;el.classList.add('show');clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove('show'),2300);};
$$('[data-page-link]').forEach(a=>a.classList.toggle('active',a.dataset.pageLink===page));
const nav=$('#primaryNav'),navToggle=$('#navToggle');
navToggle?.addEventListener('click',()=>{const open=nav.classList.toggle('open');navToggle.setAttribute('aria-expanded',String(open));navToggle.textContent=open?'×':'☰';});
nav?.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>nav.classList.remove('open')));

// Optional synthesized UI sounds.
let soundOn=false,audioCtx=null;try{soundOn=localStorage.getItem('gasmp-v3-sound')==='on';}catch(_){}
const soundButton=$('#soundToggle');
function tone(){if(!soundOn)return;try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;if(!audioCtx)audioCtx=new C();if(audioCtx.state==='suspended')audioCtx.resume();const o=audioCtx.createOscillator(),g=audioCtx.createGain();o.type='sine';o.frequency.value=580;g.gain.setValueAtTime(.017,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(.0001,audioCtx.currentTime+.04);o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+.04);}catch(_){}}
function setSound(v){soundOn=!!v;try{localStorage.setItem('gasmp-v3-sound',soundOn?'on':'off');}catch(_){}soundButton?.setAttribute('aria-pressed',String(soundOn));if(soundButton)soundButton.textContent=soundOn?'♫':'♪';}
setSound(soundOn);soundButton?.addEventListener('click',()=>setSound(!soundOn));
document.addEventListener('click',e=>{if(e.target.closest('button,a'))tone();},{passive:true});

// Server address copy.
async function copyIp(){const value='gasmp.srein.fun';try{await navigator.clipboard.writeText(value);toast('Copied gasmp.srein.fun');}catch(_){const t=document.createElement('textarea');t.value=value;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();toast(ok?'Copied gasmp.srein.fun':'Server address: '+value);}}
$$('[data-copy-ip]').forEach(b=>b.addEventListener('click',copyIp));

// First-visit walkthrough, with speech started only after an explicit visitor click.
const tour=$('#firstVisit'),tourTitle=$('#tourTitle'),tourBody=$('#tourBody'),tourProgress=$('#tourProgress');
const tourSteps=[
{title:'WELCOME TO GASMP.',body:'Your home for Java survival, competitive Arena matches, ranks, cosmetics and community.',say:'Welcome to GASMP. This is your network hub. Every area has its own page, so you can jump straight to what you need.'},
{title:'START WITH PLAY.',body:'Open Play to copy the Java server address and follow the connection steps.',say:'First, visit Play. Copy the server address, gasmp dot srein dot fun, then add it in Minecraft Java Edition Multiplayer.'},
{title:'BUILD YOUR RANK.',body:'Survival ranks and Arena ranks are separate. The Ranks page shows both progression systems.',say:'Next, visit Ranks. Survival progression is earned in the Minecraft world. Arena progression uses career stars.'},
{title:'EXPLORE THE NETWORK.',body:'Browse Store collections, watch video tutorials, and join the community through Discord.',say:'The Store shows supporter ranks and item collections. Tutorials includes video walkthroughs and a voice guide. Community links you to official Discord.'},
{title:'MAKE YOUR PLAYER ID.',body:'Create an account or sign in to keep your Arena profile, stats, rank progress and matches together.',say:'Finally, create your player account or sign in. Your Arena account holds your profile and progression. You are ready. Make your mark.'}
];
let tourIndex=0,tourVoice=false,tourRunning=false;
function stopSpeech(){if('speechSynthesis'in window)speechSynthesis.cancel();}
function speakTour(){if(!tourVoice||!('speechSynthesis'in window))return;stopSpeech();const u=new SpeechSynthesisUtterance(tourSteps[tourIndex].say);u.rate=.94;u.pitch=1;u.volume=1;speechSynthesis.speak(u);}
function finishTour(){stopSpeech();tour?.setAttribute('hidden','');tourRunning=false;try{localStorage.setItem('gasmp-v3-tour','done');}catch(_){}}
function paintTour(){
 tourTitle.textContent=tourSteps[tourIndex].title;tourBody.textContent=tourSteps[tourIndex].body;
 $$('#tourProgress i').forEach((n,i)=>n.classList.toggle('active',i<=tourIndex));
 const actions=$('.tour-actions');
 actions.innerHTML='<button class="btn btn-ghost" id="tourBack" type="button">← Back</button><div class="tour-action-right"><button class="btn btn-glass" id="tourMute" type="button">'+(tourVoice?'Mute voice':'Enable voice')+'</button><button class="btn btn-primary" id="tourNext" type="button">'+(tourIndex===tourSteps.length-1?'Finish tour':'Next step →')+'</button></div>';
 $('#tourBack').disabled=tourIndex===0;
 $('#tourBack').addEventListener('click',()=>{tourIndex=Math.max(0,tourIndex-1);paintTour();speakTour();});
 $('#tourMute').addEventListener('click',()=>{tourVoice=!tourVoice;if(!tourVoice)stopSpeech();paintTour();if(tourVoice)speakTour();});
 $('#tourNext').addEventListener('click',()=>{if(tourIndex<tourSteps.length-1){tourIndex++;paintTour();speakTour();}else finishTour();});
}
$('#tourStart')?.addEventListener('click',()=>{tourRunning=true;tourIndex=0;tourVoice=true;paintTour();speakTour();});
$('#tourSkip')?.addEventListener('click',finishTour);$('#tourClose')?.addEventListener('click',finishTour);
try{if(!localStorage.getItem('gasmp-v3-tour'))setTimeout(()=>tour?.removeAttribute('hidden'),550);}catch(_){tour?.removeAttribute('hidden');}

// Spoken connection tutorial.
const joinSpeech='Welcome to GASMP. Open Minecraft Java Edition and choose Multiplayer. Select Add Server. Enter GASMP Network as the server name and gasmp dot srein dot fun as the server address. Save it, select GASMP and connect. Read the in-game guidance, meet the community and start building. For competitive matches, profiles and leaderboards, open the GASMP Arena.';
const voiceStatus=$('#voiceStatus');
$('#playJoinVoice')?.addEventListener('click',()=>{if(!('speechSynthesis'in window)){if(voiceStatus)voiceStatus.textContent='Voice playback is not supported in this browser.';return;}stopSpeech();const u=new SpeechSynthesisUtterance(joinSpeech);u.rate=.94;u.onstart=()=>{if(voiceStatus)voiceStatus.textContent='Voice walkthrough playing…';};u.onend=()=>{if(voiceStatus)voiceStatus.textContent='Voice walkthrough finished.';};u.onerror=()=>{if(voiceStatus)voiceStatus.textContent='Voice playback stopped.';};speechSynthesis.speak(u);if(voiceStatus)voiceStatus.textContent='Starting voice walkthrough…';});
$('#stopVoice')?.addEventListener('click',()=>{stopSpeech();if(voiceStatus)voiceStatus.textContent='Voice walkthrough stopped.';});

// Arena login and account registration.
const authDialog=$('#authDialog'),authForm=$('#authForm');let authMode='login';
function authSetMode(mode){authMode=mode==='register'?'register':'login';$$('[data-auth-mode]').forEach(b=>b.classList.toggle('active',b.dataset.authMode===authMode));$('#authHeading').textContent=authMode==='register'?'CREATE YOUR ACCOUNT.':'WELCOME BACK.';$('#authDescription').textContent=authMode==='register'?'Create your GASMP account, then finish player setup in the Arena.':'Sign in to the GASMP account you already use in Arena.';$('#loginField').hidden=authMode==='register';$('#emailField').hidden=authMode!=='register';$('#usernameField').hidden=authMode!=='register';$('#authLogin').required=authMode==='login';$('#authEmail').required=authMode==='register';$('#authUsername').required=authMode==='register';$('#authPassword').minLength=authMode==='register'?10:1;$('#authPassword').autocomplete=authMode==='register'?'new-password':'current-password';$('#authMessage').textContent='';$('#authSubmit').textContent=authMode==='register'?'Create account ↗':'Sign in ↗';}
function authOpen(mode){authSetMode(mode);if(authDialog&&!authDialog.open)authDialog.showModal();}
$('[data-auth-open]').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.authOpen)authOpen(b.dataset.authOpen);}));
$$('[data-auth-mode]').forEach(b=>b.addEventListener('click',()=>authSetMode(b.dataset.authMode)));
$$('[data-dialog-close]').forEach(b=>b.addEventListener('click',()=>document.getElementById(b.dataset.dialogClose)?.close()));
authDialog?.addEventListener('click',e=>{if(e.target===authDialog)authDialog.close();});
authForm?.addEventListener('submit',async e=>{
 e.preventDefault();const button=$('#authSubmit'),message=$('#authMessage');button.disabled=true;message.textContent='Connecting securely…';
 const payload=authMode==='register'?{email:$('#authEmail').value.trim(),username:$('#authUsername').value.trim(),password:$('#authPassword').value}:{login:$('#authLogin').value.trim(),password:$('#authPassword').value};
 try{const r=await fetch(authMode==='register'?'/api/register':'/api/login',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify(payload)});const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error(data.error||'Unable to complete your request. Please try again.');message.textContent=authMode==='register'?'Account created. Opening player setup…':'Signed in. Opening your player profile…';setTimeout(()=>location.href='/arena',550);}
 catch(err){message.textContent=err.message||'Something went wrong.';button.disabled=false;}
});
function escapeHtml(s){return String(s??'').replace(/[&<>""']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function escapeAttr(s){return escapeHtml(s).replace(/\x60/g,'&#96;');}
async function checkAccount(){
 try{
  const r=await fetch('/api/me',{credentials:'same-origin',cache:'no-store'});const data=await r.json();if(!data.user)return;
  const u=data.user,login=$('#loginButton'),signup=$('#signupButton'),profile=$('#profileShortcut');
  if(login)login.hidden=true;
  if(signup){signup.textContent='My profile';signup.removeAttribute('data-auth-open');signup.addEventListener('click',()=>location.href='/profile',{once:true});}
  if(profile){profile.hidden=false;profile.textContent='Hi, '+(u.display_name||u.username);}
  const view=$('#profileView');
  if(view){
   const rank=data.rank||{},avatar=u.avatar_url?'<img src="'+escapeAttr(u.avatar_url)+'" alt="">':escapeHtml((u.display_name||u.username||'G').slice(0,1).toUpperCase());
   view.innerHTML='<article class="profile-card"><div class="profile-avatar">'+avatar+'</div><div><span class="section-eyebrow">PLAYER ACCOUNT / SIGNED IN</span><h2>'+escapeHtml(u.display_name||u.username)+'</h2><p>@'+escapeHtml(u.username||'')+' · '+escapeHtml(u.minecraft_name||'Minecraft name not set')+'</p><p>'+escapeHtml(u.bio||'Add a bio in your Arena profile.')+'</p><div class="profile-stats"><div class="profile-stat"><small>ARENA RANK</small><b>'+escapeHtml(rank.label||'Unranked')+'</b></div><div class="profile-stat"><small>CAREER STARS</small><b>'+(Number(u.career_stars)||Number(rank.stars)||0)+'</b></div><div class="profile-stat"><small>MMR</small><b>'+(Number(u.mmr)||0)+'</b></div><div class="profile-stat"><small>W / L</small><b>'+(Number(u.wins)||0)+' / '+(Number(u.losses)||0)+'</b></div></div></div></article>';
  }
 }catch(_){const view=$('#profileView');if(view)view.innerHTML='<div class="profile-locked"><h2>COULD NOT LOAD PROFILE.</h2><p>The Arena account service did not respond. Try again or open the Arena directly.</p><a class="btn btn-primary" href="/arena">Open Arena ↗</a></div>';}
}
checkAccount();
if($('#profileView')){
 fetch('/api/me',{credentials:'same-origin',cache:'no-store'}).then(r=>r.json()).then(data=>{
  if(data.user)return;
  $('#profileView').innerHTML='<section class="profile-locked"><div class="tour-emblem" style="margin:0 auto 14px">G</div><span class="section-eyebrow">PLAYER ACCESS</span><h2>SIGN IN TO YOUR PROFILE.</h2><p>Sign in to view your existing player identity, rank, stars, MMR and match record.</p><div class="profile-actions"><button class="btn btn-primary" data-profile-auth="login">Sign in ↗</button><button class="btn btn-glass" data-profile-auth="register">Create account</button><a class="btn btn-glass" href="/arena">Open Arena</a></div></section>';
  $$('[data-profile-auth]',$('#profileView')).forEach(b=>b.addEventListener('click',()=>authOpen(b.dataset.profileAuth)));
 }).catch(()=>{});
}

// Compact, conversational GASMP Helper.
const panel=$('#helperPanel'),messages=$('#helperMessages'),question=$('#helperQuestion'),helperForm=$('#helperForm');
function helperOpen(){panel?.classList.add('open');panel?.setAttribute('aria-hidden','false');setTimeout(()=>question?.focus(),80);}
function helperClose(){panel?.classList.remove('open');panel?.setAttribute('aria-hidden','true');}
$('#helperOpen')?.addEventListener('click',helperOpen);$('#helperClose')?.addEventListener('click',helperClose);document.addEventListener('keydown',e=>{if(e.key==='Escape')helperClose();});
function chat(text,role){const el=document.createElement('div');el.className='chat-bubble '+role;el.textContent=text;messages.append(el);messages.scrollTop=messages.scrollHeight;return el;}
function quickAnswer(q){
 const s=q.toLowerCase().trim();
 if(/^(hi|hey|hello|yo|sup|good morning|good afternoon|good evening)[!. ]*$/.test(s))return "Hey! Welcome to GASMP. What are you trying to do today — join the Minecraft server, check ranks, create an account, browse the Store, or get help?";
 if(/\b(thanks|thank you|ty|thx)\b/.test(s))return "You're welcome! Have fun on GASMP. Need anything else?";
 if(/\b(join|connect|server|ip|address|minecraft|java)\b/.test(s))return "To join GASMP, open Minecraft Java Edition → Multiplayer → Add Server. Enter gasmp.srein.fun as the server address, save it, then connect. The Play and Tutorials pages also have a video and voice walkthrough.";
 if(/\b(rank|star|stars|rookie|bronze|silver|gold|platinum|diamond|master|legend|mmr)\b/.test(s))return "Arena career-star milestones are Rookie 10, Bronze 50, Silver 120, Gold 220, Platinum 350, Diamond 520, Master 750, Grandmaster 1,050, Champion 1,450 and Legend 2,000 stars. Survival ranks are separate. See the Ranks page for both.";
 if(/\b(sign.?up|register|account|login|log in|sign in|password)\b/.test(s))return "Use Sign in or Sign up in the top navigation. Registration requires an email, a 3–24 character username using letters, numbers or underscores, and a password at least 10 characters long. New accounts complete player setup in Arena.";
 if(/\b(profile|avatar|picture|pfp|minecraft name|ign)\b/.test(s))return "Open Profile and sign in to view your player identity and stats. Use the Arena to edit your avatar, display name, bio, Minecraft name and other profile details.";
 if(/\b(store|shop|crate|crates|key|keys|cosmetic|cosmetics|furniture|supporter|purchase|buy|price|payment)\b/.test(s))return "The Store page shows supporter ranks, crates, keys, cosmetics and furniture. Purchases are handled through official Discord tickets. Ask staff to confirm current prices and availability before paying.";
 if(/\b(staff|moderator|admin|owner|report|rules|cheat|hacker|abuse|support)\b/.test(s))return "For player reports, account issues or support, contact the official GASMP Discord: https://discord.gg/kENq5wwWjZ. Staff moderation tools require an approved role in Arena. Never share your password.";
 if(/\b(tutorial|guide|skin|skinsrestorer|video|voice)\b/.test(s))return "Open Tutorials for the archived join video, written connection steps, voice narration and the SkinRestorer upload guide.";
 if(/\b(discord|community|event|friend|lobby|match|arena|pvp)\b/.test(s))return "Join the official GASMP Discord at https://discord.gg/kENq5wwWjZ. Open the Arena for ranked matches, player profiles, leaderboards and community lobbies.";
 return null;
}
async function askHelper(q){
 q=String(q||'').trim();if(!q)return;chat(q,'user');question.value='';const known=quickAnswer(q),send=$('button[type=submit]',helperForm);send.disabled=true;
 const waiting=chat(known||'Thinking…','bot');
 if(known){send.disabled=false;messages.scrollTop=messages.scrollHeight;return;}
 try{const r=await fetch('/.netlify/functions/assistant',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({question:q,history:[{role:'user',content:q}]})});const data=await r.json();if(!r.ok)throw new Error(data.error||'Helper unavailable.');waiting.textContent=data.answer||'I could not find a verified answer. Contact staff in official Discord.';$('#helperMode').textContent=data.mode==='ai'?'AI connected · GASMP-aware answers':'Guide mode · Instant answers';}
 catch(_){waiting.textContent='I could not reach the guide service right now. Try again or contact staff at discord.gg/kENq5wwWjZ.';}
 finally{send.disabled=false;messages.scrollTop=messages.scrollHeight;}
}
helperForm?.addEventListener('submit',e=>{e.preventDefault();askHelper(question.value);});
$$('[data-helper]').forEach(b=>b.addEventListener('click',()=>askHelper(b.dataset.helper)));
})();