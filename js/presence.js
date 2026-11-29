/* Who is online now (the header capsule «● 3 متصل الآن»).
   The project has no Realtime Database, so presence is a heartbeat in Firestore:
   - presencePing/<sha256(email)>  { devices: { <deviceId>: { at, state } } }  → read by every member, holds no name:
     the count everyone sees. Its id is the hash of the person's email (the rules check it), so a person counts once
     however many tabs or devices they open, and nobody can add fake entries.
   - presence/<email>  { name, photo, jobTitle, role, devices, lastActive }  → read only by admins and people given
     the "presence" permission: the list with names, titles and last activity.
   Each open device writes every 60 s (the tab that is focused, else one tab per device), says "idle" after N minutes
   without input (settings › presenceIdleMin, default 5) or when hidden, and removes itself when the page closes or the
   person signs out. A device that stops writing (closed browser, lost network) is offline after 2.5 minutes. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const BEAT = 60000, STALE = 150000;
  let db = null, user = null, me = null, hashId = "", pings = [], people = [], unsubA = null, unsubB = null, beatT = 0, lastInput = Date.now(), canSee = false, open = false;
  const dev = (() => { try { let d = sessionStorage.getItem("pres-dev"); if (!d){ d = Math.random().toString(36).slice(2, 10); sessionStorage.setItem("pres-dev", d); } return d; } catch { return "d" + Math.random().toString(36).slice(2, 8); } })();
  // one device id per browser (tabs share it through localStorage), so tabs of one browser are one device
  const browserDev = (() => { try { let d = localStorage.getItem("pres-bdev"); if (!d){ d = Math.random().toString(36).slice(2, 10); localStorage.setItem("pres-bdev", d); } return d; } catch { return dev; } })();
  const idleMin = () => Math.max(1, Math.min(120, +((window.siteSettings && siteSettings.presenceIdleMin) || 5)));
  const FV = () => window.firebase && firebase.firestore && firebase.firestore.FieldValue;
  const ms = v => v && v.toMillis ? v.toMillis() : (typeof v === "string" ? Date.parse(v) : (v && v.seconds ? v.seconds * 1000 : 0));

  async function sha(s){ const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
  const myState = () => (document.hidden || Date.now() - lastInput > idleMin() * 60000) ? "idle" : "online";

  // the state of one person from their devices
  function stateOf(devices){
    let best = "offline", at = 0;
    for (const d of Object.values(devices || {})){
      const t = ms(d.at); if (!t) continue; at = Math.max(at, t);
      if (Date.now() - t > STALE) continue;
      if (d.state === "online") best = "online"; else if (best !== "online") best = "idle";
    }
    return { state: best, at };
  }

  /* ---------- writing my heartbeat ---------- */
  let writing = false, lastSent = "";
  async function beat(force){
    if (!db || !user || !hashId || writing) return;
    // only one tab per browser writes: the focused one, or whichever beat last within the minute
    try { const o = JSON.parse(localStorage.getItem("pres-owner") || "null"); if (!force && o && o.tab !== dev && Date.now() - o.at < BEAT * 1.5 && !document.hasFocus()) return; localStorage.setItem("pres-owner", JSON.stringify({ tab: dev, at: Date.now() })); } catch {}
    const st = myState(), fv = FV(); if (!fv) return;
    writing = true;
    try {
      const entry = { at: fv.serverTimestamp(), state: st };
      await db.collection("presencePing").doc(hashId).set({ devices: { [browserDev]: entry } }, { merge: true });
      const info = { email: user.email, name: user.displayName || user.email.split("@")[0], photo: user.photoURL || "", jobTitle: (me && me.jobTitle) || "", role: (me && me.role) || "member", devices: { [browserDev]: entry } };
      if (st === "online") info.lastActive = new Date(lastInput).toISOString();
      // the detailed entry waits for the profile (its role must match it)
      if (me) await db.collection("presence").doc(user.email).set(info, { merge: true });
      lastSent = st;
    } catch (e){ console.warn("presence", e && e.code); }
    finally { writing = false; }
  }
  function leave(){
    const fv = FV(); if (!db || !user || !hashId || !fv) return;
    try { localStorage.removeItem("pres-owner"); } catch {}
    const gone = { devices: { [browserDev]: fv.delete() } };
    db.collection("presencePing").doc(hashId).set(gone, { merge: true }).catch(() => {});
    db.collection("presence").doc(user.email).set(gone, { merge: true }).catch(() => {});
  }

  /* ---------- reading ---------- */
  function listen(){
    if (unsubA){ unsubA(); unsubA = null; } if (unsubB){ unsubB(); unsubB = null; }
    if (!db || !user) return;
    unsubA = db.collection("presencePing").onSnapshot(s => { pings = s.docs.map(d => ({ id: d.id, ...d.data() })); draw(); }, () => {});
    if (canSee) unsubB = db.collection("presence").onSnapshot(s => { people = s.docs.map(d => d.data()); draw(); }, () => { canSee = false; people = []; draw(); });
  }
  const count = () => pings.filter(p => stateOf(p.devices).state !== "offline").length;

  /* ---------- the capsule and its list ---------- */
  function mount(){
    if ($("presWrap")) return;
    const tools = document.querySelector(".top-tools"); if (!tools) return;
    const w = document.createElement("div"); w.className = "pres-wrap"; w.id = "presWrap"; w.hidden = true;
    w.innerHTML = `<button class="pres-btn" id="presBtn" type="button" aria-haspopup="dialog" aria-expanded="false" title="المستخدمون المتصلون الآن"><span class="pres-dot" aria-hidden="true"></span><b id="presN">0</b><span class="pres-l">متصل الآن</span></button><div class="pres-menu" id="presMenu" role="dialog" aria-label="المستخدمون المتصلون الآن" hidden></div>`;
    tools.prepend(w);
  }
  const ago = t => { const m = Math.round((Date.now() - t) / 60000); if (m < 1) return "الآن"; if (m < 60) return `قبل ${m} د`; const h = Math.round(m / 60); if (h < 24) return `قبل ${h} س`; return new Date(t).toLocaleDateString("ar-SA-u-nu-latn", { timeZone: "Asia/Riyadh", day: "numeric", month: "short" }); };
  const LBL = { online: "متصل الآن", idle: "غير نشط مؤقتاً", offline: "غير متصل" };
  function draw(){
    mount();
    const w = $("presWrap"); if (!w) return;
    w.hidden = !user;
    const n = count(); $("presN").textContent = n;
    $("presBtn").title = canSee ? "المستخدمون المتصلون الآن: اضغط لعرض القائمة" : "عدد المستخدمين المتصلين الآن";
    $("presBtn").classList.toggle("is-static", !canSee);
    if (open) list();
  }
  function list(){
    const m = $("presMenu"); if (!m) return;
    const rows = people.map(p => ({ ...p, ...stateOf(p.devices) })).filter(p => p.state !== "offline" || (p.at && Date.now() - p.at < 7 * 864e5));
    const rank = { online: 0, idle: 1, offline: 2 };
    rows.sort((a, b) => rank[a.state] - rank[b.state] || (b.at - a.at));
    const mine = String(user && user.email || "").toLowerCase();
    const n = rows.filter(r => r.state !== "offline").length;
    m.innerHTML = `<div class="pres-h"><b>المتصلون الآن</b><span class="pres-cnt"><span class="pres-dot" aria-hidden="true"></span>${n}</span></div>
      <ul class="pres-list">${rows.map(r => {
        const nm = r.name || r.email, pic = r.photo ? `<img src="${esc(r.photo)}" alt="" referrerpolicy="no-referrer">` : esc((nm.trim()[0] || "?").toUpperCase());
        const role = r.role === "admin" ? "مدير النظام" : "مستخدم", last = r.state === "online" ? "" : (r.lastActive || r.at) ? `آخر نشاط ${ago(r.lastActive ? Date.parse(r.lastActive) : r.at)}` : "";
        return `<li class="pres-row"><span class="pres-pic">${pic}<i class="pres-st ${r.state}" aria-hidden="true"></i></span>
          <span class="pres-who"><b><bdi data-i18n-skip>${esc(nm)}</bdi>${String(r.email).toLowerCase() === mine ? ` <em class="pres-you">أنت</em>` : ""}</b><small><bdi data-i18n-skip>${esc(r.jobTitle || "")}</bdi>${r.jobTitle ? " · " : ""}<span>${role}</span></small></span>
          <span class="pres-state ${r.state}"><span>${LBL[r.state]}</span>${last ? `<small>${esc(last)}</small>` : ""}</span></li>`;
      }).join("") || `<li class="pres-empty">لا أحد متصل الآن</li>`}</ul>
      <p class="pres-foot">غير نشط بعد ${idleMin()} دقائق دون استخدام · يظهر هذا لمن لديه الصلاحية فقط</p>`;
  }
  function toggle(v){
    if (!canSee) return;
    open = v ?? !open; const m = $("presMenu"); if (!m) return;
    m.hidden = !open; $("presBtn").setAttribute("aria-expanded", String(open)); if (open) list();
  }
  document.addEventListener("click", e => { if (e.target.closest("#presBtn")) toggle(); else if (open && !e.target.closest("#presMenu")) toggle(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && open) toggle(false); });

  /* ---------- activity, visibility, leaving ---------- */
  let inputT = 0;
  ["pointerdown", "keydown", "wheel", "touchstart", "mousemove"].forEach(ev => window.addEventListener(ev, () => {
    const was = myState(); lastInput = Date.now();
    if (was !== "online" && !inputT){ inputT = setTimeout(() => { inputT = 0; beat(true); }, 800); }
  }, { passive: true }));
  document.addEventListener("visibilitychange", () => { beat(!document.hidden); });
  window.addEventListener("pagehide", () => { try { const o = JSON.parse(localStorage.getItem("pres-owner") || "null"); if (o && o.tab === dev) leave(); } catch { leave(); } });
  setInterval(() => { if (!document.hidden || lastSent !== "idle") beat(false); draw(); }, BEAT);

  /* ---------- sign-in / sign-out ---------- */
  async function start(d, u){
    if (user && (!u || u.email !== user.email)) leave();
    db = d; user = u && u.email ? u : null; pings = []; people = [];
    if (!user){ listen(); draw(); return; }
    hashId = await sha(user.email.toLowerCase());
    listen(); draw(); beat(true);
  }
  window.addEventListener("app:db", e => start(e.detail && e.detail.db, e.detail && e.detail.user));
  window.addEventListener("app:me", e => {
    me = e.detail || null;
    const perms = (me && me.perms) || {}, see = !!(me && (me.role === "admin" || perms.presence));
    if (see !== canSee){ canSee = see; listen(); }
    draw(); beat(true);
  });
  window.addEventListener("app:auth", () => { const a = window.appAuth; if (!(a && a.user)){ leave(); user = null; listen(); draw(); } });
  // sign-out button: remove my device first
  document.addEventListener("click", e => { if (e.target.closest("#acctOut")) leave(); }, true);
  if (window.appDb && window.appUser) start(window.appDb, window.appUser);
  window.Presence = { get count(){ return count(); }, beat };
})();
