/* Interface language: العربية (default, RTL) or English (LTR).
   - The interface text is written in Arabic in the markup and the scripts; locales/en.json maps each Arabic interface
     string (the key) to its English text, plus "patterns" for strings that carry numbers ("{n} مهام").
     locales/ar.json holds the Arabic metadata (Arabic is the source, so it needs no strings).
   - In English, every interface text node and the placeholder / title / aria-label attributes are swapped from the
     dictionary, including what the scripts draw later (a MutationObserver). Only exact interface strings change, so
     what people typed (tasks, associations, notes, letters…) stays as written; inputs, editors and anything inside
     [data-i18n-skip] are never touched.
   - Dates and numbers: Intl and toLocale…String calls made with an Arabic locale give English output (same calendar,
     same Asia/Riyadh time zone).
   - The choice is kept per person (UserPrefs "lang", so it follows them to other devices and after signing in again)
     and in localStorage (so the login page and the first paint already use it). Changing it reloads the page; the
     session stays signed in. */
(() => {
  const LS = "app-lang";
  const read = () => { try { return localStorage.getItem(LS) === "en" ? "en" : "ar"; } catch { return "ar"; } };
  const lang = read(), EN = lang === "en";
  const root = document.documentElement;
  root.lang = lang; root.dir = EN ? "ltr" : "rtl"; root.classList.toggle("lang-en", EN);

  /* ---------- dates and numbers ---------- */
  if (EN){
    const map = l => {
      const s = Array.isArray(l) ? l[0] : l;
      if (typeof s !== "string" || !/^ar(\b|-)/i.test(s)) return l;
      // keep the calendar (e.g. -u-ca-islamic-umalqura), drop the Arabic digits setting
      const m = s.replace(/-nu-[a-z0-9]+/i, "").match(/-u-(.+)$/);
      return "en-GB" + (m ? "-u-" + m[1] : "");
    };
    const wrap = (C) => { const W = function(l, o){ return new C(map(l), o); }; W.prototype = C.prototype; W.supportedLocalesOf = C.supportedLocalesOf.bind(C); return W; };
    Intl.DateTimeFormat = wrap(Intl.DateTimeFormat);
    Intl.NumberFormat = wrap(Intl.NumberFormat);
    if (Intl.RelativeTimeFormat) Intl.RelativeTimeFormat = wrap(Intl.RelativeTimeFormat);
    if (Intl.PluralRules) Intl.PluralRules = wrap(Intl.PluralRules);
    const D = Date.prototype, N = Number.prototype;
    ["toLocaleDateString", "toLocaleTimeString", "toLocaleString"].forEach(k => { const f = D[k]; D[k] = function(l, o){ return f.call(this, map(l), o); }; });
    const nf = N.toLocaleString; N.toLocaleString = function(l, o){ return nf.call(this, map(l), o); };
  }

  /* ---------- the dictionary ---------- */
  let dict = null, pats = [];
  const norm = s => s.replace(/\s+/g, " ").trim();
  function tr(s){
    if (!dict || !s) return null;
    const k = norm(s); if (k.length < 2 || !/[؀-ۿ]/.test(k)) return null;
    if (Object.prototype.hasOwnProperty.call(dict, k)) return dict[k];
    // {1} puts the captured text back as is; {t1} translates it too ("اليوم · 10:00 ص" → "Today · 10:00 AM")
    for (const [re, out] of pats){ const m = k.match(re); if (m) return out.replace(/\{(t?)(\d)\}/g, (_, t, i) => { const v = m[+i] ?? ""; return t ? (tr(v) ?? v) : v; }); }
    return null;
  }
  // the brand line in the title: "الرئيسية · نَسَق"
  const trTitle = t => t.split(" · ").map(p => tr(p) || p).join(" · ");

  const SKIP = "script,style,textarea,input,select option[data-user],code,pre,[contenteditable=''],[contenteditable=true],[data-i18n-skip],.hr-paper,.hr-ed-rich,.lib-doc,.ProseMirror";
  const ATTRS = ["placeholder", "title", "aria-label", "data-tip"];
  function swapText(n){
    const p = n.parentElement; if (!p || p.closest(SKIP)) return;
    const v = n.data; if (!/[؀-ۿ]/.test(v)) return;
    const t = tr(v); if (t == null) return;
    const lead = v.match(/^\s*/)[0], tail = v.match(/\s*$/)[0];
    n.data = lead + t + tail;
  }
  function swapAttrs(el){
    if (el.closest && el.closest("[data-i18n-skip]")) return;
    for (const a of ATTRS){ const v = el.getAttribute && el.getAttribute(a); if (v && /[؀-ۿ]/.test(v)){ const t = tr(v); if (t != null) el.setAttribute(a, t); } }
    if (el.tagName === "INPUT" && (el.type === "button" || el.type === "submit") && el.value){ const t = tr(el.value); if (t != null) el.value = t; }
  }
  function walk(node){
    if (!node) return;
    if (node.nodeType === 3){ swapText(node); return; }
    if (node.nodeType !== 1) return;
    if (node.matches && node.matches("script,style")) return;
    swapAttrs(node);
    node.querySelectorAll && node.querySelectorAll("[placeholder],[title],[aria-label],[data-tip],input[type=button],input[type=submit]").forEach(swapAttrs);
    const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT); let t; while ((t = w.nextNode())) swapText(t);
  }

  let queue = new Set(), qT = 0;
  const flush = () => { qT = 0; const q = queue; queue = new Set(); q.forEach(walk); if (document.title) { const t = trTitle(document.title); if (t !== document.title) document.title = t; } };
  const push = n => { queue.add(n); if (!qT) qT = requestAnimationFrame(flush); };

  async function load(){
    try {
      const r = await fetch("/locales/en.json?v=" + (window.I18N_V || "1"), { cache: "no-cache" });
      const j = await r.json();
      dict = {}; for (const [k, v] of Object.entries(j.strings || {})) dict[norm(k)] = v;
      pats = (j.patterns || []).map(([re, out]) => [new RegExp(re), out]);
    } catch (e){ console.error("i18n", e); dict = {}; }
  }
  if (EN){
    root.classList.add("i18n-wait");
    const done = () => root.classList.remove("i18n-wait");
    setTimeout(done, 2500);
    const ready = load();
    const start = () => ready.then(() => {
      walk(document.body); flush(); done();
      new MutationObserver(ms => { for (const m of ms){
        if (m.type === "characterData") push(m.target);
        else if (m.type === "attributes") swapAttrs(m.target);
        else m.addedNodes.forEach(push);
      } }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
      new MutationObserver(() => { const t = trTitle(document.title); if (t !== document.title) document.title = t; }).observe(document.querySelector("title"), { childList: true, characterData: true, subtree: true });
    });
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
  }

  /* ---------- the switcher in the header ---------- */
  const NAMES = { ar: ["العربية", "Arabic"], en: ["English", "الإنجليزية"] };
  function set(l){
    l = l === "en" ? "en" : "ar";
    try { localStorage.setItem(LS, l); } catch {}
    if (window.UserPrefs && UserPrefs.get("lang", "ar") !== l) UserPrefs.set("lang", l);
    if (l !== lang) setTimeout(() => location.reload(), 900);
  }
  function mount(){
    const tools = document.querySelector(".top-tools"); if (!tools || document.getElementById("langWrap")) return;
    const w = document.createElement("div"); w.className = "lang-wrap"; w.id = "langWrap"; w.setAttribute("data-i18n-skip", "");
    w.innerHTML = `<button class="lang-btn" id="langBtn" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="${EN ? "Language" : "اللغة"}" title="${EN ? "Interface language" : "لغة الواجهة"}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg><b>${EN ? "EN" : "AR"}</b></button>
      <div class="lang-menu" id="langMenu" role="menu" hidden>${["ar", "en"].map(l => `<button type="button" role="menuitemradio" aria-checked="${l === lang}" data-lang="${l}" lang="${l}" dir="${l === "ar" ? "rtl" : "ltr"}"><span><b>${NAMES[l][0]}</b><small>${NAMES[l][1]}</small></span>${l === lang ? `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>` : ""}</button>`).join("")}</div>`;
    const bell = tools.querySelector("#bell"); tools.insertBefore(w, bell || tools.firstChild);
    const btn = w.querySelector("#langBtn"), menu = w.querySelector("#langMenu");
    const show = v => { menu.hidden = !v; btn.setAttribute("aria-expanded", String(v)); };
    btn.addEventListener("click", e => { e.stopPropagation(); show(menu.hidden); });
    menu.addEventListener("click", e => { const b = e.target.closest("[data-lang]"); if (!b) return; show(false); if (b.dataset.lang !== lang){ document.body.style.opacity = ".6"; set(b.dataset.lang); } });
    document.addEventListener("click", e => { if (!w.contains(e.target)) show(false); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") show(false); });
  }
  // the login page gets the same switcher in its corner
  function mountLogin(){
    const lg = document.querySelector(".lg-card, .login .lg-form, #login"); if (!lg || document.getElementById("lgLang")) return;
    const b = document.createElement("button"); b.type = "button"; b.id = "lgLang"; b.className = "lg-lang"; b.setAttribute("data-i18n-skip", "");
    b.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/></svg>${EN ? "العربية" : "English"}`;
    b.title = EN ? "التبديل إلى العربية" : "Switch to English";
    b.addEventListener("click", () => set(EN ? "ar" : "en"));
    lg.append(b);
  }
  // on a phone the header keeps the essentials; language, theme and the privacy eye move into the account menu
  function mountMobile(){
    const menu = document.getElementById("acctMenu"); if (!menu || document.getElementById("acctLang")) return;
    const out = document.getElementById("acctOut");
    const mk = (id, label, run) => { const b = document.createElement("button"); b.type = "button"; b.className = "acct-item acct-m"; b.id = id; b.setAttribute("role", "menuitem"); b.textContent = label; b.addEventListener("click", run); menu.insertBefore(b, out); return b; };
    const lb = mk("acctLang", EN ? "العربية — Arabic" : "English — الإنجليزية", () => set(EN ? "ar" : "en")); lb.setAttribute("data-i18n-skip", ""); lb.lang = EN ? "ar" : "en";
    mk("acctTheme", "تغيير المظهر", () => { const t = document.getElementById("themeBtn"); t && t.click(); });
    mk("acctPriv", "إظهار المعلومات الشخصية أو إخفاؤها", () => { const p = document.getElementById("privBtn"); p && p.click(); });
  }
  const boot = () => { mount(); mountLogin(); mountMobile(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot); else boot();
  // the person's saved choice (another device, or after signing in) wins once their preferences arrive
  window.addEventListener("app:prefs", () => { const p = window.UserPrefs && UserPrefs.get("lang", null); if (p && p !== read()){ try { localStorage.setItem(LS, p); } catch {} location.reload(); } });

  window.I18n = { lang, set, t: s => (EN && tr(s)) || s, locale: () => (EN ? "en-GB" : "ar-SA") };
})();
