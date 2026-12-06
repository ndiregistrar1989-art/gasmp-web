(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const toast = $('#toast');
  const note = (message) => {
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(note.timer);
    note.timer = setTimeout(() => toast.classList.remove('show'), 2400);
  };

  // Persistent appearance palette and optional synthesized interface sounds.
  let palette = 'violet';
  let soundOn = false;
  try { palette = localStorage.getItem('gasmp-palette') || 'violet'; soundOn = localStorage.getItem('gasmp-sound') === 'on'; } catch (_) {}
  if (!['violet','emerald','ice','sunset'].includes(palette)) palette = 'violet';
  document.body.dataset.palette = palette;
  let audio = null;
  const soundButton = $('#soundToggle');
  function tone(freq = 520, duration = .045) {
    if (!soundOn) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audio) audio = new Ctx();
      if (audio.state === 'suspended') audio.resume();
      const oscillator = audio.createOscillator(), gain = audio.createGain();
      oscillator.type = 'sine'; oscillator.frequency.value = freq;
      gain.gain.setValueAtTime(.022, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + duration);
      oscillator.connect(gain); gain.connect(audio.destination);
      oscillator.start(); oscillator.stop(audio.currentTime + duration);
    } catch (_) {}
  }
  function showSoundState() {
    if (!soundButton) return;
    soundButton.textContent = soundOn ? '♫' : '♪';
    soundButton.title = soundOn ? 'Interface sounds on' : 'Interface sounds off';
    soundButton.setAttribute('aria-label', soundButton.title);
  }
  function setSound(value) {
    soundOn = !!value;
    try { localStorage.setItem('gasmp-sound', soundOn ? 'on' : 'off'); } catch (_) {}
    showSoundState();
    if (soundOn) tone(680, .06);
  }
  soundButton?.addEventListener('click', () => setSound(!soundOn));
  $('#settingsSound')?.addEventListener('click', () => setSound(!soundOn));
  showSoundState();
  document.addEventListener('click', e => { if (e.target.closest('button,a')) tone(430 + Math.random() * 110, .035); }, { passive: true });

  // Appearance palettes.
  const settings = $('#settingsDialog');
  $('#settingsOpen')?.addEventListener('click', () => settings?.showModal());
  $$('[data-palette]').forEach(button => button.addEventListener('click', () => {
    const next = button.dataset.palette;
    if (!['violet','emerald','ice','sunset'].includes(next)) return;
    palette = next;
    document.body.dataset.palette = next;
    try { localStorage.setItem('gasmp-palette', next); } catch (_) {}
    settings?.close();
    note('GASMP theme changed.');
  }));
  $$('[data-close-modal]').forEach(button => button.addEventListener('click', () => {
    const dialog = document.getElementById(button.dataset.closeModal);
    dialog?.close();
  }));
  [settings, $('#authDialog')].forEach(dialog => dialog?.addEventListener('click', e => {
    if (e.target === dialog) dialog.close();
  }));

  // Existing Arena login and registration endpoints; no separate accounts are created.
  const auth = $('#authDialog'), authForm = $('#gasmpAuthForm');
  let authMode = 'login';
  function setAuthMode(mode) {
    authMode = mode === 'register' ? 'register' : 'login';
    $$('[data-auth-tab]').forEach(b => b.classList.toggle('active', b.dataset.authTab === authMode));
    $('#authTitle').textContent = authMode === 'register' ? 'CREATE YOUR ACCOUNT.' : 'WELCOME BACK.';
    $('#authSub').textContent = authMode === 'register' ? 'Make your GASMP account, then finish your player setup in the Arena.' : 'Sign in to your Arena profile and player progress.';
    $('#gasmpLoginRow').hidden = authMode === 'register';
    $('#gasmpEmailRow').hidden = authMode !== 'register';
    $('#gasmpUserRow').hidden = authMode !== 'register';
    $('#gasmpLogin').required = authMode === 'login';
    $('#gasmpEmail').required = authMode === 'register';
    $('#gasmpUsername').required = authMode === 'register';
    $('#gasmpPassword').minLength = authMode === 'register' ? 10 : 0;
    $('#gasmpPassword').autocomplete = authMode === 'register' ? 'new-password' : 'current-password';
    $('#gasmpAuthMessage').textContent = '';
    $('#gasmpAuthSubmit').textContent = authMode === 'register' ? 'Create GASMP account ↗' : 'Sign in to GASMP ↗';
  }
  function openAuth(mode) { setAuthMode(mode); if (!auth?.open) auth?.showModal(); }
  $$('[data-auth]').forEach(button => button.addEventListener('click', () => openAuth(button.dataset.auth)));
  $$('[data-auth-tab]').forEach(button => button.addEventListener('click', () => setAuthMode(button.dataset.authTab)));
  authForm?.addEventListener('submit', async e => {
    e.preventDefault();
    const submit = $('#gasmpAuthSubmit'), status = $('#gasmpAuthMessage');
    submit.disabled = true;
    status.textContent = 'Connecting securely…';
    const payload = authMode === 'register'
      ? { email: $('#gasmpEmail').value.trim(), username: $('#gasmpUsername').value.trim(), password: $('#gasmpPassword').value }
      : { login: $('#gasmpLogin').value.trim(), password: $('#gasmpPassword').value };
    try {
      const response = await fetch(authMode === 'register' ? '/api/register' : '/api/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(payload)
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Unable to sign in. Please try again.');
      status.textContent = authMode === 'register' ? 'Account created. Opening player setup…' : 'Signed in. Opening your profile…';
      note(authMode === 'register' ? 'GASMP account created.' : 'Welcome back.');
      setTimeout(() => { location.href = '/arena'; }, 650);
    } catch (error) {
      status.textContent = error.message || 'Something went wrong.';
      submit.disabled = false;
    }
  });

  // Browser voice narration; it only starts after the visitor presses Play.
  const voiceText = 'Welcome to GASMP. Open Minecraft Java Edition. Choose Multiplayer, then Add Server. Enter GASMP Network as the server name and gasmp dot srein dot fun as the server address. Press Done, select GASMP, and connect. Read the server rules, meet the community, and start building. For competitive player versus player matches, your player profile, rank progress, and leaderboards, open the GASMP Arena. Have fun and make your mark.';
  const voiceBar = $('#gasmpVoiceBar');
  $('#gasmpVoicePlay')?.addEventListener('click', () => {
    if (!('speechSynthesis' in window)) return note('Voice playback is not supported in this browser.');
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(voiceText);
    utterance.rate = .94; utterance.pitch = 1;
    utterance.onstart = () => { voiceBar.hidden = false; $('#gasmpVoiceState').textContent = 'Voice guide playing…'; };
    utterance.onend = () => { $('#gasmpVoiceState').textContent = 'Voice guide finished'; };
    utterance.onerror = () => { $('#gasmpVoiceState').textContent = 'Voice guide stopped'; };
    voiceBar.hidden = false;
    $('#gasmpVoiceState').textContent = 'Starting voice guide…';
    speechSynthesis.speak(utterance);
  });
  $('#gasmpVoicePause')?.addEventListener('click', () => {
    if (!('speechSynthesis' in window)) return;
    if (speechSynthesis.paused) { speechSynthesis.resume(); $('#gasmpVoiceState').textContent = 'Voice guide playing…'; }
    else { speechSynthesis.pause(); $('#gasmpVoiceState').textContent = 'Voice guide paused'; }
  });
  $('#gasmpVoiceStop')?.addEventListener('click', () => { speechSynthesis.cancel(); voiceBar.hidden = true; });

  // GASMP Helper chat. Guide mode works without credentials; AI mode is securely proxied.
  const panel = $('#gasmpHelper'), log = $('#gasmpHelperLog'), input = $('#gasmpHelperInput'), form = $('#gasmpHelperForm');
  const history = [];
  function openHelper() { panel?.classList.add('open'); panel?.setAttribute('aria-hidden','false'); setTimeout(() => input?.focus(), 80); }
  function closeHelper() { panel?.classList.remove('open'); panel?.setAttribute('aria-hidden','true'); }
  $('#gasmpHelperOpen')?.addEventListener('click', openHelper);
  $('#gasmpHelperClose')?.addEventListener('click', closeHelper);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeHelper();
    if (e.key === '?' && !['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)) openHelper();
  });
  function addMessage(text, role) {
    const div = document.createElement('div');
    div.className = 'gasmp-msg ' + (role === 'user' ? 'user' : 'bot');
    div.textContent = text;
    log.append(div);
    log.scrollTop = log.scrollHeight;
    return div;
  }
  async function ask(question) {
    const q = String(question || '').trim();
    if (!q) return;
    addMessage(q, 'user');
    history.push({ role: 'user', content: q });
    input.value = '';
    const waiting = addMessage('Checking the GASMP guide…', 'bot');
    const send = $('button[type="submit"]', form);
    send.disabled = true;
    try {
      const response = await fetch('/.netlify/functions/assistant', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: q, history: history.slice(-8) })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Helper unavailable.');
      waiting.textContent = data.answer || 'I could not find a verified answer. Ask the staff team in Discord.';
      history.push({ role: 'assistant', content: waiting.textContent });
      $('#gasmpHelperMode').textContent = data.mode === 'ai' ? 'AI connected • GASMP-aware answers' : 'Guide mode • Instant answers';
    } catch (_) {
      waiting.textContent = 'I could not reach the guide service. Try again or contact staff at discord.gg/kENq5wwWjZ.';
    } finally {
      send.disabled = false;
      log.scrollTop = log.scrollHeight;
    }
  }
  form?.addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
  $$('[data-gasmp-question]').forEach(button => button.addEventListener('click', () => ask(button.dataset.gasmpQuestion)));
})();