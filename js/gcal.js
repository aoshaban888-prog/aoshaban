/* Google Calendar sync (per person, from the browser; nothing is kept on a server).
   - Sends the chosen NASAQ items (tasks, meetings, deadlines, personal goal dates) to a separate calendar «نَسَق»
     in the person's own Google account. Each item has a fixed event id, so re-sending never duplicates; items that
     disappear here are removed there.
   - A task moved to another day/time in Google Calendar takes that date back in NASAQ.
   - The events of the person's main Google calendar show in the unified calendar (view only).
   Sign-in: Google Identity Services token (about an hour); when it ends, one click continues.
   Scopes: calendar.app.created (only calendars this app makes) + calendar.events.readonly (to show your events).
   The OAuth client id (public, not a secret) is set by an admin in التمكين التقني › الربط. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const SCOPES = "https://www.googleapis.com/auth/calendar.app.created https://www.googleapis.com/auth/calendar.events.readonly";
  const API = "https://www.googleapis.com/calendar/v3";
  const TZ = "Asia/Riyadh";
  const GROUPS = { task: "المهام", meeting: "الاجتماعات", due: "الاستحقاقات والمواعيد", goal: "مواعيد الأهداف الشخصية" };
  const groupOf = k => (k === "task" || k === "meeting" || k === "goal") ? k : "due";
  let token = null, tokenExp = 0, busy = false, gEvents = [], state = "idle", lastErr = "", lastCount = 0;
  try { const s = JSON.parse(sessionStorage.getItem("gcal-tk") || "null"); if (s && s.tokenExp > Date.now() + 60000){ token = s.token; tokenExp = s.tokenExp; } } catch {}

  const P = () => ({ on: false, calId: "", send: Object.keys(GROUPS), show: true, ...((window.UserPrefs && UserPrefs.get("gcal", {})) || {}) });
  const setP = patch => window.UserPrefs && UserPrefs.set("gcal", { ...P(), ...patch });
  const clientId = () => String((window.siteSettings && siteSettings.gcalClientId) || "").trim();
  const lsGet = (k, fb) => { try { return JSON.parse(localStorage.getItem(k) || "null") ?? fb; } catch { return fb; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const emit = () => window.dispatchEvent(new CustomEvent("app:gcal"));

  /* ---------- sign-in ---------- */
  function loadGis(){
    if (window.google && google.accounts && google.accounts.oauth2) return Promise.resolve();
    return new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://accounts.google.com/gsi/client"; s.async = true; s.onload = res; s.onerror = () => rej(new Error("تعذّر تحميل خدمة الدخول من Google")); document.head.append(s); });
  }
  const valid = () => token && Date.now() < tokenExp - 60000;
  async function signIn(){
    await loadGis();
    return new Promise((res, rej) => {
      const c = google.accounts.oauth2.initTokenClient({
        client_id: clientId(), scope: SCOPES,
        callback: r => {
          if (r.error){ rej(new Error(r.error_description || r.error)); return; }
          if (google.accounts.oauth2.hasGrantedAllScopes && !google.accounts.oauth2.hasGrantedAllScopes(r, ...SCOPES.split(" "))){ rej(new Error("لم تُمنح كل الصلاحيات المطلوبة")); return; }
          token = r.access_token; tokenExp = Date.now() + (+r.expires_in || 3600) * 1000;
          try { sessionStorage.setItem("gcal-tk", JSON.stringify({ token, tokenExp })); } catch {}
          res(token);
        },
        error_callback: e => rej(new Error(e && e.type === "popup_closed" ? "أُغلقت نافذة Google قبل إكمال الربط" : "تعذّر فتح نافذة Google")),
      });
      c.requestAccessToken({ prompt: P().calId ? "" : "consent" });
    });
  }

  /* ---------- Calendar API ---------- */
  async function api(path, opt = {}){
    const r = await fetch(API + path, { ...opt, headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(opt.headers || {}) } });
    if (r.status === 401){ token = null; throw Object.assign(new Error("auth"), { code: 401 }); }
    if (r.status === 204) return null;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error((j.error && j.error.message) || ("HTTP " + r.status)), { code: r.status });
    return j;
  }
  async function listAll(path){
    let out = [], page = "";
    do { const j = await api(path + (page ? "&pageToken=" + encodeURIComponent(page) : "")); out = out.concat(j.items || []); page = j.nextPageToken || ""; } while (page);
    return out;
  }
  async function ensureCal(){
    const p = P();
    if (p.calId){ try { await api(`/calendars/${encodeURIComponent(p.calId)}`); return p.calId; } catch (e){ if (e.code !== 404 && e.code !== 403) throw e; } }
    const name = window.Brand ? Brand.plain() : "نَسَق";
    const c = await api("/calendars", { method: "POST", body: JSON.stringify({ summary: name, description: `مواعيد ${name}: المهام والاجتماعات والاستحقاقات. تُحدَّث من المنصة تلقائياً.`, timeZone: TZ }) });
    setP({ calId: c.id }); lsSet("gcal-sent-" + c.id, {});
    return c.id;
  }

  /* ---------- NASAQ item ⇄ Google event ---------- */
  // a fixed id per item (base32hex allows 0-9 a-v): "nq" + the item key in hex
  const eid = key => "nq" + [...new TextEncoder().encode(key)].map(b => b.toString(16).padStart(2, "0")).join("");
  const nextDay = d => { const x = new Date(d + "T12:00:00Z"); x.setUTCDate(x.getUTCDate() + 1); return x.toISOString().slice(0, 10); };
  const timed = e => !!(e.time && /^\d{2}:\d{2}$/.test(e.time));
  function body(e){
    const link = location.origin + "/" + (e.task ? "#/tasks" : (e.href || "#/calendar"));
    const b = { summary: (e.done ? "✓ " : "") + e.title, description: `${e.kindLabel || ""}${e.assoc ? " · " + e.assoc : ""}\n${link}`, status: "confirmed", transparency: "transparent",
      extendedProperties: { private: { nqKey: e.key, nqDate: e.date, nqTime: timed(e) ? e.time : "" } } };
    if (timed(e)){ const s = new Date(`${e.date}T${e.time}:00+03:00`), en = new Date(s.getTime() + 30 * 60000); b.start = { dateTime: s.toISOString(), timeZone: TZ }; b.end = { dateTime: en.toISOString(), timeZone: TZ }; }
    else { b.start = { date: e.date }; b.end = { date: nextDay(e.date) }; }
    return b;
  }
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  const rDate = dt => new Date(dt).toLocaleDateString("en-CA", { timeZone: TZ });
  const rTime = dt => new Date(dt).toLocaleTimeString("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const startOf = ev => ev.start ? (ev.start.date ? { date: ev.start.date, time: "" } : ev.start.dateTime ? { date: rDate(ev.start.dateTime), time: rTime(ev.start.dateTime) } : null) : null;

  async function pool(items, n, fn){ let i = 0; await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length){ const x = items[i++]; await fn(x); } })); }

  /* ---------- one sync ---------- */
  async function sync(interactive = false){
    const p = P();
    if (busy || !p.on || !clientId() || !window.Calendar || !Calendar.allEvents) return;
    if (!valid()){
      if (!interactive){ state = "auth"; emit(); return; }
      try { await signIn(); } catch (e){ state = "error"; lastErr = e.message; emit(); return; }
    }
    busy = true; state = "syncing"; emit();
    try {
      const calId = await ensureCal(), cal = encodeURIComponent(calId);
      const sentKey = "gcal-sent-" + calId, sent = lsGet(sentKey, {});
      const ours = (await listAll(`/calendars/${cal}/events?maxResults=2500&singleEvents=true`)).filter(ev => String(ev.id).startsWith("nq"));
      const oursById = new Map(ours.map(ev => [ev.id, ev]));
      const want = Calendar.allEvents().filter(e => /^\d{4}-\d{2}-\d{2}$/.test(e.date || "") && p.send.includes(groupOf(e.kind))).map(e => ({ ...e }));
      const wantById = new Map(want.map(e => [eid(e.key), e]));
      // a task moved in Google Calendar: its new date/time comes back to NASAQ
      let moved = 0;
      for (const ev of ours){
        const pv = (ev.extendedProperties && ev.extendedProperties.private) || {};
        if (!String(pv.nqKey || "").startsWith("t:")) continue;
        const st = startOf(ev); if (!st || (st.date === pv.nqDate && st.time === (pv.nqTime || ""))) continue;
        const e = wantById.get(ev.id), t = window.Tasks && Tasks.list.find(x => x.id === pv.nqKey.slice(2));
        if (!e || !t || !Tasks.canEdit(t) || t.status === "done") continue;
        const ok = await Tasks.update(t.id, { due: st.date, time: st.time || null });
        if (ok){ e.date = st.date; e.time = st.time || null; moved++; }
      }
      // removed here → removed there
      const gone = ours.filter(ev => !wantById.has(ev.id));
      await pool(gone, 4, async ev => { try { await api(`/calendars/${cal}/events/${ev.id}`, { method: "DELETE" }); } catch (e){ if (e.code !== 404 && e.code !== 410) throw e; } delete sent[ev.id]; });
      // new or changed → written (update, or insert with the fixed id)
      const todo = want.filter(e => { const id = eid(e.key); return !(oursById.has(id) && sent[id] === hash(JSON.stringify(body(e)))); });
      await pool(todo, 4, async e => {
        const id = eid(e.key), b = body(e);
        try { await api(`/calendars/${cal}/events/${id}`, { method: "PUT", body: JSON.stringify(b) }); }
        catch (err){ if (err.code !== 404) throw err; await api(`/calendars/${cal}/events`, { method: "POST", body: JSON.stringify({ ...b, id }) }); }
        sent[id] = hash(JSON.stringify(b));
      });
      lsSet(sentKey, sent);
      // your own Google events, shown in the unified calendar
      if (p.show){
        const from = new Date(Date.now() - 45 * 864e5).toISOString(), to = new Date(Date.now() + 200 * 864e5).toISOString();
        const items = await listAll(`/calendars/primary/events?singleEvents=true&orderBy=startTime&maxResults=2500&timeMin=${encodeURIComponent(from)}&timeMax=${encodeURIComponent(to)}`);
        gEvents = items.filter(ev => ev.status !== "cancelled").map(ev => { const st = startOf(ev); return st && { key: "G:" + ev.id, date: st.date, time: st.time || null, title: ev.summary || "(بدون عنوان)", kind: "gcal", kindLabel: "Google Calendar", color: "#1a73e8", ext: ev.htmlLink || "" }; }).filter(Boolean);
      } else gEvents = [];
      lastCount = want.length; lsSet("gcal-last", { at: new Date().toISOString(), n: want.length });
      state = "ok"; lastErr = "";
      if (moved && window.UI) UI.toast(moved === 1 ? "نُقلت مهمة إلى موعدها الجديد من Google Calendar" : `نُقلت ${moved} مهام إلى مواعيدها الجديدة من Google Calendar`);
    } catch (e){
      console.error("gcal", e);
      if (e.code === 401){ state = "auth"; } else { state = "error"; lastErr = e.code === 403 ? "رفضت Google الطلب (تحقق من تفعيل Google Calendar API وصلاحيات الربط)" : e.message; }
    } finally { busy = false; emit(); }
  }

  /* ---------- the panel in التقويم الموحد ---------- */
  const fmt = iso => { try { return new Date(iso).toLocaleString("ar-SA-u-nu-latn", { timeZone: TZ, dateStyle: "medium", timeStyle: "short" }); } catch { return iso; } };
  function panel(){
    const box = $("gcPanel"); if (!box || box.hidden) return;
    const p = P(), last = lsGet("gcal-last", null);
    const groups = Object.entries(GROUPS).map(([k, l]) => `<label class="s-check"><input type="checkbox" data-gsend="${k}"${p.send.includes(k) ? " checked" : ""}> ${l}</label>`).join("");
    const show = `<label class="s-check"><input type="checkbox" id="gcShow"${p.show ? " checked" : ""}> عرض مواعيد تقويمي في Google داخل التقويم الموحد (للعرض فقط)</label>`;
    let html = `<div class="gc-h"><span class="gc-logo" aria-hidden="true"></span><div><h2>المزامنة مع Google Calendar</h2><p class="muted-text">تُرسل المواعيد المختارة إلى تقويم منفصل باسم «${esc(window.Brand ? Brand.plain() : "نَسَق")}» في حسابك أنت في Google، ولا يطّلع عليها غيرك. نقل مهمة إلى يوم آخر في Google يغيّر موعدها هنا.</p></div></div>`;
    if (!clientId()){
      html += `<p class="gc-note">الربط لم يُعدّ بعد: يضيف المسؤول «معرّف عميل Google» من التمكين التقني › الربط.</p>`;
    } else if (!p.on){
      html += `<div class="gc-sec"><b>ماذا يُرسل؟</b><div class="gc-g">${groups}</div>${show}</div><div class="hr-actions"><button class="btn primary" type="button" id="gcConnect">ربط حسابي في Google</button></div>`;
    } else {
      const st = state === "syncing" ? `<span class="gc-st run">جارٍ المزامنة…</span>`
        : state === "auth" || (!valid() && state !== "error") ? `<span class="gc-st warn">انتهت جلسة Google: اضغط «متابعة المزامنة»</span>`
        : state === "error" ? `<span class="gc-st err">تعذّرت المزامنة: ${esc(lastErr)}</span>`
        : `<span class="gc-st ok">متصل</span>`;
      html += `<div class="gc-sec gc-row">${st}${last ? `<span class="muted-text"> · آخر مزامنة ${esc(fmt(last.at))} · ${last.n} موعداً</span>` : ""}</div>
        <div class="gc-sec"><b>ماذا يُرسل؟</b><div class="gc-g">${groups}</div>${show}</div>
        <div class="hr-actions"><button class="btn primary" type="button" id="gcSync">${valid() ? "مزامنة الآن" : "متابعة المزامنة"}</button><button class="btn ghost" type="button" id="gcOff">فصل الربط</button></div>`;
    }
    box.innerHTML = html;
  }
  async function connect(){
    try { await signIn(); } catch (e){ UI.toast(e.message, "err"); return; }
    setP({ on: true }); state = "idle"; panel(); await sync(true);
    if (state === "ok") UI.toast("رُبط حسابك في Google Calendar وتمت المزامنة");
  }
  async function disconnect(){
    if (!(await UI.confirm(`فصل الربط مع Google Calendar؟ يتوقف الإرسال والاستقبال. تقويم «${window.Brand ? Brand.plain() : "نَسَق"}» يبقى في حسابك في Google ويمكنك حذفه من هناك.`, { ok: "فصل الربط" }))) return;
    try { if (token && window.google && google.accounts && google.accounts.oauth2) google.accounts.oauth2.revoke(token, () => {}); } catch {}
    token = null; tokenExp = 0; try { sessionStorage.removeItem("gcal-tk"); } catch {}
    gEvents = []; state = "idle"; setP({ on: false }); emit(); UI.toast("فُصل الربط");
  }
  document.addEventListener("click", e => {
    if (e.target.closest("#calG")){ const b = $("gcPanel"); if (b){ b.hidden = !b.hidden; $("calG").setAttribute("aria-expanded", String(!b.hidden)); panel(); } }
    if (e.target.closest("#gcConnect")) connect();
    if (e.target.closest("#gcSync")) sync(true);
    if (e.target.closest("#gcOff")) disconnect();
  });
  document.addEventListener("change", e => {
    const k = e.target.dataset && e.target.dataset.gsend;
    if (k){ const p = P(); setP({ send: e.target.checked ? [...new Set([...p.send, k])] : p.send.filter(x => x !== k) }); later(); }
    if (e.target.id === "gcShow"){ setP({ show: e.target.checked }); if (!e.target.checked){ gEvents = []; emit(); } else later(); }
  });

  /* ---------- when to sync: after changes (quietly), every 10 minutes, and on coming back to the tab ---------- */
  let laterT = 0;
  const later = (ms = 15000) => { clearTimeout(laterT); laterT = setTimeout(() => sync(false), ms); };
  ["app:tasks", "app:orgs", "app:assocs", "app:life", "app:forms"].forEach(ev => window.addEventListener(ev, () => { if (P().on) later(); }));
  setInterval(() => { if (P().on && !document.hidden) sync(false); }, 10 * 60000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && P().on){ const l = lsGet("gcal-last", null); if (!l || Date.now() - new Date(l.at) > 5 * 60000) later(2000); } });
  window.addEventListener("app:db", () => { if (P().on) later(4000); });
  window.addEventListener("app:gcal", panel);
  window.addEventListener("app:prefs", () => { if ($("gcPanel") && !$("gcPanel").hidden && !busy) panel(); });
  window.addEventListener("app:settings", panel);

  window.GCal = { events: () => (P().on && P().show ? gEvents : []), sync, get on(){ return P().on; } };
})();
