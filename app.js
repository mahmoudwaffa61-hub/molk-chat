/* =========================================================
   ملك شات — chat on the browser
   accounts: Firebase Auth (email + password, same project as the game)
   live messages: MQTT over WebSocket (same free public broker as the game)
   history: retained snapshot per conversation on the broker + local copy
   ========================================================= */
const FB_CFG = {
  apiKey: "AIzaSyDZw1PxEz-ifAm41w7KYxA4TZqPxISFm2c",
  authDomain: "king-craft-81478.firebaseapp.com",
  projectId: "king-craft-81478",
  storageBucket: "king-craft-81478.firebasestorage.app",
  messagingSenderId: "802780935772",
  appId: "1:802780935772:web:2821439926b988d42b5899"
};

const MQTT_URL = 'wss://broker.hivemq.com:8884/mqtt';
const NS = 'molkchat/v1';
const LS_KEY = 'molkchat.v1';
const HIST_CAP = 150;
const PRES_TTL = 95000;

/* ---- AI Chat bot ---- */
const BOT_UID = 'ai-chat';
const BOT_NAME = 'AI Chat';
const AI_KEY_LS = 'molkchat.aikey';
const AI_MODEL_LS = 'molkchat.aimodel';
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
const AI_SYS = 'انت "AI Chat"، بوت ذكاء اصطناعي جوه تطبيق شات اسمه ملك شات، لمستخدمين مصريين. رد دايماً بالعربي المصري، بأسلوب ودود وقصير وواضح. خلي الردود في حدود ٣ جمل إلا لو المستخدم طلب تفاصيل. متقولش انك ChatGPT ولا تذكر شركة معينة.';

firebase.initializeApp(FB_CFG);
const auth = firebase.auth();

/* ---------------- state ---------------- */
let state = { me: { uid: '', name: '', user: '' }, convos: {} };
let client = null, mqttUp = false;
let openConv = null;                 // conversation id currently on screen
let presence = {};                   // uid -> {t}
let pendingUser = null;              // username waiting for a profile save
let pendingProfile = null;           // {name,user} set at signup, applied once auth lands
const subs = new Set();
const snapTimers = {};

/* ---------------- tiny helpers ---------------- */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rand = (n) => Math.random().toString(36).slice(2, 2 + n);
const now = () => Date.now();
const convIdOf = (a, b) => [a, b].sort().join('_');
const timeStr = (ts) => new Date(ts).toLocaleTimeString('ar-EG-u-nu-latn', { hour: '2-digit', minute: '2-digit' });
const dayStr = (ts) => {
  const d = new Date(ts), t = new Date(), y = new Date(Date.now() - 864e5);
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(d, t)) return 'النهاردة';
  if (same(d, y)) return 'امبارح';
  return d.toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long', year: 'numeric' });
};
function toast(msg, ms = 2600) {
  let el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), ms);
}

/* ---------------- storage ---------------- */
function saveState() {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({
      me: { name: state.me.name, user: state.me.user },
      convos: state.convos
    }));
  } catch (e) { }
}
function loadState() {
  try {
    const s = JSON.parse(localStorage.getItem(LS_KEY) || '{}');
    if (s.me) { state.me.name = s.me.name || ''; state.me.user = s.me.user || ''; }
    if (s.convos && typeof s.convos === 'object') state.convos = s.convos;
  } catch (e) { }
}
/* ---- my own stickers (kept on this device, sent inside the message) ---- */
const MY_LS = 'molkchat.mystickers';
function myStickers() {
  try { const a = JSON.parse(localStorage.getItem(MY_LS) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; }
}
function saveMyStickers(list) {
  try { localStorage.setItem(MY_LS, JSON.stringify(list)); return true; }
  catch (e) { toast('مساحة التخزين امتلت، امسح ملصق قديم الأول'); return false; }
}
function makeSticker(file) {
  return new Promise((resolve, reject) => {
    if (!file || !/^image\//.test(file.type)) return reject(new Error('not an image'));
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const S = 300;
        const cv = document.createElement('canvas');
        cv.width = S; cv.height = S;
        const ctx = cv.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, S, S);
        const scale = Math.max(S / img.width, S / img.height);
        const w = img.width * scale, h = img.height * scale;
        ctx.drawImage(img, (S - w) / 2, (S - h) / 2, w, h);
        URL.revokeObjectURL(url);
        resolve(cv.toDataURL('image/jpeg', 0.7));
      } catch (e) { reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('bad image')); };
    img.src = url;
  });
}

const aiKey = () => { try { return localStorage.getItem(AI_KEY_LS) || ''; } catch (e) { return ''; } };
const convIsBot = (id) => String(id).split('_').includes(BOT_UID);
function botConvo(create) {
  if (!uid()) return null;
  const id = convIdOf(uid(), BOT_UID);
  const c = convoOf(id, create);
  if (c) c.peer = { uid: BOT_UID, name: BOT_NAME, user: 'ai' };
  return c ? { id: id, c: c } : null;
}

function convoOf(id, create) {
  if (!state.convos[id] && create) state.convos[id] = { peer: { uid: '', name: '', user: '' }, msgs: [], out: [], unread: 0, last: 0 };
  return state.convos[id] || null;
}

/* ---------------- encryption ----------------
   Each device makes an ECDH P-256 key pair and keeps the private half in IndexedDB.
   The public half is published on the account's key topic. A conversation key is
   ECDH(my private, their public) -> AES-GCM-256, so the broker only ever carries
   ciphertext. Nothing secret ships in the site's JavaScript.
   ------------------------------------------------------------------ */
const IDB_NAME = 'molkchat.keys';
const PEER_KEYS_LS = 'molkchat.peerkeys';
const convKeys = {};
let myKeys = null;

const b64 = (buf) => {
  const bytes = new Uint8Array(buf);
  let out = '';
  for (let i = 0; i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return btoa(out);
};
const unb64 = (str) => {
  const bin = atob(str);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
};
const cryptoOK = () => !!(window.crypto && window.crypto.subtle && window.indexedDB);

function idb() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(IDB_NAME, 1);
    r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('k')) r.result.createObjectStore('k'); };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
function idbGet(k) {
  return idb().then(db => new Promise((res, rej) => {
    const t = db.transaction('k', 'readonly').objectStore('k').get(k);
    t.onsuccess = () => res(t.result);
    t.onerror = () => rej(t.error);
  }));
}
function idbSet(k, v) {
  return idb().then(db => new Promise((res, rej) => {
    const tx = db.transaction('k', 'readwrite');
    tx.objectStore('k').put(v, k);
    tx.oncomplete = () => res(true);
    tx.onerror = () => rej(tx.error);
  }));
}

async function ensureKeys() {
  if (myKeys) return myKeys;
  if (!cryptoOK()) return null;
  try {
    let st = await idbGet('me');
    if (!st || !st.priv) {
      const kp = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey']);
      st = { priv: kp.privateKey, pub: kp.publicKey };
      await idbSet('me', st);
    }
    myKeys = st;
    return st;
  } catch (e) { return null; }
}

async function myPubJwk() {
  const st = await ensureKeys();
  if (!st) return null;
  const j = await crypto.subtle.exportKey('jwk', st.pub);
  return { kty: 'EC', crv: 'P-256', x: j.x, y: j.y };
}

async function publishKey() {
  if (!client || !mqttUp || !uid()) return;
  const jwk = await myPubJwk();
  if (!jwk) return;
  client.publish(NS + '/keys/' + uid(), JSON.stringify(jwk), { qos: 1, retain: true });
}

function peerKeyCache() { try { return JSON.parse(localStorage.getItem(PEER_KEYS_LS) || '{}') || {}; } catch (e) { return {}; } }
function rememberPeerKey(u, jwk) {
  if (!u || !jwk || !jwk.x) return;
  const m = peerKeyCache();
  m[u] = { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y };
  try { localStorage.setItem(PEER_KEYS_LS, JSON.stringify(m)); } catch (e) { }
}

async function peerJwk(u) {
  const cached = peerKeyCache()[u];
  if (cached && cached.x) return cached;
  const got = await readRetained(NS + '/keys/' + u, 1500);
  if (got && got.x && got.y) { rememberPeerKey(u, got); return got; }
  return null;
}

async function convKey(peerUid) {
  if (convKeys[peerUid]) return convKeys[peerUid];
  const st = await ensureKeys();
  if (!st) return null;
  const jwk = await peerJwk(peerUid);
  if (!jwk) return null;
  const pub = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: 'P-256', x: jwk.x, y: jwk.y, ext: true }, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const key = await crypto.subtle.deriveKey({ name: 'ECDH', public: pub }, st.priv, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  convKeys[peerUid] = key;
  return key;
}

async function seal(peerUid, obj) {
  try {
    const key = await convKey(peerUid);
    if (!key) return null;
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new TextEncoder().encode(JSON.stringify(obj));
    const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, data);
    return { iv: b64(iv), ct: b64(ct) };
  } catch (e) { return null; }
}

async function unseal(peerUid, env) {
  const key = await convKey(peerUid);
  if (!key) return null;
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(env.iv) }, key, unb64(env.ct));
  return JSON.parse(new TextDecoder().decode(pt));
}

/* who a message in this conversation is encrypted to */
function convPeerUid(id) {
  if (convIsBot(id)) return uid();
  const c = convoOf(id);
  return c && c.peer ? c.peer.uid : '';
}

/* ---------------- MQTT ---------------- */
function connectMqtt() {
  if (client) return;
  client = mqtt.connect(MQTT_URL, {
    clientId: 'mc_' + rand(12), clean: true, connectTimeout: 9000,
    reconnectPeriod: 3000, keepalive: 30
  });
  client.on('connect', () => {
    mqttUp = true;
    subs.clear();
    wireSubs();
    publishPresence();
    publishProfile();
    publishKey();
    flushOutbox();
  });
  client.on('close', () => { mqttUp = false; });
  client.on('error', () => { });
  client.on('message', onMqtt);
}

function sub(topic) {
  if (!client || !mqttUp) return;
  if (subs.has(topic)) return;
  subs.add(topic);
  client.subscribe(topic, { qos: 1 }, () => { });
}

function wireSubs() {
  if (!uid()) return;
  sub(NS + '/dir/i/' + uid());
  sub(NS + '/keys/' + uid());
  Object.keys(state.convos).forEach(id => {
    const c = state.convos[id];
    sub(NS + '/dm/' + id);
    sub(NS + '/h/' + id);
    if (c.peer.uid) { sub(NS + '/pres/' + c.peer.uid); sub(NS + '/keys/' + c.peer.uid); }
  });
}

function publishPresence() {
  if (!client || !mqttUp || !uid()) return;
  client.publish(NS + '/pres/' + uid(), JSON.stringify({ on: 1, t: now() }), { qos: 0, retain: true });
}

/* one-shot read of a retained topic */
function readRetained(topic, ms = 1400) {
  return new Promise(resolve => {
    if (!client || !mqttUp) return resolve(null);
    let got = null, done = false;
    const h = (t, p) => { if (t === topic && !done) { try { got = JSON.parse(p.toString() || 'null'); } catch (e) { } } };
    client.on('message', h);
    client.subscribe(topic, { qos: 1 });
    setTimeout(() => { done = true; client.removeListener('message', h); resolve(got); }, ms);
  });
}

function waitMqtt(ms = 6000) {
  return new Promise(res => {
    if (mqttUp) return res(true);
    const t0 = now();
    const iv = setInterval(() => {
      if (mqttUp || now() - t0 > ms) { clearInterval(iv); res(mqttUp); }
    }, 100);
  });
}

/* a username -> {u,n} lookup, with retries (the free broker can drop a subscribe) */
async function lookupUser(username) {
  await waitMqtt();
  for (let i = 0; i < 3; i++) {
    const r = await readRetained(NS + '/dir/u/' + username, 1500);
    if (r && r.u) return r;
    await new Promise(x => setTimeout(x, 500));
  }
  return null;
}

function publishSnapshot(convId, immediate) {
  const c = convoOf(convId);
  if (!c) return;
  clearTimeout(snapTimers[convId]);
  const go = () => {
    if (!client || !mqttUp) return;
    let kept = 0;
    const m = c.msgs.filter(x => !x.pending).slice(-HIST_CAP).map(x => {
      const o = { id: x.id, f: x.f, n: x.n, k: x.k, x: x.x, ts: x.ts };
      if (x.e === '1') { o.e = '1'; o.iv = x.iv; o.ct = x.ct; delete o.x; delete o.k; }
      else if (x.i) { if (kept < 8) { o.i = x.i; kept++; } else { o.x = 'custom'; } }
      return o;
    });
    let payload = JSON.stringify({ m });
    while (payload.length > 200000) {
      const withImg = m.filter(o => o.i).pop();
      if (!withImg) break;
      delete withImg.i; withImg.x = 'custom';
      payload = JSON.stringify({ m });
    }
    client.publish(NS + '/h/' + convId, payload, { qos: 1, retain: true });
  };
  if (immediate) go(); else snapTimers[convId] = setTimeout(go, 1200);
}

/* ---------------- auth ---------------- */
function uid() { return state.me.uid; }

auth.onAuthStateChanged(user => {
  if (user) {
    state.me.uid = user.uid;
    if (user.displayName && !state.me.name) state.me.name = user.displayName;
    afterLogin();
  } else {
    state.me.uid = '';
    openConv = null;
    $('fEmail').value = ''; $('fPass').value = ''; $('fName').value = ''; $('fUser').value = '';
    setAuthMode('login');
    show('auth');
  }
});

async function afterLogin() {
  show('list');
  renderList();
  wireSubs();
  publishPresence();
  ensureKeys().then(() => publishKey());
  flushOutbox();

  if (pendingProfile) {
    state.me.name = pendingProfile.name;
    state.me.user = pendingProfile.user;
    pendingProfile = null;
    saveState();
    publishProfile();
    renderList();
    return;
  }

  const prof = await readRetained(NS + '/dir/i/' + uid());
  if (prof && prof.un) {
    state.me.user = prof.un;
    if (prof.n && !state.me.name) state.me.name = prof.n;
    saveState();
  } else if (state.me.user) {
    publishProfile();
  } else {
    await new Promise(r => setTimeout(r, 900));
    if (state.me.user) publishProfile();
    else if (!pendingProfile) askUsername();
  }
  renderList();
  if (pendingUser) { const u = pendingUser; pendingUser = null; startChatWithUser(u); }
}

function publishProfile() {
  if (!client || !mqttUp || !uid() || !state.me.user) return;
  const body = { u: uid(), n: state.me.name || state.me.user, t: now() };
  client.publish(NS + '/dir/u/' + state.me.user, JSON.stringify(body), { qos: 1, retain: true });
  client.publish(NS + '/dir/i/' + uid(), JSON.stringify({ un: state.me.user, n: body.n, t: now() }), { qos: 1, retain: true });
}

/* ---------------- screens ---------------- */
function show(name) {
  ['auth', 'list', 'chat'].forEach(s => {
    const el = $(s);
    el.classList.toggle('hidden', s !== name);
  });
  if (name !== 'chat') hidePanels();
}

function hidePanels() {
  $('emojiPanel').classList.add('hidden');
  $('stickerPanel').classList.add('hidden');
}

/* ---------------- auth form ---------------- */
let authMode = 'login';
function setAuthMode(mode) {
  authMode = mode;
  document.querySelectorAll('.tabs button').forEach(x => x.classList.toggle('on', x.dataset.tab === mode));
  $('fName').classList.toggle('hide', mode !== 'signup');
  $('fUser').classList.toggle('hide', mode !== 'signup');
  $('authBtn').textContent = mode === 'signup' ? 'اعمل الحساب' : 'دخول';
  $('fPass').setAttribute('autocomplete', mode === 'signup' ? 'new-password' : 'current-password');
  $('authErr').textContent = '';
}
document.querySelectorAll('.tabs button').forEach(b => {
  b.addEventListener('click', () => setAuthMode(b.dataset.tab));
});

$('authForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('fEmail').value.trim();
  const pass = $('fPass').value;
  const name = $('fName').value.trim();
  const user = $('fUser').value.trim().toLowerCase();
  const err = $('authErr');
  err.textContent = '';
  if (!email || !pass) { err.textContent = 'اكتب الإيميل والباسورد'; return; }
  if (pass.length < 6) { err.textContent = 'الباسورد لازم ٦ حروف على الأقل'; return; }
  $('authBtn').disabled = true;
  try {
    if (authMode === 'signup') {
      if (!name) throw new Error('اكتب اسمك');
      if (!/^[a-z0-9_]{3,16}$/.test(user)) throw new Error('اسم المستخدم ٣ لـ ١٦ حرف إنجليزي أو أرقام أو _');
      const taken = await lookupUser(user);
      if (taken && taken.u) throw new Error('اسم المستخدم ده محجوز، اختار غيره');
      pendingProfile = { name: name, user: user };
      const cred = await auth.createUserWithEmailAndPassword(email, pass);
      try { await cred.user.updateProfile({ displayName: name }); } catch (e) { }
      state.me.name = name; state.me.user = user;
      saveState(); publishProfile();
      renderList();
    } else {
      const cred = await auth.signInWithEmailAndPassword(email, pass);
      if (cred.user.displayName && !state.me.name) { state.me.name = cred.user.displayName; saveState(); }
    }
  } catch (ex) {
    err.textContent = authError(ex);
  } finally {
    $('authBtn').disabled = false;
  }
});

function authError(ex) {
  const c = (ex && ex.code) || '';
  if (c === 'auth/invalid-email') return 'الإيميل مش صح';
  if (c === 'auth/email-already-in-use') return 'الإيميل ده معمول بيه حساب قبل كده، سجل دخول';
  if (c === 'auth/weak-password') return 'الباسورد ضعيف، خليه ٦ حروف على الأقل';
  if (c === 'auth/user-not-found' || c === 'auth/wrong-password' || c === 'auth/invalid-credential' || c === 'auth/invalid-login-credentials') return 'الإيميل أو الباسورد غلط';
  if (c === 'auth/too-many-requests') return 'محاولات كتير، استنى شوية وحاول تاني';
  if (c === 'auth/network-request-failed') return 'النت قطع، حاول تاني';
  return (ex && ex.message) ? ex.message : 'حصلت مشكلة، حاول تاني';
}

/* ---------------- list screen ---------------- */
function convoArray() {
  return Object.entries(state.convos)
    .map(([id, c]) => ({ id, c }))
    .filter(x => x.c.peer && x.c.peer.uid)
    .sort((a, b) => (b.c.last || 0) - (a.c.last || 0));
}

function renderList() {
  $('meName').textContent = state.me.name || 'أنا';
  $('meAvatar').textContent = (state.me.name || 'أ').slice(0, 1).toUpperCase();
  $('meUser').textContent = state.me.user ? '@' + state.me.user : 'اختار اسم المستخدم';
  const wrap = $('convos');
  const list = convoArray();
  const bot = botConvo(true);
  if (bot) {
    const hit = list.find(x => x.id === bot.id);
    if (hit) hit.bot = true;
    else list.unshift({ id: bot.id, c: bot.c, bot: true });
    list.sort((a, b) => (b.bot ? 1 : 0) - (a.bot ? 1 : 0) || (b.c.last || 0) - (a.c.last || 0));
  }
  $('emptyList').classList.toggle('hidden', list.length > 0);
  wrap.innerHTML = list.map(({ id, c, bot: isBot }) => {
    const last = c.msgs[c.msgs.length - 1];
    const pv = !last ? 'ابدأ الكلام'
      : last.pending ? '⏳ مستنية المفتاح'
        : last.locked ? '🔒 رسالة مشفرة'
          : (last.e === '1' && last.x == null) ? '🔒 رسالة'
            : last.k === 'sticker' ? '🏷️ ملصق'
              : last.x;
    const mine = last && last.f === uid() ? 'أنت: ' : '';
    return `<div class="convo" data-id="${esc(id)}">
      <div class="avatar${isBot ? ' bot' : ''}">${isBot ? 'AI' : esc((c.peer.name || c.peer.user || '؟').slice(0, 1).toUpperCase())}</div>
      <div class="mid">
        <div class="nm">${esc(c.peer.name || c.peer.user)}</div>
        <div class="pv">${esc(mine + pv)}</div>
      </div>
      <div class="rt">
        <div class="tm">${last ? timeStr(last.ts) : ''}</div>
        ${c.unread ? `<div class="badge">${c.unread}</div>` : ''}
      </div>
    </div>`;
  }).join('');
  wrap.querySelectorAll('.convo').forEach(el => el.addEventListener('click', () => openChat(el.dataset.id)));
}

/* ---------------- new chat ---------------- */
function askNewChat() {
  openModal('محادثة جديدة', 'اكتب اسم المستخدم بتاع صاحبك (اللي عمل بيه حساب).', 'اسم المستخدم', '', async (val) => {
    const u = val.trim().toLowerCase().replace(/^@/, '');
    if (!/^[a-z0-9_]{3,16}$/.test(u)) { toast('اسم المستخدم ٣ لـ ١٦ حرف إنجليزي'); return false; }
    return startChatWithUser(u);
  });
}

async function startChatWithUser(username) {
  if (!username) return false;
  if (state.me.user && username === state.me.user) { toast('ده اسمك انت 😄'); return false; }
  toast('بدور على ' + username + '…', 1400);
  const found = await lookupUser(username);
  if (!found || !found.u) { toast('مفيش حد بالاسم ده'); return false; }
  if (found.u === uid()) { toast('ده انت'); return false; }
  const id = convIdOf(uid(), found.u);
  const c = convoOf(id, true);
  c.peer = { uid: found.u, name: found.n || username, user: username };
  saveState(); wireSubs();
  openChat(id);
  return true;
}

/* ---------------- chat screen ---------------- */
function openChat(id) {
  const c = convoOf(id);
  if (!c) return;
  openConv = id;
  c.unread = 0;
  saveState();
  $('peerName').textContent = c.peer.name || c.peer.user || 'محادثة';
  renderPresence();
  renderChat();
  show('chat');
  hidePanels();
  sub(NS + '/dm/' + id);
  sub(NS + '/h/' + id);
  if (c.peer.uid) sub(NS + '/pres/' + c.peer.uid);
  publishPresence();
  flushOutbox(id);
  renderList();
  if (convIsBot(id) && !aiKey()) setTimeout(askAiKey, 500);
}

function renderPresence() {
  const c = openConv ? convoOf(openConv) : null;
  const el = $('peerStat');
  if (!c) { el.textContent = ''; return; }
  if (convIsBot(openConv)) {
    const busy = !!typing[openConv];
    el.textContent = busy ? 'بيكتب…' : (aiKey() ? 'شات ذكي · جاهز' : 'محتاج مفتاح جوجل');
    el.classList.toggle('on', !!aiKey());
    return;
  }
  const p = presence[c.peer.uid];
  const on = p && (now() - p.t) < PRES_TTL;
  el.textContent = on ? 'متصل دلوقتي' : ('@' + (c.peer.user || ''));
  el.classList.toggle('on', !!on);
}

function renderChat() {
  const c = convoOf(openConv);
  const box = $('msgs');
  if (!c) return;
  const isBot = convIsBot(openConv);
  const msgs = c.msgs;
  let html = '';
  if (isBot) {
    html += `<div class="keybar"><button id="keyBarBtn">${aiKey() ? '🔑 مفتاح جوجل متسجل · تغيير' : '🔑 حط مفتاح جوجل عشان AI Chat يرد'}</button></div>`;
  }
  if (!msgs.length) {
    html += `<div id="noMsgs">${isBot ? 'اسأل AI Chat أي حاجة، هو بيرد هنا زي أي حد تاني.' : 'مفيش رسايل لسه.<br>اكتب أول رسالة 👋'}</div>`;
  }
  let lastDay = '';
  msgs.forEach(m => {
    const d = dayStr(m.ts);
    if (d !== lastDay) { html += `<div class="day">${esc(d)}</div>`; lastDay = d; }
    const mine = m.f === uid();
    if (m.locked) {
      html += `<div class="row ${mine ? 'me' : ''}"><div class="bub locked">🔒 رسالة مشفرة، مش مفتوحة على الجهاز ده<span class="mt">${timeStr(m.ts)}</span></div></div>`;
      return;
    }
    if (m.e === '1' && m.x == null) {
      html += `<div class="row ${mine ? 'me' : ''}"><div class="bub">…<span class="mt">${timeStr(m.ts)}</span></div></div>`;
      return;
    }
    if (m.k === 'sticker') {
      const s = stickerById(m.x);
      const imgSrc = m.i ? m.i : stickerSrc(m.x);
      const capHtml = m.i ? '' : `<div class="cap">${esc(s ? s.label : 'ملصق')}</div>`;
      html += `<div class="row ${mine ? 'me' : ''}"><div class="bub sticker">
        <img src="${imgSrc}" alt="ملصق" draggable="false">
        ${capHtml}
        <div class="mt">${timeStr(m.ts)}${mine ? (m.pending ? '<span class="tick pending">⏳</span>' : (m.ack ? '<span class="tick">✓✓</span>' : '<span class="tick">✓</span>')) : ''}</div>
      </div></div>`;
    } else {
      html += `<div class="row ${mine ? 'me' : ''}"><div class="bub">${esc(m.x)}<span class="mt">${timeStr(m.ts)}${mine ? (m.pending ? '<span class="tick pending">⏳</span>' : (m.ack ? '<span class="tick">✓✓</span>' : '<span class="tick">✓</span>')) : ''}</span></div></div>`;
    }
  });
  if (typing[openConv]) {
    html += `<div class="row"><div class="bub typingbub">بيكتب<span class="dots"><i>.</i><i>.</i><i>.</i></span></div></div>`;
  }
  box.innerHTML = html;
  const kb = box.querySelector('#keyBarBtn');
  if (kb) kb.addEventListener('click', askAiKey);
  box.scrollTop = box.scrollHeight;
}

/* ---------------- sending ---------------- */
async function sendMessage(kind, value, extra) {
  const c = convoOf(openConv);
  if (!c || !client || !mqttUp) { toast('النت لسه بيوصل، حاول كمان لحظة'); return; }
  const id = openConv;
  const m = Object.assign({ id: rand(16), f: uid(), n: state.me.name || state.me.user, k: kind, x: value, ts: now() }, extra || {});
  c.msgs.push(m);
  c.last = m.ts;
  c.out = (c.out || []).filter(Boolean);
  c.out.push(m.id);
  saveState();
  renderChat();
  renderList();
  await deliver(m, id);
  if (convIsBot(id) && kind === 'text') aiReply(id);
}

/* encrypt, then publish. If the other side's key has not arrived yet the message is
   kept, shown as waiting, and sent the moment their key shows up. */
async function deliver(m, id) {
  const c = convoOf(id);
  if (!c) return;
  const peer = convPeerUid(id);
  const env = peer ? await seal(peer, { k: m.k, x: m.x, i: m.i || null, n: m.n }) : null;
  if (!env) {
    m.pending = 1;
    saveState();
    if (openConv === id) renderChat();
    if (peer && peer !== uid()) { sub(NS + '/keys/' + peer); watchForPeerKey(id, peer); }
    return;
  }
  m.pending = 0;
  m.e = '1';
  m.iv = env.iv;
  m.ct = env.ct;
  saveState();
  const out = { id: m.id, f: m.f, ts: m.ts, e: '1', iv: env.iv, ct: env.ct };
  if (client && mqttUp) client.publish(NS + '/dm/' + id, JSON.stringify(out), { qos: 1 });
  publishSnapshot(id, true);
  if (openConv === id) renderChat();
  renderList();
}

const keyWatch = {};
function watchForPeerKey(id, peer) {
  if (keyWatch[id]) return;
  let tries = 0;
  const tick = async () => {
    const jwk = await peerJwk(peer);
    if (jwk) {
      delete keyWatch[id];
      delete convKeys[peer];
      const c = convoOf(id);
      if (c) {
        const pend = c.msgs.filter(m => m.pending && m.f === uid());
        for (const m of pend) await deliver(m, id);
      }
      return;
    }
    tries++;
    if (tries === 4) toast('صاحبك لسه مفتوحش النسخة الجديدة. الرسالة محفوظة وهتتبعت أول ما يفتح.', 4500);
    if (tries > 24) { delete keyWatch[id]; return; }
    keyWatch[id] = setTimeout(tick, 2500);
  };
  keyWatch[id] = setTimeout(tick, 1200);
}

function onPeerKey(peerUid, jwk) {
  if (!peerUid || !jwk || !jwk.x) return;
  rememberPeerKey(peerUid, jwk);
  delete convKeys[peerUid];
  Object.entries(state.convos).forEach(([id, c]) => {
    if (c.peer && c.peer.uid === peerUid) {
      c.msgs.filter(m => m.pending && m.f === uid()).forEach(m => deliver(m, id));
    }
  });
}

function flushOutbox(onlyId) {
  if (!client || !mqttUp || !uid()) return;
  Object.entries(state.convos).forEach(([id, c]) => {
    if (onlyId && id !== onlyId) return;
    if (!c.out || !c.out.length) return;
    const p = presence[c.peer.uid];
    const online = p && (now() - p.t) < PRES_TTL;
    if (!online && onlyId !== id) return;
    c.out.slice().forEach(mid => {
      const m = c.msgs.find(x => x.id === mid);
      if (!m) return;
      if (m.pending) { deliver(m, id); return; }
      if (m.e === '1' && m.iv && m.ct) {
        client.publish(NS + '/dm/' + id, JSON.stringify({ id: m.id, f: m.f, ts: m.ts, e: '1', iv: m.iv, ct: m.ct }), { qos: 1 });
        return;
      }
      const outMsg = { id: m.id, f: m.f, n: m.n, k: m.k, x: m.x, ts: m.ts };
      if (m.i) outMsg.i = m.i;
      client.publish(NS + '/dm/' + id, JSON.stringify(outMsg), { qos: 1 });
    });
  });
}

/* ---------------- inbound ---------------- */
function onMqtt(topic, payload) {
  if (!topic.startsWith(NS + '/')) return;
  const parts = topic.split('/');
  const kind = parts[2], id = parts[3];
  let d = null;
  try { d = JSON.parse(payload.toString() || 'null'); } catch (e) { return; }
  if (!d) return;
  if (kind === 'pres') { onPresence(id, d); return; }
  if (kind === 'keys') { if (id !== uid()) onPeerKey(id, d); return; }
  if (kind === 'dm') { onDm(id, d); return; }
  if (kind === 'h') { onSnap(id, d); return; }
}

function onPresence(peerUid, d) {
  if (peerUid === uid()) return;
  const was = presence[peerUid] && (now() - presence[peerUid].t) < PRES_TTL;
  presence[peerUid] = { t: d.t || now(), on: !!d.on };
  const isNow = (now() - presence[peerUid].t) < PRES_TTL;
  if (openConv) {
    const c = convoOf(openConv);
    if (c && c.peer.uid === peerUid) renderPresence();
  }
  if (isNow && !was) flushOutbox();
}

function onDm(id, d) {
  const c = convoOf(id, true);
  if (d.ack) {
    const m = c.msgs.find(x => x.id === d.ack);
    if (m && !m.ack) { m.ack = 1; saveState(); if (openConv === id) renderChat(); }
    c.out = (c.out || []).filter(x => x !== d.ack);
    saveState();
    return;
  }
  if (!d.id || !d.f) return;
  if (c.msgs.some(x => x.id === d.id)) {
    if (d.f !== uid() && client && mqttUp) client.publish(NS + '/dm/' + id, JSON.stringify({ ack: d.id }), { qos: 0 });
    return;
  }
  // peer unknown (first message of a new conversation)
  if (!c.peer.uid) {
    c.peer = { uid: d.f, name: d.n || 'صاحبك', user: '' };
    sub(NS + '/pres/' + d.f);
    readRetained(NS + '/dir/i/' + d.f).then(p => {
      if (p && p.un) { c.peer.user = p.un; if (p.n) c.peer.name = p.n; saveState(); renderList(); if (openConv === id) $('peerName').textContent = c.peer.name; }
    });
  }
  const isEnv = d.e === '1' && d.iv && d.ct;
  const msg = { id: d.id, f: d.f, n: d.n || '', ts: d.ts || now(), ack: 1 };
  if (isEnv) { msg.e = '1'; msg.iv = d.iv; msg.ct = d.ct; }
  else {
    msg.k = d.k === 'sticker' ? 'sticker' : 'text';
    msg.x = String(d.x == null ? '' : d.x).slice(0, 2000);
    if (typeof d.i === 'string' && d.i.slice(0, 11) === 'data:image/' && d.i.length < 90000) msg.i = d.i;
  }
  c.msgs.push(msg);
  if (isEnv) decryptMsg(id, msg);
  c.msgs.sort((a, b) => a.ts - b.ts);
  c.last = Math.max(c.last || 0, msg.ts);
  if (d.f !== uid()) {
    if (client && mqttUp) client.publish(NS + '/dm/' + id, JSON.stringify({ ack: d.id }), { qos: 0 });
    if (openConv !== id) c.unread = (c.unread || 0) + 1;
  }
  saveState();
  if (openConv === id) { renderChat(); renderPresence(); }
  renderList();
  publishSnapshot(id, true);
  if (convIsBot(id) && d.f !== BOT_UID && aiKey()) aiReply(id);
}

async function decryptMsg(id, m) {
  const peer = convPeerUid(id);
  try {
    const pt = peer ? await unseal(peer, m) : null;
    if (!pt) { m.locked = 1; }
    else {
      m.k = pt.k === 'sticker' ? 'sticker' : 'text';
      m.x = String(pt.x == null ? '' : pt.x).slice(0, 2000);
      if (pt.i) m.i = pt.i;
      if (pt.n && !m.n) m.n = pt.n;
    }
  } catch (e) { m.locked = 1; }
  saveState();
  if (openConv === id) renderChat();
  renderList();
}

function onSnap(id, d) {
  if (!d.m || !Array.isArray(d.m)) return;
  const c = convoOf(id, true);
  let changed = false;
  d.m.forEach(m => {
    if (!m || !m.id || !m.f) return;
    if (c.msgs.some(x => x.id === m.id)) return;
    const sm = { id: m.id, f: m.f, n: m.n || '', ts: m.ts || now(), ack: 1 };
    if (m.e === '1' && m.iv && m.ct) { sm.e = '1'; sm.iv = m.iv; sm.ct = m.ct; }
    else {
      sm.k = m.k === 'sticker' ? 'sticker' : 'text';
      sm.x = String(m.x == null ? '' : m.x).slice(0, 2000);
      if (typeof m.i === 'string' && m.i.slice(0, 11) === 'data:image/' && m.i.length < 90000) sm.i = m.i;
    }
    c.msgs.push(sm);
    if (sm.e) decryptMsg(id, sm);
    if (!c.peer.uid && m.f !== uid()) {
      c.peer = { uid: m.f, name: m.n || 'صاحبك', user: '' };
      readRetained(NS + '/dir/i/' + m.f).then(p => { if (p && p.un) { c.peer.user = p.un; saveState(); renderList(); } });
    }
    changed = true;
  });
  if (!changed) return;
  c.msgs.sort((a, b) => a.ts - b.ts);
  c.last = c.msgs.length ? c.msgs[c.msgs.length - 1].ts : 0;
  saveState();
  if (openConv === id) renderChat();
  renderList();
}

/* ---------------- AI Chat bot ---------------- */
const typing = {};
const aiBusy = {};
const AI_MODELS_LS = 'molkchat.aimodels3';

function aiError(status, data) {
  const e = new Error(((data && data.error && data.error.message) || ('HTTP ' + status)));
  e.status = status;
  e.code = (data && data.error && data.error.status) || '';
  return e;
}

function aiErrorText(e) {
  const code = String((e && e.code) || '');
  const status = e && e.status;
  const msg = String((e && e.message) || '');
  let why;
  if (code === 'API_KEY_INVALID' || /API key not valid/i.test(msg)) why = 'جوجل رافض المفتاح نفسه';
  else if (status === 403 || code === 'PERMISSION_DENIED') why = 'المفتاح مالوش صلاحية على Gemini';
  else if (status === 429 || code === 'RESOURCE_EXHAUSTED') why = 'الحد المجاني خلص مؤقتاً، استنى دقيقة وجرب تاني';
  else if (status === 404 || code === 'NOT_FOUND') why = 'الموديل مش متاح للمفتاح ده';
  else if (code.indexOf('EMPTY') === 0) why = 'جوجل رد من غير كلام (' + code.slice(6) + ')';
  else if (status === 400) why = 'جوجل رفض الطلب';
  else if (/Failed to fetch|NetworkError|Load failed|ERR_/i.test(msg)) why = 'مش قادر أوصل لجوجل من المتصفح';
  else why = 'حصلت مشكلة';
  const tag = code ? ' · ' + code.slice(0, 40) : (status ? ' · ' + status : '');
  return 'معلش، مش قادر أرد دلوقتي: ' + why + tag;
}

/* ask Google which models this key can actually use, best first */
async function aiModels(key) {
  try {
    const cached = JSON.parse(localStorage.getItem(AI_MODELS_LS) || 'null');
    if (Array.isArray(cached) && cached.length) return cached;
  } catch (e) { }
  const r = await fetch(GEMINI + '/models?key=' + encodeURIComponent(key));
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw aiError(r.status, d);
  const names = (d.models || [])
    .filter(m => (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0)
    .map(m => String(m.name || '').replace(/^models\//, ''))
    .filter(Boolean);
  const order = [];
  // Google retires models for new keys: 2.5-flash and 2.0-flash now answer 404 to a fresh key.
  ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3-flash-preview'].forEach(n => { if (names.indexOf(n) >= 0) order.push(n); });
  names.forEach(n => { if (/flash-lite/.test(n) && order.indexOf(n) < 0) order.push(n); });
  names.forEach(n => { if (/flash/.test(n) && order.indexOf(n) < 0 && !/image|tts|audio|live|computer/.test(n)) order.push(n); });
  if (!order.length) names.slice(0, 3).forEach(n => order.push(n));
  if (!order.length) { const e = new Error('no model'); e.code = 'NO_MODEL'; throw e; }
  try { localStorage.setItem(AI_MODELS_LS, JSON.stringify(order)); } catch (e) { }
  return order;
}

async function aiGenerate(key, model, contents) {
  const url = GEMINI + '/models/' + model + ':generateContent?key=' + encodeURIComponent(key);
  const payload = JSON.stringify({
    systemInstruction: { parts: [{ text: AI_SYS }] },
    contents: contents,
    generationConfig: { temperature: 0.9, maxOutputTokens: 900 }
  });
  const call = async () => {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload });
    const d = await r.json().catch(() => ({}));
    return { r, d };
  };
  const res = await call();
  if (!res.r.ok) throw aiError(res.r.status, res.d);
  const pick = (x) => {
    const c = (x.candidates || [])[0] || {};
    return { text: ((c.content && c.content.parts) || []).map(p => p.text || '').join('').trim(), finish: c.finishReason || '' };
  };
  let got = pick(res.d);
  if (!got.text) {
    const second = await call();
    if (!second.r.ok) throw aiError(second.r.status, second.d);
    got = pick(second.d);
    if (!got.text) { const e = aiError(200, second.d); e.code = 'EMPTY:' + (got.finish || 'unknown'); throw e; }
  }
  return got.text;
}

function askAiKey() {
  openModal('مفتاح AI Chat',
    'الصق مفتاح جوجل هنا مرة واحدة. بتجيبه مجاناً من aistudio.google.com/apikey (بحساب جوجل، من غير بطاقة). المفتاح بيتخزن على الجهاز ده بس ومش بيتبعت لحد.',
    'AIza…', '', async (val) => {
      const k = val.trim();
      if (k.length < 20) { toast('المفتاح قصير، اتأكد إنك نسخته كله'); return false; }
      try {
        localStorage.removeItem(AI_MODEL_LS);
        localStorage.removeItem(AI_MODELS_LS);
        await aiModels(k);
      } catch (e) {
        toast('المفتاح مش مقبول: ' + aiErrorText(e));
        return false;
      }
      try { localStorage.setItem(AI_KEY_LS, k); } catch (e) { }
      toast('تمام، AI Chat جاهز');
      if (openConv) { renderChat(); renderPresence(); }
      const c = openConv ? convoOf(openConv) : null;
      if (c && convIsBot(openConv) && c.msgs.length) aiReply(openConv);
      return true;
    });
}

async function aiReply(id) {
  if (aiBusy[id]) return;
  const key = aiKey();
  const c = convoOf(id);
  if (!key || !c) return;
  const thread = c.msgs.filter(m => m.k === 'text' && String(m.x || '').trim()).slice(-14);
  if (!thread.length) return;
  aiBusy[id] = true;
  typing[id] = true;
  if (openConv === id) { renderChat(); renderPresence(); }
  let out = '';
  try {
    const models = await aiModels(key);
    const contents = thread.map(m => ({ role: m.f === BOT_UID ? 'model' : 'user', parts: [{ text: m.x }] }));
    while (contents.length && contents[0].role === 'model') contents.shift();
    if (!contents.length) throw Object.assign(new Error('no user turn'), { code: 'NO_TURN' });
    let lastErr = null;
    for (let i = 0; i < Math.min(4, models.length); i++) {
      try {
        out = await aiGenerate(key, models[i], contents);
        if (out) break;
      } catch (e) {
        lastErr = e;
        if (e.status === 404 || e.status === 503 || e.code === 'NOT_FOUND' || e.code === 'UNAVAILABLE') continue;
        throw e;
      }
    }
    if (!out) throw lastErr || Object.assign(new Error('empty'), { code: 'EMPTY' });
  } catch (e) {
    try { console.error('[AI Chat]', (e && e.code) || '', (e && e.status) || '', (e && e.message) || ''); } catch (_) { }
    out = aiErrorText(e);
  }
  aiBusy[id] = false;
  typing[id] = false;
  const reply = { id: rand(16), f: BOT_UID, n: BOT_NAME, k: 'text', x: String(out).slice(0, 2000), ts: now(), ack: 1 };
  const cc = convoOf(id);
  if (cc) {
    cc.msgs.push(reply);
    cc.last = reply.ts;
    saveState();
    const env = await seal(convPeerUid(id) || uid(), { k: 'text', x: reply.x, n: reply.n });
    if (env) { reply.e = '1'; reply.iv = env.iv; reply.ct = env.ct; }
    if (client && mqttUp) {
      const out = env
        ? { id: reply.id, f: BOT_UID, ts: reply.ts, e: '1', iv: env.iv, ct: env.ct }
        : { id: reply.id, f: BOT_UID, n: reply.n, k: 'text', x: reply.x, ts: reply.ts };
      client.publish(NS + '/dm/' + id, JSON.stringify(out), { qos: 1 });
    }
    publishSnapshot(id, true);
  }
  if (openConv === id) { renderChat(); renderPresence(); }
  renderList();
}

/* ---------------- composer ---------------- */
$('btnSend').addEventListener('click', () => {
  const el = $('inp');
  const txt = el.value.trim();
  if (!txt) return;
  sendMessage('text', txt.slice(0, 2000));
  el.value = '';
  el.style.height = 'auto';
  el.focus();
});
$('inp').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && !e.shiftKey && window.innerWidth > 700) { e.preventDefault(); $('btnSend').click(); }
});
$('inp').addEventListener('input', (e) => {
  const el = e.target;
  el.style.height = 'auto';
  el.style.height = Math.min(el.scrollHeight, 110) + 'px';
});
$('btnBack').addEventListener('click', () => {
  openConv = null;
  show('list');
  renderList();
});
$('btnNew').addEventListener('click', askNewChat);
$('btnOut').addEventListener('click', async () => {
  if (!confirm('تخرج من الحساب؟')) return;
  await auth.signOut();
});
$('btnShare').addEventListener('click', async () => {
  const link = location.origin + location.pathname + (state.me.user ? '?u=' + state.me.user : '');
  const txt = state.me.user
    ? `تعالى نكلم بعض على ملك شات 💬\nاسم المستخدم بتاعي: ${state.me.user}\n${link}`
    : link;
  try {
    if (navigator.share) await navigator.share({ text: txt });
    else { await navigator.clipboard.writeText(txt); toast('اتنسخ ✅'); }
  } catch (e) { }
});
$('peerName').parentElement.addEventListener('click', () => {
  const c = openConv ? convoOf(openConv) : null;
  if (c && c.peer.user) { navigator.clipboard && navigator.clipboard.writeText('@' + c.peer.user); toast('@' + c.peer.user + ' اتنسخ'); }
});

/* ---------------- emoji + stickers ---------------- */
const EMOJI = {
  'وجوه': ['😀','😃','😄','😁','😆','😅','😂','🤣','😊','😇','🙂','🙃','😉','😌','😍','🥰','😘','😗','😙','😚','😋','😛','😝','😜','🤪','🤨','🧐','🤓','😎','🥳','😏','😒','😞','😔','😟','😕','🙁','☹️','😣','😖','😫','😩','🥺','😢','😭','😤','😠','😡','🤬','🤯','😳','🥵','🥶','😱','😨','😰','😥','😓','🤗','🤔','🤭','🤫','🤥','😶','😐','😑','😬','🙄','😯','😦','😧','😮','😲','🥱','😴','🤤','😪','😵','🤐','🥴','🤢','🤮','🤧','😷','🤒','🤕'],
  'إيدين': ['👍','👎','👌','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','👇','☝️','✋','🤚','🖐️','🖖','👋','🤝','🙏','💪','👏','🙌','👐','🤲','🤜','🤛','✊','👊','🫶','💅'],
  'قلوب': ['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣️','💕','💞','💓','💗','💖','💘','💝','💟','♥️','💋','🔥','✨','⭐','🌟','💫','💥','💯'],
  'حيوانات': ['🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🐔','🐧','🐦','🦅','🦉','🐺','🐗','🐴','🦄','🐝','🦋','🐌','🐞','🐢','🐍','🦖','🐙','🦈','🐬','🐳','🐊','🦂','🦀','🐠'],
  'أكل': ['🍏','🍎','🍐','🍊','🍋','🍌','🍉','🍇','🍓','🫐','🍒','🍑','🥭','🍍','🥥','🥝','🍅','🍆','🥑','🥦','🍞','🧀','🍗','🍖','🍔','🍟','🍕','🌭','🥙','🌮','🌯','🍜','🍝','🍲','🍛','🍣','🍤','🍩','🍪','🎂','🍰','🧁','🍫','🍬','🍭','🍦','☕','🍵','🧃','🥤','🧊'],
  'حاجات': ['⚽','🏀','🎮','🎯','🏆','🥇','🎧','🎵','📱','💻','⌚','📷','💡','🔋','💰','🎁','🎈','🎉','🎊','🚗','🏍️','✈️','🚀','🛸','🏠','🌍','🌙','☀️','🌈','⚡','❄️','🌊','🌵','🌴','🌸','🌹','🍀','👑','💎','🔫','🛡️','⚔️','🕹️','🧸','👻','💀','🤖','👽','🎃']
};

function buildEmojiPanel() {
  const p = $('emojiPanel');
  p.innerHTML = `<div class="ph"><span>إيموجي</span><button id="emojiClose">قفل</button></div>` +
    Object.entries(EMOJI).map(([cat, list]) =>
      `<div class="cat">${esc(cat)}</div>
       <div class="egrid">${list.map(e => `<button data-e="${esc(e)}">${e}</button>`).join('')}</div>`
    ).join('');
  p.querySelector('#emojiClose').addEventListener('click', () => p.classList.add('hidden'));
  p.querySelectorAll('.egrid button').forEach(b => b.addEventListener('click', () => {
    const inp = $('inp');
    const at = inp.selectionStart || inp.value.length;
    inp.value = inp.value.slice(0, at) + b.dataset.e + inp.value.slice(at);
    inp.focus();
    inp.selectionStart = inp.selectionEnd = at + b.dataset.e.length;
  }));
}

function buildStickerPanel() {
  const p = $('stickerPanel');
  p.innerHTML = `<div class="ph">
      <button id="newSticker" class="newstick">＋ إنشاء ملصق</button>
      <span>ملصقات</span>
      <button id="stickerClose">قفل</button>
    </div>
    <div id="myStickers"></div>
    <div class="cat">ملصقات جاهزة</div>
    <div class="sgrid">${STICKERS.map(s => `<button data-s="${esc(s.id)}"><img src="${stickerSrc(s.id)}" alt=""><span>${esc(s.label)}</span></button>`).join('')}</div>`;
  p.querySelector('#stickerClose').addEventListener('click', () => p.classList.add('hidden'));
  p.querySelector('#newSticker').addEventListener('click', () => { const f = $('stickerFile'); if (f) f.click(); });
  p.querySelectorAll('.sgrid button[data-s]').forEach(b => b.addEventListener('click', () => {
    sendMessage('sticker', b.dataset.s);
    p.classList.add('hidden');
  }));
  renderMyStickers();
}

function renderMyStickers() {
  const box = $('myStickers');
  if (!box) return;
  const list = myStickers();
  if (!list.length) {
    box.innerHTML = '<div class="cat">ملصقاتي</div><div class="mystickempty">لسه مفيش ملصقات من عندك. دوس «إنشاء ملصق» واختار صورة من معرضك، وهتتحفظ هنا على طول.</div>';
    return;
  }
  box.innerHTML = '<div class="cat">ملصقاتي</div><div class="sgrid">' + list.map(s =>
    '<div class="mine"><button data-mine="' + esc(s.id) + '"><img src="' + s.img + '" alt=""></button>' +
    '<button class="del" data-del="' + esc(s.id) + '" aria-label="مسح">✕</button></div>'
  ).join('') + '</div>';
  box.querySelectorAll('[data-mine]').forEach(b => b.addEventListener('click', () => {
    const st = myStickers().find(x => x.id === b.dataset.mine);
    if (!st) return;
    sendMessage('sticker', 'custom', { i: st.img });
    $('stickerPanel').classList.add('hidden');
  }));
  box.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (!confirm('تمسح الملصق ده؟')) return;
    saveMyStickers(myStickers().filter(x => x.id !== b.dataset.del));
    renderMyStickers();
  }));
}

const sfEl = $('stickerFile');
if (sfEl) sfEl.addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  toast('بجهز الملصق…', 1500);
  try {
    const img = await makeSticker(f);
    const list = myStickers();
    list.unshift({ id: rand(10), img: img, ts: now() });
    if (!saveMyStickers(list.slice(0, 40))) return;
    renderMyStickers();
    toast('الملصق اتعمل ✅ دوس عليه عشان تبعته');
  } catch (err) {
    toast('مش عارف أفتح الصورة دي، جرب صورة تانية');
  }
});

$('btnEmoji').addEventListener('click', () => {
  const open = !$('emojiPanel').classList.contains('hidden');
  hidePanels();
  if (!open) { $('emojiPanel').classList.remove('hidden'); $('btnEmoji').classList.add('on'); }
  $('btnEmoji').classList.toggle('on', !open);
});
$('btnSticker').addEventListener('click', () => {
  const open = !$('stickerPanel').classList.contains('hidden');
  hidePanels();
  if (!open) { $('stickerPanel').classList.remove('hidden'); $('btnSticker').classList.add('on'); }
  $('btnSticker').classList.toggle('on', !open);
});

/* ---------------- modal ---------------- */
function openModal(title, text, placeholder, value, onSubmit) {
  $('mTitle').textContent = title;
  $('mText').textContent = text;
  $('mInput').placeholder = placeholder || '';
  $('mInput').value = value || '';
  $('modal').classList.remove('hidden');
  setTimeout(() => $('mInput').focus(), 60);
  const close = () => $('modal').classList.add('hidden');
  $('mCancel').onclick = close;
  $('mOk').onclick = async () => {
    $('mOk').disabled = true;
    let ok = false;
    try { ok = await onSubmit($('mInput').value); } catch (e) { toast('حصلت مشكلة'); }
    $('mOk').disabled = false;
    if (ok !== false) close();
  };
  $('mInput').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('mOk').click(); } };
}

function askUsername() {
  openModal('اسم المستخدم', 'اختار اسم يبقى حسابك على ملك شات. أصحابك هيكلموك بيه.', 'مثال: adam_11', state.me.user || '', async (val) => {
    const u = val.trim().toLowerCase();
    if (!/^[a-z0-9_]{3,16}$/.test(u)) { toast('٣ لـ ١٦ حرف إنجليزي أو أرقام أو _'); return false; }
    const taken = await lookupUser(u);
    if (taken && taken.u && taken.u !== uid()) { toast('الاسم ده محجوز'); return false; }
    state.me.user = u;
    saveState(); publishProfile(); renderList();
    return true;
  });
}

/* ---------------- boot ---------------- */
function fixVh() {
  // The root is a fixed box pinned to the visible viewport by CSS. This only ever CLAMPS it:
  // if the browser reports a visible height smaller than the box, we shrink to it, so the
  // composer (the last flex child) can never end up below the fold. It never grows the box.
  const app = $('app');
  const vv = window.visualViewport;
  const h = Math.round((vv && vv.height) || window.innerHeight || 0);
  if (h > 240) app.style.maxHeight = h + 'px';
  if (openConv) setTimeout(() => { const b = $('msgs'); if (b) b.scrollTop = b.scrollHeight; }, 60);
}
(function boot() {
  loadState();
  fixVh();
  window.addEventListener('resize', fixVh);
  window.addEventListener('orientationchange', () => setTimeout(fixVh, 250));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', fixVh);
    window.visualViewport.addEventListener('scroll', fixVh);
  }
  const inpEl = $('inp');
  if (inpEl) {
    inpEl.addEventListener('focus', () => { fixVh(); setTimeout(fixVh, 350); setTimeout(fixVh, 700); });
    inpEl.addEventListener('blur', () => { setTimeout(fixVh, 300); });
  }
  setTimeout(fixVh, 400);
  buildEmojiPanel();
  buildStickerPanel();
  connectMqtt();
  const u = new URLSearchParams(location.search).get('u');
  if (u) pendingUser = u.trim().toLowerCase();

  setInterval(() => {
    if (document.visibilityState === 'visible') publishPresence();
  }, 30000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { publishPresence(); flushOutbox(); }
  });
  setInterval(() => { if (openConv) renderPresence(); }, 20000);
})();
