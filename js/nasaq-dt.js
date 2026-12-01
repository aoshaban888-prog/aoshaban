/* نَسَق: unified date and time pickers — NasaqDatePicker, NasaqTimePicker, NasaqDateTimePicker, NasaqDateRangePicker.
   Every <input type="date|time|datetime-local"> is upgraded in place: the original input stays in the page (hidden) and keeps
   its id, name, data-*, events and its standard value (YYYY-MM-DD, HH:MM, YYYY-MM-DDTHH:MM), so saving, reminders and every
   module reading .value work as before. A text field shows the value the person's way and opens the picker.
   Hijri dates use the Umm al-Qura calendar through Intl (real month starts and lengths, not renamed Gregorian days).
   Dates are stored Gregorian; the calendar the person picks is remembered for them (UserPrefs "dtCal").
   Settings › الواجهة: timeFormat 12|24, digits latn|arab, calendar gregory|islamic, favTimes. Opt out with data-native. */
(() => {
  const TZ = "Asia/Riyadh", DAY = 864e5, IH = 36;
  const pad = n => String(n).padStart(2, "0");
  const EN = () => document.documentElement.lang === "en";
  const T = s => (window.I18n && I18n.t ? I18n.t(s) : s);
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const S = () => window.siteSettings || {};
  const cfg = () => { const s = S(); return { h24: String(s.timeFormat) === "24", arab: s.digits === "arab", favs: String(s.favTimes ?? "08:00,09:00,10:00,12:00,16:00").split(/[,،\s]+/).map(parseTime).filter(Boolean) }; };
  const dg = s => (cfg().arab && !EN() ? String(s).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]) : String(s));
  const norm = s => String(s ?? "").replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 1776);

  /* ---------- day arithmetic on plain dates (UTC, so no time zone can move a day) ---------- */
  const iso = (y, m, d) => `${String(y).padStart(4, "0")}-${pad(m)}-${pad(d)}`;
  const parseIso = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; };
  const toUTC = s => { const p = parseIso(s); return p ? Date.UTC(p.y, p.m - 1, p.d) : NaN; };
  const fromUTC = t => { const d = new Date(t); return iso(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()); };
  const addDays = (s, n) => fromUTC(toUTC(s) + n * DAY);
  const validIso = s => !!parseIso(s) && fromUTC(toUTC(s)) === s;
  const wday = s => new Date(toUTC(s)).getUTCDay();
  const todayIso = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
  const nowTime = () => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());

  /* ---------- Umm al-Qura ---------- */
  const hFmt = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura-nu-latn", { timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric" });
  const hCache = new Map(), hsCache = new Map();
  function toH(s){
    if (hCache.has(s)) return hCache.get(s);
    const parts = hFmt.formatToParts(new Date(toUTC(s))), g = t => +((parts.find(p => p.type === t) || {}).value || "0").replace(/\D/g, "");
    const h = { y: g("year"), m: g("month"), d: g("day") }; hCache.set(s, h); return h;
  }
  const hNorm = (y, m) => { while (m > 12){ m -= 12; y++; } while (m < 1){ m += 12; y--; } return [y, m]; };
  function hStart(y, m){ // the Gregorian day of 1/m/y AH
    [y, m] = hNorm(y, m); const key = y * 12 + m; if (hsCache.has(key)) return hsCache.get(key);
    let s = fromUTC(Date.UTC(622, 6, 19) + Math.round((y - 1) * 354.36667 + (m - 1) * 29.5306) * DAY);
    for (let i = 0; i < 12; i++){
      const h = toH(s), dm = key - (h.y * 12 + h.m);
      if (!dm){ s = addDays(s, 1 - h.d); break; }
      s = addDays(s, Math.round(dm * 29.53) + (15 - h.d));
    }
    hsCache.set(key, s); return s;
  }
  const hLen = (y, m) => Math.round((toUTC(hStart(y, m + 1)) - toUTC(hStart(y, m))) / DAY);
  const fromH = (y, m, d) => (m >= 1 && m <= 12 && d >= 1 && d <= hLen(y, m) ? addDays(hStart(y, m), d - 1) : null);

  /* ---------- names and formats ---------- */
  const fc = {};
  const F = (cal, opts) => { const loc = (EN() ? "en-GB" : "ar-SA") + "-u-ca-" + (cal === "islamic" ? "islamic-umalqura" : "gregory") + "-nu-latn", k = loc + JSON.stringify(opts); return fc[k] || (fc[k] = new Intl.DateTimeFormat(loc, { timeZone: "UTC", ...opts })); };
  const monthName = (cal, y, m) => cal === "islamic" ? F(cal, { month: "long" }).format(toUTC(hStart(y, m)) + 10 * DAY) : F(cal, { month: "long" }).format(Date.UTC(y, m - 1, 15));
  const longDate = (s, cal, wd) => dg(F(cal, { ...(wd ? { weekday: "long" } : {}), day: "numeric", month: "long", year: "numeric" }).format(toUTC(s)));
  const WD_AR = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
  const wdNames = () => EN() ? [0, 1, 2, 3, 4, 5, 6].map(i => F("gregory", { weekday: "short" }).format(Date.UTC(2026, 10, 29 + i))) : WD_AR;

  function fmtDate(v, cal){
    const p = parseIso(v); if (!p) return "";
    if (cal === "islamic"){ const h = toH(v); return dg(`${pad(h.d)}/${pad(h.m)}/${h.y}`) + (EN() ? " AH" : " هـ"); }
    return dg(`${pad(p.d)}/${pad(p.m)}/${p.y}`);
  }
  function fmtTime(v){
    const p = /^(\d{2}):(\d{2})/.exec(v || ""); if (!p) return "";
    const h = +p[1], mi = p[2];
    if (cfg().h24) return dg(`${pad(h)}:${mi}`);
    const am = h < 12, hm = dg(`${pad(h % 12 || 12)}:${mi}`);
    if (EN()) return hm + " " + (am ? "AM" : "PM");
    // Arabic reads ص 09:00 from the left: a left-to-right isolate keeps that order inside right-to-left text
    return "\u2066" + (am ? "ص" : "م") + " " + hm + "\u2069";
  }
  // typed dates: 1/12/2026, 2026-12-01, 01122026; a year below 1700 is read as Hijri (15/6/1448 or 15/6/1448 هـ)
  function parseDate(txt){
    let t = norm(txt).trim(), hij = false; if (!t) return "";
    t = t.replace(/\s*(هـ|ه|AH)\.?\s*$/i, () => { hij = true; return ""; }).replace(/\s*(م|AD)\.?\s*$/i, "").replace(/\s+/g, "");
    let m, y, mo, d;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(t))) [y, mo, d] = [+m[1], +m[2], +m[3]];
    else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(t))) [d, mo, y] = [+m[1], +m[2], +m[3]];
    else if ((m = /^(\d{2})(\d{2})(\d{4})$/.exec(t))) [d, mo, y] = [+m[1], +m[2], +m[3]];
    else return null;
    if (hij || y < 1700) return y >= 1300 && y <= 1600 ? fromH(y, mo, d) : null;
    const s = iso(y, mo, d); return y >= 1800 && y <= 2200 && validIso(s) ? s : null;
  }
  // typed times: 10:30 م, 1030, 22:15, 9 pm, 12:00 صباحًا → "00:00"
  function parseTime(txt){
    let t = norm(txt).trim().toLowerCase(); if (!t) return "";
    let pm = null; if (/(م|p\.?m)/.test(t)) pm = true; else if (/(ص|a\.?m)/.test(t)) pm = false;
    t = t.replace(/[^\d:]/g, ""); let h, mi, m;
    if ((m = /^(\d{1,2}):(\d{1,2})$/.exec(t))) [h, mi] = [+m[1], +m[2]];
    else if (/^\d{3,4}$/.test(t)) [h, mi] = [+t.slice(0, -2), +t.slice(-2)];
    else if (/^\d{1,2}$/.test(t)) [h, mi] = [+t, 0];
    else return null;
    if (mi > 59) return null;
    if (pm !== null){ if (h < 1 || h > 12) return null; h = (h % 12) + (pm ? 12 : 0); } else if (h > 23) return null;
    return `${pad(h)}:${pad(mi)}`;
  }

  /* ---------- the field ---------- */
  const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value");
  const raw = el => desc.get.call(el);
  const ICON = {
    date: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17.5h.01M12 17.5h.01" stroke-width="2.2"/></svg>',
    time: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    prev: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6"/></svg>',
    next: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
    up: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  };
  const calOf = inp => inp.dataset.cal || (window.UserPrefs && UserPrefs.get("dtCal", null)) || (S().calendar === "islamic" ? "islamic" : "gregory");
  const PAST = /^(founded|issued|apMinutesDate|apDate|birth|birthDate|dob)$/;
  const dateKind = inp => inp.dataset.dtKind || ([inp.id, inp.name, inp.dataset.k, inp.dataset.p, inp.dataset.s, inp.dataset.d].filter(Boolean).some(k => PAST.test(String(k).split(".").pop())) ? "past" : "any");

  function show(ctl){
    const v = raw(ctl.inp);
    if (ctl.kind === "time") return fmtTime(v);
    if (ctl.kind === "date") return fmtDate(v, calOf(ctl.inp));
    return v ? [fmtDate(v.slice(0, 10), calOf(ctl.inp)), fmtTime(v.slice(11, 16))].filter(Boolean).join("  ") : "";
  }
  function setErr(ctl, msg){
    let el = ctl.err;
    if (!msg){ if (el) el.hidden = true; ctl.vis.removeAttribute("aria-invalid"); ctl.wrap.classList.remove("nq-bad"); return; }
    if (!el){ el = ctl.err = document.createElement("small"); el.className = "nq-msg"; el.id = "nqm" + Math.random().toString(36).slice(2, 8); el.setAttribute("role", "alert"); ctl.wrap.append(el); ctl.vis.setAttribute("aria-describedby", el.id); }
    el.textContent = msg; el.hidden = false; ctl.vis.setAttribute("aria-invalid", "true"); ctl.wrap.classList.add("nq-bad");
  }
  function limits(inp, role, from){
    const r = inp.__nqRange, src = r ? (role === "to" ? r.to : role === "from" ? r.from : inp) : inp;
    let min = (src.min || "").slice(0, 10), max = (src.max || "").slice(0, 10);
    if (r && role === "to" && from && (!min || from > min)) min = from;
    return { min, max };
  }
  const outside = (s, l) => (l.min && s < l.min) || (l.max && s > l.max);
  function checkRange(inp){
    const r = inp.__nqRange; if (!r || !r.to.__nq) return;
    const a = raw(r.from), b = raw(r.to);
    if (a && b && b < a) setErr(r.to.__nq, T("تاريخ النهاية يسبق تاريخ البداية")); else if (r.to.__nq.wrap.classList.contains("nq-bad") && r.to.__nq.err && r.to.__nq.err.textContent === T("تاريخ النهاية يسبق تاريخ البداية")) setErr(r.to.__nq, "");
  }

  function enhance(inp){
    if (!inp || inp.__nq) return inp && inp.__nq;
    if (inp.hasAttribute("data-native") || !inp.parentNode) return null;
    const kind = inp.type === "time" ? "time" : inp.type === "datetime-local" ? "datetime" : inp.type === "date" ? "date" : null;
    if (!kind) return null;
    const wrap = document.createElement("span"); wrap.className = "nq-dt nq-k-" + kind;
    const vis = document.createElement("input"); vis.type = "text"; vis.autocomplete = "off"; vis.spellcheck = false;
    vis.setAttribute("aria-haspopup", "dialog"); vis.setAttribute("aria-expanded", "false");
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "nq-ic"; btn.tabIndex = -1; btn.innerHTML = ICON[kind === "time" ? "time" : "date"];
    inp.parentNode.insertBefore(wrap, inp); wrap.append(inp, vis, btn);
    const ctl = { inp, vis, wrap, kind, btn }; inp.__nq = ctl;
    inp.classList.add("nq-src"); inp.tabIndex = -1; inp.setAttribute("aria-hidden", "true");
    const mirror = () => {
      vis.className = [...inp.classList].filter(c => c !== "nq-src").join(" ") + " nq-vis";
      vis.disabled = inp.disabled; vis.readOnly = inp.readOnly; vis.required = inp.required;
      const lab = inp.getAttribute("aria-label") || (inp.labels && inp.labels[0] ? inp.labels[0].textContent.replace(/[*\s]+/g, " ").trim() : "");
      if (lab) vis.setAttribute("aria-label", lab);
      vis.placeholder = inp.getAttribute("placeholder") || (kind === "time" ? "--:--" : T(kind === "date" ? "يوم/شهر/سنة" : "يوم/شهر/سنة  --:--"));
      btn.disabled = inp.disabled || inp.readOnly; btn.setAttribute("aria-label", T(kind === "time" ? "اختيار الوقت" : "فتح التقويم"));
    };
    ctl.sync = () => { if (ctl.err && !ctl.err.hidden && ctl.err.dataset.keep !== "1") setErr(ctl, ""); vis.value = show(ctl); wrap.classList.toggle("has-v", !!raw(inp)); };
    ctl.set = v => {
      v = v || ""; if (v === raw(inp)){ ctl.sync(); return; }
      desc.set.call(inp, v); ctl.sync();
      inp.dispatchEvent(new Event("input", { bubbles: true })); inp.dispatchEvent(new Event("change", { bubbles: true }));
      checkRange(inp);
    };
    mirror(); new MutationObserver(mirror).observe(inp, { attributes: true, attributeFilter: ["class", "disabled", "readonly", "required", "aria-label", "placeholder"] });
    Object.defineProperty(inp, "value", { configurable: true, get(){ return desc.get.call(this); }, set(v){ desc.set.call(this, v); ctl.sync(); } });
    ctl.sync();
    ["input", "change"].forEach(ev => vis.addEventListener(ev, e => {
      e.stopPropagation();
      if (ev === "change") commitTyped(ctl);
      else if (cur && cur.ctl === ctl && ctl.kind !== "time"){ const v = parseDate(vis.value); if (v){ cur.st.focus = v; setView(cur.st, v); renderCal(); } }
    }));
    vis.addEventListener("keydown", e => {
      if (e.key === "Enter"){ e.preventDefault(); if (commitTyped(ctl) && cur && cur.ctl === ctl) close(); }
      else if (e.key === "ArrowDown" || (e.key === " " && !vis.value && kind !== "time")){ e.preventDefault(); open(ctl, true); }
      else if (e.key === "Tab" && cur && cur.ctl === ctl && !e.shiftKey){ const f = cur.el.querySelector('[tabindex="0"].nq-d, .nq-wheel'); if (f){ e.preventDefault(); f.focus(); } }
    });
    vis.addEventListener("click", () => { if (ctl.typing) return; open(ctl, false); });
    vis.addEventListener("blur", () => { ctl.typing = false; });
    btn.addEventListener("click", () => { if (cur && cur.ctl === ctl) close(); else open(ctl, true); });
    inp.addEventListener("focus", () => vis.focus());
    inp.addEventListener("click", e => { e.preventDefault(); open(ctl, true); });
    return ctl;
  }
  function commitTyped(ctl){
    const t = ctl.vis.value.trim();
    if (t === show(ctl)){ if (!ctl.err || ctl.err.hidden || !ctl.err.textContent.includes("النهاية")) setErr(ctl, ""); return true; }
    if (!t){ ctl.set(""); return true; }
    let v;
    if (ctl.kind === "time") v = parseTime(t);
    else if (ctl.kind === "date") v = parseDate(t);
    else { const m = /^(\S+)\s+(.+)$/.exec(t); const d = m ? parseDate(m[1]) : parseDate(t), tm = m ? parseTime(m[2]) : "00:00"; v = d && tm ? d + "T" + tm : null; }
    if (!v){ setErr(ctl, ctl.kind === "time" ? T("وقت غير صحيح، مثال: 10:30 ص") : T("تاريخ غير صحيح، اكتبه بصيغة يوم/شهر/سنة")); return false; }
    if (ctl.kind !== "time"){
      const r = ctl.inp.__nqRange, role = r ? r.role : null, l = limits(ctl.inp, role, role === "to" ? raw(r.from) : "");
      if (role === "to" && raw(r.from) && v.slice(0, 10) < raw(r.from)){ setErr(ctl, T("تاريخ النهاية يسبق تاريخ البداية")); return false; }
      if (outside(v.slice(0, 10), l)){ setErr(ctl, T("التاريخ خارج النطاق المسموح")); return false; }
    }
    ctl.set(v); return true;
  }

  /* ---------- the picker ---------- */
  let cur = null;
  function setView(st, s){ if (st.cal === "islamic"){ const h = toH(s); st.vy = h.y; st.vm = h.m; } else { const p = parseIso(s); st.vy = p.y; st.vm = p.m; } }
  function monthInfo(cal, y, m){
    if (cal === "islamic"){ [y, m] = hNorm(y, m); return { y, m, first: hStart(y, m), len: hLen(y, m) }; }
    while (m > 12){ m -= 12; y++; } while (m < 1){ m += 12; y--; }
    return { y, m, first: iso(y, m, 1), len: new Date(Date.UTC(y, m, 0)).getUTCDate() };
  }
  const dayNum = (cal, s) => cal === "islamic" ? toH(s).d : +s.slice(8);
  function shiftMonth(cal, s, k){
    if (cal === "islamic"){ const h = toH(s), mi = monthInfo(cal, h.y, h.m + k); return addDays(mi.first, Math.min(h.d, mi.len) - 1); }
    const p = parseIso(s), mi = monthInfo(cal, p.y, p.m + k); return addDays(mi.first, Math.min(p.d, mi.len) - 1);
  }
  function initState(ctl){
    const v = raw(ctl.inp), r = ctl.inp.__nqRange;
    const date = ctl.kind === "datetime" ? v.slice(0, 10) : ctl.kind === "date" ? v : "";
    const st = { cal: calOf(ctl.inp), mode: "days", sel: validIso(date) ? date : "", time: ctl.kind === "time" ? v : ctl.kind === "datetime" ? v.slice(11, 16) : "", role: r ? r.role : null };
    if (r){ st.from = raw(r.from); st.to = raw(r.to); }
    const l = limits(ctl.inp, st.role, st.from);
    let f = st.sel || (st.role === "to" && st.from) || todayIso();
    if (l.min && f < l.min) f = l.min; if (l.max && f > l.max) f = l.max;
    st.focus = f; setView(st, f); return st;
  }
  function open(ctl, focusIn){
    if (ctl.vis.disabled || ctl.vis.readOnly || ctl.vis.matches(":disabled")) return;
    if (cur && cur.ctl === ctl){ if (focusIn) focusInside(); return; }
    close();
    const el = document.createElement("div");
    el.className = "nq-pop nq-pop-" + ctl.kind; el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", T(ctl.kind === "time" ? "اختيار الوقت" : ctl.kind === "datetime" ? "اختيار التاريخ والوقت" : "اختيار التاريخ"));
    el.dir = getComputedStyle(ctl.wrap).direction === "ltr" ? "ltr" : "rtl";
    const sheet = matchMedia("(max-width: 640px)").matches;
    if (sheet) el.classList.add("nq-sheet");
    cur = { ctl, el, sheet, st: initState(ctl) };
    if (sheet){ cur.bd = document.createElement("div"); cur.bd.className = "nq-bd"; cur.bd.addEventListener("click", () => close()); document.body.append(cur.bd); ctl.vis.blur(); }
    el.innerHTML = (ctl.kind !== "time" ? '<div class="nq-calbox"></div>' : "") + (ctl.kind !== "date" ? '<div class="nq-timebox"></div>' : "") + '<div class="nq-foot"></div>';
    document.body.append(el);
    el.addEventListener("click", onClick); el.addEventListener("keydown", onKey); el.addEventListener("mouseover", onHover);
    el.addEventListener("focusout", e => { if (cur && cur.el === el && e.relatedTarget && !el.contains(e.relatedTarget) && !ctl.wrap.contains(e.relatedTarget)) close(); });
    if (ctl.kind !== "time") renderCal();
    if (ctl.kind !== "date") renderTime();
    renderFoot(); place();
    ctl.vis.setAttribute("aria-expanded", "true"); ctl.wrap.classList.add("nq-open");
    if (ctl.kind !== "date") setupWheels();
    requestAnimationFrame(() => el.classList.add("in"));
    if (focusIn || sheet) focusInside();
  }
  function close(){
    if (!cur) return; const c = cur; cur = null;
    c.el.remove(); if (c.bd) c.bd.remove();
    c.ctl.vis.setAttribute("aria-expanded", "false"); c.ctl.wrap.classList.remove("nq-open");
  }
  function finish(){ if (!cur) return; const v = cur.ctl.vis, sh = cur.sheet; close(); if (!sh) v.focus(); }
  function focusInside(){ if (!cur) return; const f = cur.el.querySelector('.nq-d[tabindex="0"]') || cur.el.querySelector(".nq-wheel") || cur.el.querySelector("button"); if (f) f.focus({ preventScroll: true }); }
  function place(){
    if (!cur || cur.sheet) return;
    const { el, ctl } = cur, r = ctl.wrap.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, vw = document.documentElement.clientWidth, vh = innerHeight;
    let top = r.bottom + 6; if (top + h > vh - 8 && r.top - h - 6 >= 8) top = r.top - h - 6; top = Math.max(8, Math.min(top, vh - h - 8));
    let left = el.dir === "rtl" ? r.right - w : r.left; left = Math.max(8, Math.min(left, vw - w - 8));
    el.style.top = Math.round(top) + "px"; el.style.left = Math.round(left) + "px";
  }

  // calendar
  function renderCal(){
    if (!cur) return;
    const { el, ctl, st } = cur, box = el.querySelector(".nq-calbox"); if (!box) return;
    const keep = document.activeElement && el.contains(document.activeElement) ? ["data-nav", "data-mode", "data-cal"].map(a => document.activeElement.hasAttribute(a) ? `[${a}="${document.activeElement.getAttribute(a)}"]` : "").join("") : "";
    const hadDay = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains("nq-d") && el.contains(document.activeElement);
    const isH = st.cal === "islamic", yTxt = y => dg(y) + (isH ? (EN() ? " AH" : " هـ") : "");
    const r = ctl.inp.__nqRange, hint = r && ctl.kind === "date" ? `<span class="nq-hint">${T(st.role === "to" ? "اختر تاريخ النهاية" : "اختر تاريخ البداية")}</span>` : "";
    let head, body;
    if (st.mode === "years"){
      const base = Math.floor(st.vy / 12) * 12;
      head = `<span class="nq-ttl">${dg(base)} – ${dg(base + 11)}</span>`;
      body = `<div class="nq-mgrid">${Array.from({ length: 12 }, (_, i) => base + i).map(y => `<button type="button" class="nq-mb${y === st.vy ? " on" : ""}" data-y="${y}">${yTxt(y)}</button>`).join("")}</div>`;
    } else if (st.mode === "months"){
      head = `<button type="button" class="nq-tb" data-mode="years" aria-label="${esc(T("اختيار السنة"))}">${yTxt(st.vy)}</button>`;
      body = `<div class="nq-mgrid">${Array.from({ length: 12 }, (_, i) => i + 1).map(m => `<button type="button" class="nq-mb${m === st.vm ? " on" : ""}" data-m="${m}">${esc(monthName(st.cal, st.vy, m))}</button>`).join("")}</div>`;
    } else {
      const mi = monthInfo(st.cal, st.vy, st.vm), lead = wday(mi.first), start = addDays(mi.first, -lead), td = todayIso();
      const l = limits(ctl.inp, st.role, st.from);
      const lo = r ? st.from : "", hi = r ? (st.role === "to" ? (st.to || "") : st.to) : "";
      head = `<button type="button" class="nq-tb" data-mode="months" aria-label="${esc(T("اختيار الشهر"))}">${esc(monthName(st.cal, st.vy, st.vm))}</button><button type="button" class="nq-tb" data-mode="years" aria-label="${esc(T("اختيار السنة"))}">${yTxt(st.vy)}</button>`;
      let cells = "";
      for (let i = 0; i < 42; i++){
        const s = addDays(start, i), out = i < lead || i >= lead + mi.len;
        const sel = r ? (s === lo || s === hi) : s === st.sel;
        const cls = ["nq-d", out ? "o" : "", s === td ? "t" : "", sel ? "s" : "", r && lo && hi && s > lo && s < hi ? "r" : "", r && s === lo && hi ? "rs" : "", r && s === hi && lo ? "re" : ""].filter(Boolean).join(" ");
        if (i % 7 === 0) cells += (i ? "</div>" : "") + '<div class="nq-row" role="row">';
        cells += `<button type="button" role="gridcell" class="${cls}" data-d="${s}" tabindex="${s === st.focus ? 0 : -1}" aria-label="${esc(longDate(s, st.cal, true))}" aria-selected="${sel}"${s === td ? ' aria-current="date"' : ""}${outside(s, l) ? " disabled" : ""}>${dg(dayNum(st.cal, s))}</button>`;
      }
      body = `<div class="nq-wd" aria-hidden="true">${wdNames().map(n => `<span>${esc(n)}</span>`).join("")}</div><div class="nq-grid" role="grid" aria-label="${esc(monthName(st.cal, st.vy, st.vm) + " " + st.vy)}">${cells}</div></div>`;
    }
    const navL = T(st.mode === "years" ? "السنوات السابقة" : st.mode === "months" ? "السنة السابقة" : "الشهر السابق"), navR = T(st.mode === "years" ? "السنوات التالية" : st.mode === "months" ? "السنة التالية" : "الشهر التالي");
    box.innerHTML = `<div class="nq-top"><div class="nq-seg" role="radiogroup" aria-label="${esc(T("نوع التقويم"))}"><button type="button" role="radio" data-cal="gregory" aria-checked="${!isH}">${T("ميلادي")}</button><button type="button" role="radio" data-cal="islamic" aria-checked="${isH}">${T("هجري")}</button></div>${hint}</div>
      <div class="nq-head"><button type="button" class="nq-nav" data-nav="-1" aria-label="${esc(navL)}">${ICON.prev}</button><div class="nq-title">${head}</div><button type="button" class="nq-nav" data-nav="1" aria-label="${esc(navR)}">${ICON.next}</button></div>${body}
      <p class="nq-alt" aria-live="polite">${esc(altLine())}</p>`;
    if (hadDay){ const d = box.querySelector('.nq-d[tabindex="0"]'); if (d) d.focus({ preventScroll: true }); }
    else if (keep){ const k = box.querySelector(keep); if (k) k.focus({ preventScroll: true }); }
  }
  function altLine(){
    const { st } = cur, s = st.sel || (st.role === "to" ? st.to : st.role === "from" ? st.from : "") || st.focus; if (!s) return "";
    return T("يوافق") + " " + longDate(s, st.cal === "islamic" ? "gregory" : "islamic", true);
  }
  function quickDate(k){
    const t = todayIso(), cal = cur.st.cal;
    if (k === "today") return t; if (k === "tomorrow") return addDays(t, 1); if (k === "week") return addDays(t, 7);
    const h = toH(t), p = parseIso(t), mi = cal === "islamic" ? monthInfo(cal, h.y, h.m) : monthInfo(cal, p.y, p.m);
    return k === "mstart" ? mi.first : addDays(mi.first, mi.len - 1);
  }
  function quickRange(k){
    const t = todayIso(), cal = cur.st.cal, h = toH(t), p = parseIso(t);
    const mi = off => cal === "islamic" ? monthInfo(cal, h.y, h.m + off) : monthInfo(cal, p.y, p.m + off);
    if (k === "r7") return [addDays(t, -6), t];
    if (k === "r30") return [addDays(t, -29), t];
    if (k === "rm") return [mi(0).first, t];
    if (k === "rlm"){ const m = mi(-1); return [m.first, addDays(m.first, m.len - 1)]; }
    if (k === "ry") return [cal === "islamic" ? hStart(h.y, 1) : iso(p.y, 1, 1), t];
    return null;
  }
  function renderFoot(){
    const { el, ctl, st } = cur, f = el.querySelector(".nq-foot"), v = raw(ctl.inp), r = ctl.inp.__nqRange, chips = [];
    if (ctl.kind === "date" || ctl.kind === "datetime"){
      if (r && r.quick) [["r7", "آخر 7 أيام"], ["r30", "آخر 30 يومًا"], ["rm", "هذا الشهر"], ["rlm", "الشهر الماضي"], ["ry", "هذه السنة"]].forEach(([k, l]) => chips.push(`<button type="button" class="nq-chip" data-qr="${k}">${T(l)}</button>`));
      else {
        const list = dateKind(ctl.inp) === "past" ? [["today", "اليوم"]] : [["today", "اليوم"], ["tomorrow", "غدًا"], ["week", "بعد أسبوع"], ["mstart", "بداية الشهر"], ["mend", "نهاية الشهر"]];
        const l = limits(ctl.inp, st.role, st.from);
        list.forEach(([k, lb]) => { const d = quickDate(k); if (!outside(d, l)) chips.push(`<button type="button" class="nq-chip" data-q="${k}">${T(lb)}</button>`); });
      }
    }
    if (ctl.kind === "time"){
      cfg().favs.forEach(t => chips.push(`<button type="button" class="nq-chip" data-qt="${t}">${esc(fmtTime(t))}</button>`));
      chips.push(`<button type="button" class="nq-chip" data-qt="now">${T("الوقت الحالي")}</button>`);
    }
    const clr = v && !ctl.inp.required ? `<button type="button" class="nq-chip clr" data-clear>${T(ctl.kind === "time" ? "مسح الوقت" : "مسح التاريخ")}</button>` : "";
    const typed = cur.sheet ? `<button type="button" class="nq-chip" data-type>${T("إدخال يدوي")}</button>` : "";
    const acts = ctl.kind !== "date" ? `<div class="nq-acts"><button type="button" class="btn small" data-cancel>${T("إلغاء")}</button><button type="button" class="btn small primary" data-ok>${T("تأكيد")}</button></div>` : "";
    f.innerHTML = (chips.length || clr || typed ? `<div class="nq-quick">${chips.join("")}${clr}${typed}</div>` : "") + `<p class="nq-perr" role="alert" hidden></p>` + acts;
  }

  // time wheels
  function timeCols(){
    const h24 = cfg().h24, mins = Array.from({ length: 60 }, (_, i) => i);
    return (h24 ? [] : [["p", [0, 1], "الفترة"]]).concat([["h", h24 ? Array.from({ length: 24 }, (_, i) => i) : Array.from({ length: 12 }, (_, i) => i + 1), "الساعة"], ["m", mins, "الدقائق"]]);
  }
  const pLabel = i => EN() ? (i ? "PM" : "AM") : (i ? "م" : "ص");
  function idxOf(k){ const { st } = cur, h24 = cfg().h24; return k === "h" ? (h24 ? st.th : (st.th % 12 || 12) - 1) : k === "m" ? st.tm : (st.th >= 12 ? 1 : 0); }
  function renderTime(){
    const { el, st } = cur, box = el.querySelector(".nq-timebox");
    const [h, m] = (/^\d{2}:\d{2}$/.test(st.time) ? st.time : "09:00").split(":").map(Number); st.th = h; st.tm = m;
    box.innerHTML = `<div class="nq-tprev" aria-live="polite"></div><div class="nq-wheels">${timeCols().map(([k, items, lab]) => `<div class="nq-col nq-c-${k}"><span class="nq-band" aria-hidden="true"></span>
      <button type="button" class="nq-step" data-step="${k}:-1" tabindex="-1" aria-label="${esc(T("السابق"))}">${ICON.up}</button>
      <div class="nq-wheel" role="listbox" tabindex="0" data-wheel="${k}" aria-label="${esc(T(lab))}"><div class="nq-pad"></div>${items.map((v, i) => `<div class="nq-it" role="option" id="nqo-${k}-${i}" data-i="${i}" aria-selected="false">${k === "p" ? pLabel(v) : dg(pad(v))}</div>`).join("")}<div class="nq-pad"></div></div>
      <button type="button" class="nq-step" data-step="${k}:1" tabindex="-1" aria-label="${esc(T("التالي"))}">${ICON.down}</button></div>`).join("")}</div>`;
    paintTime();
  }
  function paintTime(){
    const { el, st } = cur, t = `${pad(st.th)}:${pad(st.tm)}`, pv = el.querySelector(".nq-tprev"); if (pv) pv.textContent = fmtTime(t);
    el.querySelectorAll(".nq-wheel").forEach(w => { const i = idxOf(w.dataset.wheel); w.querySelectorAll(".nq-it").forEach(it => { const on = +it.dataset.i === i; it.classList.toggle("on", on); it.setAttribute("aria-selected", on); }); w.setAttribute("aria-activedescendant", `nqo-${w.dataset.wheel}-${i}`); });
  }
  function setIdx(k, i, scroll){
    const { st, el } = cur, h24 = cfg().h24, n = k === "h" ? (h24 ? 24 : 12) : k === "m" ? 60 : 2;
    i = ((i % n) + n) % n;
    if (k === "h") st.th = h24 ? i : ((i + 1) % 12) + (st.th >= 12 ? 12 : 0);
    else if (k === "m") st.tm = i;
    else st.th = (st.th % 12) + (i ? 12 : 0);
    paintTime();
    if (scroll){ const w = el.querySelector(`.nq-wheel[data-wheel="${k}"]`); if (w){ w.scrollTo({ top: idxOf(k) * IH, behavior: "smooth" }); } }
  }
  function setupWheels(){
    cur.el.querySelectorAll(".nq-wheel").forEach(w => {
      const k = w.dataset.wheel; w.scrollTop = idxOf(k) * IH; let tm;
      w.addEventListener("scroll", () => {
        clearTimeout(tm);
        tm = setTimeout(() => { if (!cur || !w.isConnected) return; const i = Math.max(0, Math.min(w.querySelectorAll(".nq-it").length - 1, Math.round(w.scrollTop / IH))); if (i !== idxOf(k)) setIdx(k, i, false); }, 110);
      }, { passive: true });
    });
  }
  function setTime(t){ const { st } = cur; [st.th, st.tm] = t.split(":").map(Number); paintTime(); cur.el.querySelectorAll(".nq-wheel").forEach(w => { w.scrollTo({ top: idxOf(w.dataset.wheel) * IH, behavior: "smooth" }); }); }
  function perr(msg){ const p = cur && cur.el.querySelector(".nq-perr"); if (p){ p.textContent = msg; p.hidden = !msg; } }

  // events inside the picker
  function pickDay(s){
    const { ctl, st } = cur, r = ctl.inp.__nqRange;
    if (ctl.kind === "datetime"){ st.sel = s; st.focus = s; perr(""); renderCal(); return; }
    if (r && st.role === "from"){
      r.from.__nq.set(s); st.from = s;
      if (st.to && st.to < s){ r.to.__nq.set(""); st.to = ""; }
      st.role = "to"; st.focus = s; renderCal(); renderFoot(); const d = cur.el.querySelector('.nq-d[tabindex="0"]'); if (d) d.focus({ preventScroll: true }); return;
    }
    if (r && st.role === "to"){ if (st.from && s < st.from) return; r.to.__nq.set(s); finish(); return; }
    ctl.set(s); finish();
  }
  function onClick(e){
    if (!cur) return; const b = e.target.closest("button, .nq-it"); if (!b) return;
    const { ctl, st } = cur, r = ctl.inp.__nqRange;
    if (b.dataset.cal){ st.cal = b.dataset.cal; if (window.UserPrefs) UserPrefs.set("dtCal", st.cal); if (ctl.inp.dataset.cal) ctl.inp.dataset.cal = st.cal; st.mode = "days"; setView(st, st.sel || st.focus); renderCal(); renderFoot(); syncAll(); return; }
    if (b.dataset.nav){ const k = +b.dataset.nav; if (st.mode === "days"){ st.vm += k; const mi = monthInfo(st.cal, st.vy, st.vm); st.vy = mi.y; st.vm = mi.m; st.focus = addDays(mi.first, Math.min(dayNum(st.cal, st.focus), mi.len) - 1); } else st.vy += st.mode === "years" ? 12 * k : k; renderCal(); return; }
    if (b.dataset.mode){ st.mode = b.dataset.mode; renderCal(); const f = cur.el.querySelector(".nq-mb.on") || cur.el.querySelector(".nq-mb"); if (f) f.focus({ preventScroll: true }); return; }
    if (b.dataset.y){ st.vy = +b.dataset.y; st.mode = "months"; renderCal(); const f = cur.el.querySelector(".nq-mb.on"); if (f) f.focus({ preventScroll: true }); return; }
    if (b.dataset.m){ st.vm = +b.dataset.m; st.mode = "days"; const mi = monthInfo(st.cal, st.vy, st.vm); st.focus = addDays(mi.first, Math.min(dayNum(st.cal, st.focus), mi.len) - 1); renderCal(); const f = cur.el.querySelector('.nq-d[tabindex="0"]'); if (f) f.focus({ preventScroll: true }); return; }
    if (b.dataset.d){ if (!b.disabled) pickDay(b.dataset.d); return; }
    if (b.dataset.q){ const d = quickDate(b.dataset.q); if (ctl.kind === "datetime"){ st.sel = d; st.focus = d; setView(st, d); renderCal(); return; } if (r){ st.role === "to" ? r.to.__nq.set(d) : r.from.__nq.set(d); } else ctl.set(d); finish(); return; }
    if (b.dataset.qr){ const [a, z] = quickRange(b.dataset.qr); r.from.__nq.set(a); r.to.__nq.set(z); finish(); return; }
    if (b.dataset.qt){ const t = b.dataset.qt === "now" ? nowTime() : b.dataset.qt; if (ctl.kind === "time"){ ctl.set(t); finish(); } else setTime(t); return; }
    if (b.hasAttribute("data-clear")){ ctl.set(""); finish(); return; }
    if (b.hasAttribute("data-type")){ const c = ctl; close(); c.typing = true; c.vis.focus(); c.vis.select(); return; }
    if (b.hasAttribute("data-cancel")){ finish(); return; }
    if (b.hasAttribute("data-ok")){ confirmTime(); return; }
    if (b.dataset.step){ const [k, d] = b.dataset.step.split(":"); setIdx(k, idxOf(k) + +d, true); return; }
    if (b.classList.contains("nq-it")){ const w = b.closest(".nq-wheel"); setIdx(w.dataset.wheel, +b.dataset.i, true); w.focus({ preventScroll: true }); }
  }
  function confirmTime(){
    const { ctl, st } = cur, t = `${pad(st.th)}:${pad(st.tm)}`;
    if (ctl.kind === "time"){ ctl.set(t); finish(); return; }
    if (!st.sel){ perr(T("اختر التاريخ أولاً")); return; }
    ctl.set(st.sel + "T" + t); finish();
  }
  function onHover(e){
    if (!cur) return; const { ctl, st } = cur, r = ctl.inp.__nqRange; if (!r || st.role !== "to" || !st.from) return;
    const b = e.target.closest(".nq-d"); if (!b || b.disabled) return; const hv = b.dataset.d;
    cur.el.querySelectorAll(".nq-d").forEach(x => x.classList.toggle("r", x.dataset.d > st.from && x.dataset.d < hv));
  }
  function onKey(e){
    if (!cur) return; const { st, el, ctl } = cur, t = e.target;
    if (t.classList.contains("nq-d")){
      const s = t.dataset.d, rtl = el.dir === "rtl"; let n = null;
      switch (e.key){
        case "ArrowRight": n = addDays(s, rtl ? -1 : 1); break;
        case "ArrowLeft": n = addDays(s, rtl ? 1 : -1); break;
        case "ArrowUp": n = addDays(s, -7); break;
        case "ArrowDown": n = addDays(s, 7); break;
        case "Home": n = addDays(s, -wday(s)); break;
        case "End": n = addDays(s, 6 - wday(s)); break;
        case "PageUp": n = shiftMonth(st.cal, s, e.shiftKey ? -12 : -1); break;
        case "PageDown": n = shiftMonth(st.cal, s, e.shiftKey ? 12 : 1); break;
        case "Enter": case " ": e.preventDefault(); if (!t.disabled) pickDay(s); return;
      }
      if (n){ e.preventDefault(); st.focus = n; const mi = monthInfo(st.cal, st.vy, st.vm); if (n < mi.first || n > addDays(mi.first, mi.len - 1)) setView(st, n); renderCal(); const d = el.querySelector('.nq-d[tabindex="0"]'); if (d) d.focus({ preventScroll: true }); }
      return;
    }
    if (t.classList.contains("nq-wheel")){
      const k = t.dataset.wheel, i = idxOf(k), last = t.querySelectorAll(".nq-it").length - 1; let n = null;
      if (e.key === "ArrowUp") n = i - 1; else if (e.key === "ArrowDown") n = i + 1; else if (e.key === "PageUp") n = i - 5; else if (e.key === "PageDown") n = i + 5; else if (e.key === "Home") n = 0; else if (e.key === "End") n = last;
      else if (e.key === "Enter"){ e.preventDefault(); confirmTime(); return; }
      if (n !== null){ e.preventDefault(); setIdx(k, k === "p" ? Math.max(0, Math.min(1, n)) : n, true); }
      return;
    }
    if (e.key === "Tab" && ctl.kind === "date"){
      const f = [...el.querySelectorAll("button:not([disabled]), [tabindex='0']")].filter(x => x.tabIndex >= 0);
      if (f.length && !e.shiftKey && t === f[f.length - 1]){ e.preventDefault(); f[0].focus(); }
      else if (f.length && e.shiftKey && t === f[0]){ e.preventDefault(); f[f.length - 1].focus(); }
    }
  }
  const syncAll = () => document.querySelectorAll(".nq-src").forEach(i => i.__nq && i.__nq.sync());

  document.addEventListener("pointerdown", e => { if (cur && !cur.el.contains(e.target) && !cur.ctl.wrap.contains(e.target) && !(cur.bd && cur.bd === e.target)) close(); }, true);
  document.addEventListener("keydown", e => { if (cur && e.key === "Escape"){ e.preventDefault(); e.stopPropagation(); finish(); } }, true);
  window.addEventListener("resize", () => { if (cur) place(); });
  document.addEventListener("scroll", e => { if (cur && !cur.el.contains(e.target)) place(); }, true);
  window.addEventListener("hashchange", () => close());
  window.addEventListener("app:settings", syncAll);
  window.addEventListener("app:prefs", syncAll);

  /* ---------- ranges ---------- */
  const PAIRS = [["anFrom", "anTo", { quick: true }], ["rqDelegFrom", "rqDelegUntil"], ["inStart", "inEnd"]];
  const NAME_PAIRS = [["start", "end"], ["issued", "expires"]];
  function pair(A, B, o = {}){
    if (!A || !B || A === B) return;
    const g = { from: A, to: B, quick: !!o.quick }; A.__nqRange = { ...g, role: "from" }; B.__nqRange = { ...g, role: "to" };
    enhance(A); enhance(B);
  }
  function autoPair(inp){
    if (inp.__nqRange || inp.type !== "date") return;
    for (const [a, b, o] of PAIRS) if (inp.id === a || inp.id === b){ pair(document.getElementById(a), document.getElementById(b), o); return; }
    for (const [a, b] of NAME_PAIRS) if (inp.name === a || inp.name === b){
      const scope = inp.closest("form, .lf-row, .ig-row, dialog, .modal") || inp.parentNode;
      pair(scope.querySelector(`input[type=date][name="${a}"]`), scope.querySelector(`input[type=date][name="${b}"]`)); return;
    }
    const row = inp.closest(".hr-drow[data-after]");
    if (row) pair(document.querySelector(`.hr-drow[data-f="${row.dataset.after}"] input[type=date]`), inp);
  }

  /* ---------- upgrade every date and time field, now and when pages draw new ones ---------- */
  const SEL = 'input[type="date"], input[type="time"], input[type="datetime-local"]';
  function scan(root){
    const list = []; if (root.matches && root.matches(SEL)) list.push(root); if (root.querySelectorAll) list.push(...root.querySelectorAll(SEL));
    list.forEach(i => { if (i.__nq || i.hasAttribute("data-native")) return; autoPair(i); enhance(i); });
  }
  new MutationObserver(ms => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) scan(n); }).observe(document.documentElement, { childList: true, subtree: true });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => scan(document)); else scan(document);

  const api = { attach: enhance, open: el => { const c = enhance(el); if (c) open(c, true); }, close };
  window.NasaqDatePicker = { ...api, format: fmtDate, parse: parseDate, today: todayIso, toHijri: s => ({ ...toH(s) }), fromHijri: fromH, hijriMonthLength: hLen, addDays };
  window.NasaqTimePicker = { ...api, format: fmtTime, parse: parseTime, now: nowTime };
  window.NasaqDateTimePicker = { ...api };
  window.NasaqDateRangePicker = { attach: (from, to, opts) => pair(from, to, opts), ...{ open: api.open, close } };
})();
