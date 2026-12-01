/* الاجتماعات والقرارات › قوالب المحاضر (window.MinutesTpl): one template per meeting type, independent of each other.
   - A template = { id, name, types[], body (HTML with {{fields}}), css (rules under .T), digits latn|arab, source, version, updatedAt, updatedBy }.
     In the body: {{field}} for the meeting's data; a table row (or list item) with data-each="list" repeats for each entry,
     with data-blank="5" (or "role|role|…") for the empty rows of the official form when there is nothing to list;
     data-if="list or field" shows an element only when it has something; <div class="nd-break"></div> starts a new page;
     <div data-generic></div> puts the standard minutes output (used until an official form is given for that type).
   - Stored in settings/minutes = { tpls: { id: template }, defaults: { type: id }, hist: { id: [older versions] } } (admins write).
     Without a stored copy, the built-in template is used. Saving keeps the previous version (up to 15) to restore.
   - Approved minutes keep a copy of the template they were approved on (meetings.doc.tpl), so later edits never change them;
     minutes approved before templates existed keep the standard output.
   - The documents are drawn by js/doc-engine.js (preview, print and PDF from the same pages). */
(() => {
  const $ = id => document.getElementById(id);
  const T = s => (window.I18n && I18n.t ? I18n.t(s) : s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TYPES = ["اجتماع مجلس الإدارة", "جمعية عمومية عادية", "جمعية عمومية غير عادية", "اجتماع لجنة", "اجتماع إداري", "اجتماع آخر"];

  /* ---------- built-in templates ---------- */
  // «نموذج محضر مجلس إدارة مفرغ»: the official form, as given (texts, tables, order, the signature page)
  const BOARD_BODY = `<div class="mt-daterow"><span><b>اليوم :</b> <i>{{اليوم}}</i></span><span><b>التاريخ :</b> <i>{{التاريخ_الهجري}}</i></span><span><b>الموافق :</b> <i>{{التاريخ_الميلادي}}</i></span></div>
<h1 class="mt-title">محضر اجتماع مجلس الإدارة رقم ( {{رقم_الاجتماع}} ) في دورته {{ترتيب_الدورة}} لعام {{السنة}}م</h1>
<p class="mt-l">الحمد لله والصلاة والسلام على رسول الله.</p>
<p class="mt-l">ففي اليوم الموضح أعلاه عُقِدَ الاجتماع لمجلس الإدارة لجمعية ( {{اسم_الجمعية}} ) وذلك في مقر جمعية ( {{مقر_الجمعية}} )، وقد بدأ الاجتماع في الساعة {{وقت_البداية}} وانتهى في الساعة {{وقت_النهاية}} وحضره الأعضاء الآتية أسماؤهم:</p>
<table class="mt-t mt-mem"><colgroup><col class="c-n"><col class="c-name"><col class="c-role"></colgroup><thead><tr><th>م</th><th>الاسم</th><th>المنصب</th></tr></thead><tbody><tr data-each="الحاضرون" data-min="5" data-blank="رئيس مجلس الإدارة|نائب رئيس مجلس الإدارة|عضو مجلس إدارة|عضو مجلس إدارة|عضو مجلس إدارة"><td>{{م}}</td><td>{{الاسم}}</td><td>{{المنصب}}</td></tr></tbody></table>
<p class="mt-bul"><span class="mt-dot" aria-hidden="true">•</span>وناقش الأعضاء الحاضرون البنود التالية:</p>
<table class="mt-t mt-dec"><colgroup><col class="c-n"><col class="c-topic"><col class="c-dec"></colgroup><thead><tr><th>م</th><th>المحور</th><th>القرارات والتوصيات</th></tr></thead><tbody><tr data-each="القرارات"><td>{{م}}</td><td>{{المحور}}</td><td>{{القرار}}</td></tr></tbody></table>
<div class="nd-break"></div>
<p class="mt-bul"><span class="mt-dot" aria-hidden="true">•</span>وقد أقرت التوصيات السابقة في محضر الاجتماع أعلاه من قبل أعضاء مجلس الإدارة وهم:</p>
<table class="mt-t mt-sig" data-rows="whole" style="--sigh:{{ارتفاع_صف_التوقيع}}"><colgroup><col class="c-n"><col class="c-name"><col class="c-role"><col class="c-sign"></colgroup><thead><tr><th>م</th><th>الاسم</th><th>المنصب</th><th>التوقيع</th></tr></thead><tbody><tr data-each="الحاضرون" data-min="5" data-blank="رئيس مجلس الإدارة|نائب رئيس مجلس الإدارة|عضو مجلس الإدارة|عضو مجلس الإدارة|عضو مجلس الإدارة"><td>{{م}}</td><td>{{الاسم}}</td><td>{{المنصب}}</td><td></td></tr></tbody></table>`;
  const BOARD_CSS = `.T{font-size:11pt;line-height:1.7}
.T .mt-daterow{display:flex;justify-content:space-between;gap:6mm;margin:0 0 9mm;padding:0 12mm;font-weight:700}
.T .mt-daterow span{min-width:40mm}
.T .mt-daterow i{font-style:normal;font-weight:400}
.T .mt-title{margin:0 0 10mm;font-size:12pt;font-weight:700;text-align:center;line-height:1.5}
.T .mt-l{margin:0;font-weight:700;text-align:justify}
.T .mt-bul{margin:7mm 0 4mm;padding-inline-start:4mm;font-weight:700;text-align:right}
.T .mt-bul + .mt-t{margin-top:4mm}
.T .mt-t tr.nd-rowcont td{border-top-style:dashed}
.T .mt-dot{display:inline-block;margin-inline-end:3.5mm;font-weight:700}
.T .mt-t{width:90%;margin:6mm auto 7mm;font-size:10.5pt;line-height:1.5;border-collapse:collapse;table-layout:fixed}
.T .mt-t th,.T .mt-t td{border:.6pt solid #bfbfbf;padding:3px 6px;text-align:center;vertical-align:middle;font-weight:700;overflow-wrap:anywhere;white-space:pre-line}
.T .mt-t thead th{background:#f2f2f2}
.T .mt-t tr{break-inside:avoid;page-break-inside:avoid}
.T .mt-t tbody tr{height:6mm}
.T .mt-t td:first-child,.T .mt-t th:first-child{text-align:center;background:#f2f2f2;font-weight:400}
.T .mt-t .c-n{width:5%}
.T .mt-mem .c-name,.T .mt-mem .c-role{width:47.5%}
.T .mt-dec .c-topic{width:25%}.T .mt-dec .c-dec{width:70%}
.T .mt-sig{width:92%}
.T .mt-sig .c-name{width:30%}.T .mt-sig .c-role{width:25%}.T .mt-sig .c-sign{width:40%}
.T .mt-sig tbody tr,.T .mt-sig tbody td{height:var(--sigh,25mm)}
.T .mt-sig td img{max-width:100%;max-height:calc(var(--sigh,25mm) - 4mm);object-fit:contain;display:block;margin:auto}`;
  const GENERIC = type => ({ body: `<div data-generic></div>`, css: "", digits: "latn", source: `المخرج القياسي الحالي لـ«${type}»، إلى حين اعتماد نموذج رسمي لهذا النوع` });
  const BUILTIN = {
    board: { id: "board", name: "محضر اجتماع مجلس الإدارة (النموذج الرسمي)", types: ["اجتماع مجلس الإدارة"], body: BOARD_BODY, css: BOARD_CSS, digits: "arab", source: "نموذج محضر مجلس إدارة مفرغ", pages: 2, builtinVer: 5 },
    ga: { id: "ga", name: "محضر الجمعية العمومية العادية", types: ["جمعية عمومية عادية"], ...GENERIC("جمعية عمومية عادية") },
    gax: { id: "gax", name: "محضر الجمعية العمومية غير العادية", types: ["جمعية عمومية غير عادية"], ...GENERIC("جمعية عمومية غير عادية") },
    committee: { id: "committee", name: "محضر اجتماع لجنة", types: ["اجتماع لجنة"], ...GENERIC("اجتماع لجنة") },
    staff: { id: "staff", name: "محضر اجتماع إداري", types: ["اجتماع إداري"], ...GENERIC("اجتماع إداري") },
    other: { id: "other", name: "محضر اجتماع آخر", types: ["اجتماع آخر"], ...GENERIC("اجتماع آخر") },
  };
  Object.values(BUILTIN).forEach(t => { t.version = 1; t.builtin = true; });
  // the standard output, for minutes approved before templates existed (never stored, never edited)
  const LEGACY = { id: "legacy", name: "المخرج القياسي", types: [], body: `<div data-generic></div>`, css: "", digits: "latn", version: 0 };

  // the fields a template can use (shown in the editor)
  const FIELDS = {
    scalars: ["اليوم", "التاريخ_الهجري", "التاريخ_الميلادي", "التاريخ_الكامل", "السنة", "السنة_الهجرية", "رقم_الاجتماع", "نوع_الاجتماع", "ترتيب_الدورة", "اسم_الجمعية", "مقر_الجمعية", "مكان_الاجتماع", "وقت_البداية", "وقت_النهاية", "رئيس_المجلس", "عدد_المؤهلين", "عدد_الحاضرين", "عدد_المعتذرين", "عدد_الغائبين", "نسبة_الحضور", "حالة_النصاب", "المحضر_والمناقشات"],
    lists: { "الحاضرون": ["م", "الاسم", "المنصب", "الملاحظة"], "المعتذرون": ["م", "الاسم", "المنصب", "سبب_الاعتذار"], "الغائبون": ["م", "الاسم", "المنصب"], "المدعوون": ["م", "الاسم", "الصفة", "الجهة"], "القرارات": ["م", "المحور", "القرار", "المسؤول", "الموعد"], "بنود_الأعمال": ["م", "البند"], "فقرات_المحضر": ["م", "النص"] },
  };

  /* ---------- stored templates ---------- */
  let db = null, store = { tpls: {}, defaults: {}, hist: {} }, unsub = null, isAdmin = false;
  const all = () => { const out = { ...BUILTIN }; Object.entries(store.tpls || {}).forEach(([id, t]) => { if (t && t.body != null) out[id] = { ...(BUILTIN[id] || {}), ...t, id, builtin: false }; }); return out; };
  const byId = id => all()[id] || null;
  function forType(type){
    const A = all(), d = (store.defaults || {})[type];
    if (d && A[d]) return A[d];
    return Object.values(A).find(t => (t.types || []).includes(type)) || A.other;
  }
  // the template a meeting is drawn with: approved minutes keep theirs
  // stored = the meeting as saved: minutes saved as approved keep the template they were approved on (the standard output for those approved before templates)
  function forMeeting(m, stored){
    if (stored && stored.status === "approved") return stored.doc && stored.doc.tpl && stored.doc.tpl.body != null ? { ...stored.doc.tpl, snapshot: true } : LEGACY;
    return forType(m.type || "اجتماع آخر");
  }
  const snap = t => t && t.id !== "legacy" ? { id: t.id, name: t.name || "", version: t.version || 1, body: t.body, css: t.css || "", digits: t.digits || "latn", pages: t.pages || 0 } : null;

  /* ---------- drawing a template ---------- */
  const AR = s => String(s).replace(/\d/g, d => "٠١٢٣٤٥٦٧٨٩"[d]);
  const fill = (s, data) => String(s).replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, k) => esc(data[k] ?? ""));
  // ctx = { scalars: {}, lists: { name: [ {field: value} ] }, generic: "<html>" } → the document's HTML (top-level blocks)
  function render(tpl, ctx){
    const box = document.createElement("div"); box.innerHTML = tpl.body || "";
    const S = ctx.scalars || {}, L = ctx.lists || {};
    const has = k => (Array.isArray(L[k]) ? L[k].length > 0 : String(S[k] ?? "").trim() !== "");
    box.querySelectorAll("[data-if]").forEach(el => { if (!el.dataset.if.split(/\s+or\s+|\|/).some(has)) el.remove(); else el.removeAttribute("data-if"); });
    box.querySelectorAll("[data-each]").forEach(row => {
      const list = L[row.dataset.each] || [], blank = row.dataset.blank || "", min = +row.dataset.min || 0;
      const items = list.length ? list.slice() : /^\d+$/.test(blank) ? Array.from({ length: +blank }, () => ({})) : blank ? blank.split("|").map(r => ({ "المنصب": r, "الصفة": r })) : [];
      while (items.length < min) items.push({});
      if (min && list.length > min) (ctx.overflow || (ctx.overflow = [])).push({ list: row.dataset.each, n: list.length, min });
      const tplHtml = row.outerHTML.replace(/\sdata-each="[^"]*"/, "").replace(/\sdata-blank="[^"]*"/, "").replace(/\sdata-min="[^"]*"/, "");
      const frag = document.createElement("template");
      frag.innerHTML = items.map((it, i) => fill(tplHtml, { ...S, ...it, "م": i + 1 })).join("");
      row.replaceWith(frag.content);
    });
    let html = fill(box.innerHTML, S);
    if (ctx.generic != null) html = html.replace(/<div data-generic=""><\/div>|<div data-generic><\/div>/g, ctx.generic);
    if (tpl.digits === "arab"){ const d = document.createElement("div"); d.innerHTML = html; const w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) n.data = AR(n.data); html = d.innerHTML; }
    return html;
  }
  // each template's own rules, under its own class
  const cls = t => "nd-tpl-" + String(t.id || "x").replace(/[^\w-]/g, "") + "-v" + (t.version || 0) + (t.builtinVer ? "b" + t.builtinVer : "") + (t.snapshot ? "s" + (String(t.css || "").length % 997) : "");
  function ensureCss(t){
    const c = cls(t), id = "css-" + c; if (!t.css || $(id)) return c;
    const st = document.createElement("style"); st.id = id; st.textContent = String(t.css).replace(/\.T\b/g, "." + c); document.head.append(st); return c;
  }

  /* ---------- «قوالب المحاضر»: list, preview, edit, defaults per type, versions ---------- */
  let edit = null; // { id, draft }
  function listHtml(can){
    const A = all(), defs = store.defaults || {};
    return `<div class="mtp">
      <p class="muted-text">لكل نوع اجتماع قالب مستقل يُستدعى تلقائياً عند المعاينة والطباعة وحفظ PDF. تعديل قالب لا يغيّر غيره، ولا يغيّر المحاضر المعتمدة سابقاً.${can ? "" : " التعديل لمدير النظام."}</p>
      <div class="og-tw"><table class="og-t mtp-t"><thead><tr><th>نوع الاجتماع</th><th>القالب المستخدم</th><th>المصدر</th><th>الإصدار</th><th></th></tr></thead><tbody>${TYPES.map(ty => { const t = forType(ty);
        return `<tr data-type="${esc(ty)}"><td><b>${esc(ty)}</b></td><td>${can ? `<select class="select mtp-def" aria-label="قالب ${esc(ty)}">${Object.values(A).map(x => `<option value="${esc(x.id)}"${x.id === t.id ? " selected" : ""}>${esc(x.name)}</option>`).join("")}</select>` : esc(t.name)}${defs[ty] ? "" : ' <small class="muted-text">(تلقائي)</small>'}</td>
          <td><small>${esc(t.source || "—")}</small></td><td>${t.builtin ? "مدمج" : "الإصدار " + (t.version || 1)}${t.updatedAt ? `<small>${esc(String(t.updatedAt).slice(0, 10))}</small>` : ""}</td>
          <td class="og-act"><button type="button" class="btn small ghost" data-tp="preview" data-id="${esc(t.id)}">معاينة</button>${can ? `<button type="button" class="btn small" data-tp="edit" data-id="${esc(t.id)}">تعديل</button>` : ""}${(store.hist || {})[t.id] && (store.hist[t.id] || []).length ? `<button type="button" class="btn small ghost" data-tp="hist" data-id="${esc(t.id)}">الإصدارات (${store.hist[t.id].length})</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div></div>`;
  }
  function editorHtml(){
    const d = edit.draft, A = all();
    return `<div class="mtp-ed card"><div class="card-h"><h2>تعديل القالب: ${esc(d.name)}</h2><span class="muted-text">${edit.id in BUILTIN ? "قالب مدمج" : ""}</span></div>
      <div class="as-grid">
        <label class="ig-f"><span>اسم القالب</span><input class="input" data-te="name" value="${esc(d.name)}"></label>
        <label class="ig-f"><span>مصدر النموذج</span><input class="input" data-te="source" value="${esc(d.source || "")}" placeholder="مثال: نموذج محضر الجمعية العمومية العادية المعتمد"></label>
        <label class="ig-f"><span>الأرقام في المحضر</span><select class="select" data-te="digits"><option value="latn"${d.digits !== "arab" ? " selected" : ""}>123</option><option value="arab"${d.digits === "arab" ? " selected" : ""}>١٢٣</option></select></label>
        <div class="ig-f as-wide"><span>أنواع الاجتماعات المرتبطة</span><div class="mtp-types">${TYPES.map(ty => `<label class="s-check"><input type="checkbox" data-tt="${esc(ty)}"${(d.types || []).includes(ty) ? " checked" : ""}> ${esc(ty)}</label>`).join("")}</div></div>
        <label class="ig-f as-wide"><span>متن القالب (HTML)</span><textarea class="input mtp-code" rows="14" dir="ltr" data-te="body" spellcheck="false">${esc(d.body)}</textarea></label>
        <details class="as-wide mtp-help"><summary>الحقول المتاحة وطريقة الاستخدام</summary>
          <p class="muted-text">حقل: <code>{{اسم_الجمعية}}</code> · صف يتكرر: <code>&lt;tr data-each="الحاضرون" data-blank="5"&gt;…{{م}} {{الاسم}}…&lt;/tr&gt;</code> · يظهر عند وجود بيانات: <code>data-if="القرارات"</code> · صفحة جديدة: <code>&lt;div class="nd-break"&gt;&lt;/div&gt;</code> · المخرج القياسي: <code>&lt;div data-generic&gt;&lt;/div&gt;</code></p>
          <p class="mtp-fields">${FIELDS.scalars.map(f => `<button type="button" class="nq-chip" data-ins="{{${f}}}">${f}</button>`).join("")}</p>
          ${Object.entries(FIELDS.lists).map(([l, fs]) => `<p class="mtp-fields"><b>${l}:</b> ${fs.map(f => `<button type="button" class="nq-chip" data-ins="{{${f}}}">${f}</button>`).join("")}</p>`).join("")}</details>
        <label class="ig-f as-wide"><span>تنسيق القالب (CSS، القواعد تحت <code>.T</code>)</span><textarea class="input mtp-code" rows="7" dir="ltr" data-te="css" spellcheck="false">${esc(d.css || "")}</textarea></label>
      </div>
      <div class="mtp-acts"><button type="button" class="btn small ghost" data-tp="edpreview">معاينة التعديل</button>${edit.id in BUILTIN ? '<button type="button" class="btn small ghost" data-tp="builtin">استعادة النموذج الأصلي</button>' : ""}<span class="spacer"></span><button type="button" class="btn small" data-tp="cancel">إلغاء</button><button type="button" class="btn small primary" data-tp="save">حفظ كإصدار جديد</button></div></div>`;
  }
  function histHtml(id){
    const h = (store.hist || {})[id] || [], t = byId(id);
    return `<div class="mtp-ed card"><div class="card-h"><h2>إصدارات: ${esc(t ? t.name : id)}</h2><button type="button" class="btn small ghost" data-tp="cancel">رجوع</button></div>
      <table class="og-t"><thead><tr><th>الإصدار</th><th>تاريخ الحفظ</th><th>بواسطة</th><th></th></tr></thead><tbody>${h.map((v, i) => `<tr><td>${v.builtin ? "النموذج المدمج" : "الإصدار " + (v.version || 1)}</td><td>${esc(String(v.replacedAt || v.updatedAt || "").slice(0, 16).replace("T", " "))}</td><td>${esc(String(v.updatedBy || "").split("@")[0] || "—")}</td>
        <td class="og-act"><button type="button" class="btn small ghost" data-tp="hprev" data-i="${i}">معاينة</button>${isAdmin ? `<button type="button" class="btn small" data-tp="hrestore" data-i="${i}">استعادة</button>` : ""}</td></tr>`).join("") || '<tr><td colspan="4" class="muted-text">لا توجد إصدارات سابقة.</td></tr>'}</tbody></table></div>`;
  }
  let view = null, histId = null, hooks = {};
  function draw(){
    const box = $("mtView"); if (!box || !view) return;
    const host = box.querySelector("#mtpBox"); if (!host) return;
    host.innerHTML = edit ? editorHtml() : histId ? histHtml(histId) : listHtml(isAdmin);
  }
  async function write(patch){
    if (!db) return false;
    try { await db.collection("settings").doc("minutes").set({ ...patch, updatedAt: new Date().toISOString() }, { merge: true }); return true; }
    catch (e){ console.error(e); UI.toast(e && e.code === "permission-denied" ? "تعديل القوالب لمدير النظام" : "تعذّر الحفظ", "err"); return false; }
  }
  async function saveTpl(id, t){
    const prev = byId(id), hist = ((store.hist || {})[id] || []).slice(0, 14);
    const old = prev ? { ...snap(prev), name: prev.name, types: prev.types || [], source: prev.source || "", builtin: !!prev.builtin, updatedAt: prev.updatedAt || "", updatedBy: prev.updatedBy || "", replacedAt: new Date().toISOString() } : null;
    const now = new Date().toISOString(), me = hooks.me ? hooks.me() : "";
    const next = { name: String(t.name || "").trim() || (prev && prev.name) || id, types: t.types || [], body: t.body || "", css: t.css || "", digits: t.digits === "arab" ? "arab" : "latn", source: String(t.source || "").trim(), version: ((prev && prev.version) || 1) + 1, updatedAt: now, updatedBy: me };
    // types belong to one template each: linking a type here unlinks it from the others
    const tpls = { [id]: next }; Object.values(all()).forEach(x => { if (x.id !== id && (x.types || []).some(ty => next.types.includes(ty))){ const k = x.types.filter(ty => !next.types.includes(ty)); tpls[x.id] = { ...(store.tpls[x.id] || { name: x.name, body: x.body, css: x.css || "", digits: x.digits || "latn", source: x.source || "", version: x.version || 1 }), types: k }; } });
    const defaults = { ...(store.defaults || {}) }; next.types.forEach(ty => { defaults[ty] = id; });
    return write({ tpls, defaults, hist: { [id]: old ? [old, ...hist] : hist } });
  }
  function sample(t){
    // a real meeting of that type when there is one, otherwise example data
    const m = hooks.sampleMeeting ? hooks.sampleMeeting((t.types || [])[0]) : null;
    return hooks.ctxFor ? hooks.ctxFor(m, t) : null;
  }
  function previewTpl(t, title){
    if (!window.NasaqDoc || !hooks.docFor) return;
    NasaqDoc.preview({ title: title || `معاينة القالب: ${t.name}`, name: t.name, build: () => hooks.docFor(t) });
  }
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-tp]"); if (!b || !e.target.closest("#mtpBox")) return;
    const k = b.dataset.tp, id = b.dataset.id;
    if (k === "preview"){ const t = byId(id); if (t) previewTpl(t); return; }
    if (k === "edit"){ const t = byId(id); if (!t) return; edit = { id, draft: JSON.parse(JSON.stringify({ name: t.name, types: t.types || [], body: t.body, css: t.css || "", digits: t.digits || "latn", source: t.source || "" })) }; histId = null; draw(); return; }
    if (k === "hist"){ histId = id; edit = null; draw(); return; }
    if (k === "cancel"){ edit = null; histId = null; draw(); return; }
    if (k === "edpreview" && edit){ previewTpl({ ...byId(edit.id), ...edit.draft, id: edit.id, version: "draft" }, `معاينة التعديل: ${edit.draft.name}`); return; }
    if (k === "builtin" && edit && BUILTIN[edit.id]){ if (!(await UI.confirm("استعادة النموذج الأصلي في المحرر؟ لن يُحفظ حتى تضغط «حفظ كإصدار جديد».", { ok: "استعادة" }))) return; const B = BUILTIN[edit.id]; edit.draft = { name: B.name, types: B.types.slice(), body: B.body, css: B.css || "", digits: B.digits, source: B.source }; draw(); return; }
    if (k === "save" && edit){ if (!edit.draft.body.trim()){ UI.toast("متن القالب فارغ", "err"); return; } if (await saveTpl(edit.id, edit.draft)){ UI.toast("حُفظ القالب كإصدار جديد"); edit = null; draw(); } return; }
    if (k === "hprev"){ const v = ((store.hist || {})[histId] || [])[+b.dataset.i]; if (v) previewTpl({ ...v, id: histId, version: "h" + b.dataset.i }, `معاينة إصدار سابق`); return; }
    if (k === "hrestore"){ const v = ((store.hist || {})[histId] || [])[+b.dataset.i]; if (!v || !(await UI.confirm("استعادة هذا الإصدار؟ يُحفظ كإصدار جديد ويبقى الحالي في الإصدارات.", { ok: "استعادة" }))) return;
      const cur = byId(histId); if (await saveTpl(histId, { ...v, types: cur ? cur.types : v.types })){ UI.toast("استُعيد الإصدار"); histId = null; draw(); } return; }
  });
  document.addEventListener("click", e => { const b = e.target.closest("[data-ins]"); if (!b || !edit || !e.target.closest("#mtpBox")) return; const ta = document.querySelector('#mtpBox [data-te="body"]'); if (!ta) return; const s = ta.selectionStart ?? ta.value.length; ta.setRangeText(b.dataset.ins, s, ta.selectionEnd ?? s, "end"); edit.draft.body = ta.value; ta.focus(); });
  document.addEventListener("input", e => { if (!edit || !e.target.closest("#mtpBox")) return; const k = e.target.dataset.te; if (k) edit.draft[k] = e.target.value; });
  document.addEventListener("change", async e => {
    if (!e.target.closest("#mtpBox")) return;
    if (edit && e.target.dataset.tt){ const ty = e.target.dataset.tt; edit.draft.types = e.target.checked ? [...new Set([...(edit.draft.types || []), ty])] : (edit.draft.types || []).filter(x => x !== ty); return; }
    if (e.target.classList.contains("mtp-def")){ const ty = e.target.closest("tr").dataset.type; if (await write({ defaults: { ...(store.defaults || {}), [ty]: e.target.value } })) UI.toast("رُبط القالب بنوع الاجتماع"); }
  });

  function connect(d){
    if (unsub) unsub(); unsub = null; db = d && d.db; store = { tpls: {}, defaults: {}, hist: {} };
    if (!db) return;
    const me = ((d.user && d.user.email) || "").toLowerCase();
    db.collection("allowed").doc(me).get().then(s => { isAdmin = !!(s.exists && s.data().role === "admin"); draw(); }).catch(() => {});
    unsub = db.collection("settings").doc("minutes").onSnapshot(s => { const v = s.exists ? s.data() : {}; store = { tpls: v.tpls || {}, defaults: v.defaults || {}, hist: v.hist || {} }; draw(); window.dispatchEvent(new CustomEvent("app:minutes-tpl")); }, () => {});
  }
  window.addEventListener("app:db", e => connect(e.detail));

  window.MinutesTpl = {
    TYPES, FIELDS, all, byId, forType, forMeeting, snap, render, ensureCss, cls,
    // the «قوالب المحاضر» tab inside الاجتماعات والقرارات
    tab(){ view = true; return `<div id="mtpBox">${edit ? editorHtml() : histId ? histHtml(histId) : listHtml(isAdmin)}</div>`; },
    hide(){ view = null; },
    hook(h){ hooks = { ...hooks, ...h }; },
    admin: () => isAdmin,
  };
})();
