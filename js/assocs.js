/* إدارة الجمعيات: a directory of associations (data, not accounts). Firestore "associations" — the same records the
   policy library, the letters and the initiatives tool already read, so every page that picks an association finds them.
   Only the name is required; everything else is optional. The library keeps its own fields on the same record
   (letterhead chunks, page settings, approvals) and this page never touches them.
   Other pages: window.Assocs.list() / .byName(name) / .byId(id), and the "app:assocs" event with the list. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LOGO_MAX = 220 * 1024;

  /* ---------- the form: groups of fields ---------- */
  const GROUPS = [
    { key: "basic", title: "البيانات الأساسية", fields: [
      { k: "name", label: "اسم الجمعية", req: true, wide: true, ph: "الاسم الرسمي كما في الترخيص" },
      { k: "shortName", label: "الاسم المختصر", ph: "مثال: مسارات" },
      { k: "license", label: "رقم الترخيص", dir: "ltr" },
      { k: "founded", label: "تاريخ التأسيس", type: "date" },
      { k: "unifiedNo", label: "الرقم الموحد (700)", dir: "ltr" },
      { k: "supervisor", label: "جهة الإشراف الفني", ph: "مثال: وزارة الموارد البشرية" },
      { k: "field", label: "مجال العمل", ph: "مثال: تنمية الشباب" },
      { k: "category", label: "التصنيف", type: "select", options: ["جمعية أهلية", "مؤسسة أهلية", "جمعية تعاونية", "صندوق عائلي", "لجنة", "أخرى"] },
      { k: "region", label: "المنطقة", type: "select", options: ["الرياض", "مكة المكرمة", "المدينة المنورة", "القصيم", "المنطقة الشرقية", "عسير", "تبوك", "حائل", "الحدود الشمالية", "جازان", "نجران", "الباحة", "الجوف"] },
      { k: "city", label: "المدينة" },
      { k: "address", label: "العنوان الوطني", wide: true },
    ] },
    { key: "contact", title: "التواصل", fields: [
      { k: "phone", label: "الهاتف", dir: "ltr" }, { k: "mobile", label: "الجوال", dir: "ltr" },
      { k: "email", label: "البريد الإلكتروني", dir: "ltr", type: "email" }, { k: "website", label: "الموقع الإلكتروني", dir: "ltr", ph: "https://" },
      { k: "x", label: "حساب X", dir: "ltr", ph: "@" }, { k: "instagram", label: "حساب إنستقرام", dir: "ltr", ph: "@" },
      { k: "mapUrl", label: "رابط الموقع على الخريطة", dir: "ltr", wide: true, ph: "https://maps.google.com/…" },
    ] },
    { key: "strategy", title: "الهوية الاستراتيجية", fields: [
      { k: "about", label: "نبذة عن الجمعية", type: "area", wide: true, ph: "تظهر في الخطابات التعريفية وخطابات تسهيل المهمة" },
      { k: "vision", label: "الرؤية", type: "area", wide: true }, { k: "mission", label: "الرسالة", type: "area", wide: true },
      { k: "values", label: "القيم", type: "area", wide: true, ph: "قيمة في كل سطر" },
      { k: "goals", label: "الأهداف الاستراتيجية", type: "area", wide: true, rows: 4, ph: "هدف في كل سطر" },
    ], table: { k: "awards", title: "إنجازات الجمعية وجوائزها", add: "+ إضافة إنجاز", reorder: true, preview: "ach", cols: [{ k: "rank", label: "المركز المحقق", w: 1.3, bold: true, ph: "مثال: المركز الأول" }, { k: "name", label: "اسم الجائزة", w: 2.2, ph: "مثال: جائزة التنمية الشبابية" }, { k: "scope", label: "نطاق الجائزة", w: 1.5, ph: "مثال: على مستوى المملكة" }, { k: "year", label: "السنة (اختياري)", w: .8, dir: "ltr" }] } },
    { key: "governance", title: "الحوكمة والقيادة", fields: [
      { k: "chairman", label: "رئيس مجلس الإدارة" }, { k: "viceChairman", label: "نائب الرئيس" },
      { k: "ceo", label: "المدير التنفيذي" }, { k: "treasurer", label: "المدير المالي" },
      { k: "boardStart", label: "بداية دورة المجلس", type: "date" }, { k: "boardEnd", label: "نهاية دورة المجلس", type: "date" },
      { k: "generalAssembly", label: "عدد أعضاء الجمعية العمومية", dir: "ltr" },
    ], table: { k: "board", title: "أعضاء مجلس الإدارة", cols: [{ k: "name", label: "الاسم", w: 2 }, { k: "role", label: "المنصب", w: 1.4 }, { k: "mobile", label: "الجوال", dir: "ltr" }, { k: "email", label: "البريد", dir: "ltr", w: 1.4 }] } },
    { key: "quorum", title: "قواعد النصاب", table: { k: "quorumRules", title: "قواعد نصاب الاجتماعات كما في اللائحة الأساسية (تُستخدم في محاضر الاجتماعات، ولا يُحكم بالنصاب دونها)", add: "+ إضافة قاعدة", cols: [
      { k: "type", label: "نوع الاجتماع", type: "select", options: ["اجتماع مجلس الإدارة", "جمعية عمومية عادية", "جمعية عمومية غير عادية", "اجتماع لجنة", "اجتماع إداري", "اجتماع آخر"], w: 1.4 },
      { k: "rule", label: "الحد الأدنى للحضور", ph: "مثال: 50%+ أو 2/3 أو 5", w: 1.2 }, { k: "ref", label: "المرجع في اللائحة", ph: "مثال: المادة (23)", w: 1.2 }] } },
    { key: "finance", title: "البيانات المالية", fields: [
      { k: "iban", label: "رقم الآيبان (IBAN)", type: "iban", dir: "ltr", ph: "SA00 0000 0000 0000 0000 0000" }, { k: "bank", label: "البنك أو المصرف", type: "bank" },
      { k: "vatNo", label: "الرقم الضريبي", dir: "ltr" }, { k: "fiscalYear", label: "بداية السنة المالية", ph: "مثال: 1 يناير" },
    ] },
    { key: "files", title: "الشعار والكليشة والمرفقات" },
    { key: "notes", title: "ملاحظات", fields: [{ k: "notes", label: "ملاحظات", type: "area", wide: true, rows: 4 }] },
  ];
  const FIELD_KEYS = GROUPS.flatMap(g => (g.fields || []).map(f => f.k));

  let db = null, me = "", canWrite = false, admin = false, items = [], loaded = false, unsub = null;
  let cur = null, curId = null, dirty = false, showArch = false;
  // an archived association stays in the database (its letters, minutes and documents still find its name) but leaves
  // every list and picker; it comes back from «المؤرشفة», and only the admin removes it for good
  const live = () => items.filter(a => !a.archived), pool = () => showArch ? items.filter(a => a.archived) : live();
  const byId = id => items.find(a => a.id === id) || null;
  const byName = n => { const t = String(n || "").trim(), m = a => (a.name || "").trim() === t || (a.shortName || "").trim() === t; return t ? live().find(m) || items.find(m) || null : null; };
  window.Assocs = { list: () => live(), byId, byName, edit: id => open(id), editing: () => !!cur, refresh: () => renderList() };
  const profileOpen = () => !!(window.Orgs && Orgs.profileId() && byId(Orgs.profileId()));

  /* ---------- the list ---------- */
  /* (the list is drawn by the views below) */

  /* ---------- the editor ---------- */
  const input = (f, v, path) => {
    const ph = f.ph ? ` placeholder="${esc(f.ph)}"` : "", dir = f.dir ? ` dir="${f.dir}"` : "";
    if (f.type === "iban") return `<span class="as-ib"><input class="input as-ib-in" type="text" data-p="iban" value="${esc(window.SaBanks ? SaBanks.group(v) : v)}" dir="ltr" inputmode="text" autocomplete="off" spellcheck="false" maxlength="34"${ph}><i class="as-ib-ok" aria-hidden="true" hidden><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4.5 4.5L19 7"/></svg></i></span><small class="as-ib-st" id="asIbSt" aria-live="polite"></small>`;
    if (f.type === "bank") return `<input class="input as-bank" type="text" data-p="bank" value="${esc(v)}" readonly placeholder="يتم تحديد البنك تلقائياً" tabindex="-1"><select class="select as-bank-pick" id="asBankPick" hidden aria-label="اختيار البنك يدوياً"><option value="">اختر البنك يدوياً…</option>${(window.SaBanks ? SaBanks.list() : []).filter(b => b.status === "active").map(b => `<option value="${esc(b.ar)}">${esc(b.ar)}</option>`).join("")}</select><small class="as-bank-st" id="asBankSt"></small>`;
    if (f.type === "area") return `<textarea class="input" rows="${f.rows || 2}" data-p="${path}"${ph}>${esc(v)}</textarea>`;
    if (f.type === "select") return `<select class="select" data-p="${path}"><option value=""></option>${f.options.map(o => `<option${o === v ? " selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
    return `<input class="input${f.bold ? " as-bold" : ""}" type="${f.type === "date" ? "date" : f.type === "email" ? "email" : "text"}" data-p="${path}" value="${esc(v)}"${ph}${dir}${f.req ? " required" : ""}>`;
  };
  const X = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
  // which letterhead of الخطابات (الكليشات) the association's official documents use
  function headPickHtml(){
    const hs = window.HRLetters && HRLetters.heads ? HRLetters.heads() : [];
    return `<label class="ig-f as-headpick"><span>الكليشة الرسمية للمحاضر والمستندات</span><select class="select" data-p="headId"><option value="">تلقائياً (كليشة باسم الجمعية إن وُجدت)</option>${hs.map(h => `<option value="${esc(h.id)}"${h.id === cur.headId ? " selected" : ""}>${esc(h.name)}</option>`).join("")}</select>
      <small class="muted-text">${hs.length ? "من كليشات الخطابات الرسمية، بإعداداتها وهوامشها." : "لا توجد كليشات بعد. تُنشأ من الخطابات › الكليشات."}</small></label>`;
  }
  function filesHtml(){
    const lg = cur.logo, lh = cur.letterheadFile, cloud = window.Cloud && Cloud.ready();
    return `<div class="as-files">
      <div class="as-up"><span class="as-ul">شعار الجمعية</span><div class="as-logo big">${lg && lg.url ? `<img src="${esc(lg.url)}" alt="">` : "<small>بدون شعار</small>"}</div>
        <div class="as-ub"><label class="btn small">رفع شعار<input type="file" id="asLogoFile" accept="image/*" hidden></label>${lg && lg.url ? `<button type="button" class="linkbtn danger-text" data-clear="logo">إزالة</button>` : ""}</div></div>
      <div class="as-up"><span class="as-ul">كليشة الجمعية</span>
        ${lh && lh.url ? `<a class="as-file" href="${esc(lh.url)}" target="_blank" rel="noopener">📄 ${esc(lh.name || "الكليشة")}</a>` : cur.lhChunks ? `<p class="muted-text">محفوظة في مكتبة اللوائح (${esc(cur.lhName || "كليشة.docx")}).</p>` : "<p class=\"muted-text\">لا توجد كليشة مرفقة.</p>"}
        <div class="as-ub"><label class="btn small">${lh && lh.url ? "استبدال" : "إرفاق كليشة"}<input type="file" id="asLhFile" accept=".docx,.dotx,.pdf,image/*" hidden></label>${lh && lh.url ? `<button type="button" class="linkbtn danger-text" data-clear="letterheadFile">إزالة</button>` : ""}</div>
        ${cloud ? "" : '<p class="muted-text">إرفاق الكليشة والمرفقات يحتاج ربط Cloudinary (التمكين التقني › الربط).</p>'}</div>
    </div>
    ${headPickHtml()}
    <div class="as-att"><span class="as-ul">مرفقات أخرى <small class="muted-text">(الترخيص، شهادة التسجيل، اللائحة الأساسية…)</small></span>
      <ul>${(cur.files || []).map((f, i) => `<li><a href="${esc(f.url)}" target="_blank" rel="noopener">📎 ${esc(f.name)}</a><button type="button" class="as-rm" data-rmfile="${i}" aria-label="إزالة">${X}</button></li>`).join("")}</ul>
      <label class="btn small">إرفاق ملف<input type="file" id="asAttFile" multiple hidden></label></div>`;
  }
  function tableHtml(t){
    const rows = cur[t.k] || [], cols = t.cols.map(c => (c.w || 1) + "fr").join(" ") + (t.reorder ? " 56px" : "") + " 32px";
    return `<div class="as-tbl"><span class="as-ul">${esc(t.title)}</span><div class="as-tr as-th" style="--cols:${cols}">${t.cols.map(c => `<span>${esc(c.label)}</span>`).join("")}${t.reorder ? "<span></span>" : ""}<span></span></div>
      ${rows.map((r, i) => `<div class="as-tr" style="--cols:${cols}">${t.cols.map(c => `<label><span class="as-cl">${esc(c.label)}</span>${input(c, (r || {})[c.k] ?? "", `${t.k}.${i}.${c.k}`)}</label>`).join("")}${t.reorder ? `<span class="as-mv"><button type="button" data-mvrow="${t.k}.${i}.-1" aria-label="تحريك للأعلى"${i ? "" : " disabled"}>↑</button><button type="button" data-mvrow="${t.k}.${i}.1" aria-label="تحريك للأسفل"${i < rows.length - 1 ? "" : " disabled"}>↓</button></span>` : ""}<button type="button" class="as-rm" data-rmrow="${t.k}.${i}" aria-label="حذف">${X}</button></div>`).join("")}
      <button type="button" class="ini-add" data-addrow="${t.k}">${esc(t.add || "+ إضافة عضو")}</button>${t.preview === "ach" ? achPreviewHtml() : ""}</div>`;
  }
  /* «معاينة الإنجازات في الخطابات»: the achievements as letters will show them (js/achievements.js), updated live */
  let achPv = { year: false, kashida: true, degree: 2 }, achPvOpen = false;
  try { achPv = { ...achPv, ...JSON.parse(localStorage.getItem("as-ach-pv") || "{}") }; } catch {}
  function achPreviewHtml(){
    return `<details class="as-achpv" id="asAchPvBox"${achPvOpen ? " open" : ""}><summary>معاينة الإنجازات في الخطابات</summary>
      <div class="as-achpv-o"><label class="s-check"><input type="checkbox" data-achpv="year"${achPv.year ? " checked" : ""}> إظهار السنة</label><label class="s-check"><input type="checkbox" data-achpv="kashida"${achPv.kashida ? " checked" : ""}> تمديد الحروف (الكشيدة)</label>
        <label class="as-achpv-d">درجة التمديد <select class="select" data-achpv="degree"${achPv.kashida ? "" : " disabled"}><option value="1"${achPv.degree == 1 ? " selected" : ""}>خفيف</option><option value="2"${achPv.degree == 2 ? " selected" : ""}>متوازن</option><option value="3"${achPv.degree == 3 ? " selected" : ""}>واسع</option></select></label></div>
      <div class="as-achpv-b lt-achbox" id="asAchPv"></div><p class="muted-text">هكذا تظهر في الخطاب. التمديد والتنسيق للعرض فقط، والبيانات المحفوظة تبقى كما كُتبت.</p></details>`;
  }
  function achPreview(){
    const box = document.getElementById("asAchPv"); if (!box || !window.Achievements) return;
    const h = Achievements.html(cur.awards || [], achPv);
    box.innerHTML = h || '<span class="muted-text">لا توجد إنجازات مكتملة بعد (المركز المحقق أو اسم الجائزة)</span>';
  }
  let openG = new Set(["basic"]);
  function renderForm(){
    const ro = !canWrite;
    $("asForm").innerHTML = GROUPS.map(g => `<details class="ig-acc as-g" data-g="${g.key}"${openG.has(g.key) ? " open" : ""}><summary>${esc(g.title)}</summary><fieldset class="ig-acc-b" ${ro ? "disabled" : ""}>
      ${g.fields ? `<div class="as-grid">${g.fields.map(f => `<label class="ig-f${f.wide ? " as-wide" : ""}"><span>${esc(f.label)}${f.req ? ' <b class="req">*</b>' : ""}</span>${input(f, cur[f.k] ?? "", f.k)}</label>`).join("")}</div>` : ""}
      ${g.table ? tableHtml(g.table) : ""}${g.key === "files" ? filesHtml() : ""}</fieldset></details>`).join("");
    $("asForm").querySelectorAll("details").forEach(d => d.addEventListener("toggle", () => { d.open ? openG.add(d.dataset.g) : openG.delete(d.dataset.g); }));
    $("asTitle").textContent = (cur.name || "").trim() || "جمعية جديدة";
    $("asMoreWrap").hidden = !curId || !canWrite; bar.setVisible(canWrite);
    $("asRO").hidden = canWrite;
    ibanUI(false);
    achPreview();
    const pvBox = document.getElementById("asAchPvBox"); if (pvBox) pvBox.addEventListener("toggle", () => { achPvOpen = pvBox.open; });
  }
  function setPath(p, v){ const ks = p.split("."); if (ks.length === 1){ cur[p] = v; return; } const arr = cur[ks[0]] || (cur[ks[0]] = []); (arr[+ks[1]] ||= {})[ks[2]] = v; }
  /* البيانات المالية: the IBAN is checked and its bank found in the browser (js/sa-banks.js; nothing is sent anywhere)
     and kept without spaces. A known bank code fills «البنك أو المصرف» and locks it; an unknown code (or a bank typed
     before this check existed) lets the person pick from the approved list, marked as chosen by hand. A wrong IBAN can't
     be saved, and the database rules refuse one that isn't SA + 22 characters. */
  const IB_MSG = { "bad-prefix": "الآيبان السعودي يبدأ بالحرفين SA", "bad-chars": "يحتوي على رموز غير مسموحة: بعد SA أرقام فقط في الخانات الأربع الأولى", "too-long": "عدد الخانات أكثر من 24 خانة", "bad-checksum": "رقم الآيبان غير صحيح: لم يجتز التحقق الحسابي (MOD-97). راجع الأرقام" };
  const bankLabel = b => (window.I18n && I18n.lang === "en" ? b.en : b.ar);
  function ibanUI(fromTyping){
    const box = $("asForm").querySelector('[data-p="iban"]'), bank = $("asForm").querySelector('[data-p="bank"]'), pick = $("asBankPick"), st = $("asIbSt"), bst = $("asBankSt");
    if (!box || !bank || !window.SaBanks) return;
    const r = SaBanks.check(box.value), ok = box.closest(".as-ib").querySelector(".as-ib-ok");
    cur.iban = r.iban;
    // the status line under the IBAN
    st.className = "as-ib-st"; ok.hidden = r.state !== "ok"; box.classList.toggle("bad", !!IB_MSG[r.state]); box.classList.toggle("good", r.state === "ok");
    if (r.state === "ok"){ st.textContent = "صيغة الآيبان صحيحة"; st.classList.add("good"); st.title = "صحة الصيغة لا تعني وجود الحساب أو التحقق من ملكيته"; }
    else if (IB_MSG[r.state]){ st.textContent = IB_MSG[r.state]; st.classList.add("bad"); st.title = ""; }
    else if (r.state === "partial"){ st.textContent = `${r.iban.length} من 24 خانة`; st.title = ""; }
    else { st.textContent = "24 خانة تبدأ بـ SA، ويمكن لصقه كاملاً"; st.title = ""; }
    // the bank
    const typedBefore = !fromTyping && cur.bank && cur.bankSource !== "auto";
    if (r.bank){ cur.bank = r.bank.ar; cur.bankCode = r.code; cur.bankSource = "auto"; bank.value = bankLabel(r.bank); bank.hidden = false; pick.hidden = true;
      bst.textContent = r.bank.status === "merged" ? "رمز قديم لبنك مندمج" : r.bank.status === "central" ? "البنك المركزي" : "حُدد تلقائياً من رمز البنك"; bst.className = "as-bank-st auto"; }
    else if (r.code && r.state !== "bad-chars" && r.state !== "bad-prefix"){
      // a code that isn't on the list: pick by hand (a bank saved earlier for this IBAN stays as it was)
      if (cur.bankSource === "auto" || (fromTyping && cur.bankSource !== "manual")){ cur.bank = ""; cur.bankSource = ""; }
      cur.bankCode = r.code; bank.hidden = true; pick.hidden = false; pick.value = [...pick.options].some(o => o.value === cur.bank) ? cur.bank : "";
      bst.textContent = cur.bank && cur.bankSource === "manual" ? "تعذر التعرف على البنك · اختيار يدوي" : cur.bank && typedBefore ? `تعذر التعرف على البنك · المحفوظ: ${cur.bank}` : "تعذر التعرف على البنك. اختره يدوياً من القائمة"; bst.className = "as-bank-st warn";
    } else {
      // no IBAN (or not one yet): nothing is guessed; an IBAN removed clears the bank
      if (fromTyping || !r.iban){ if (!r.iban && (fromTyping || cur.bankSource === "auto")){ cur.bank = ""; cur.bankSource = ""; cur.bankCode = ""; } }
      bank.value = cur.bank && !fromTyping ? cur.bank : (r.iban ? "" : (fromTyping ? "" : cur.bank || "")); bank.hidden = false; pick.hidden = true;
      bst.textContent = ""; bst.className = "as-bank-st";
    }
  }
  // typing or pasting: Arabic digits, spaces and lower case are fixed, and the number shows in groups of four
  function onIban(inp){
    const atEnd = inp.selectionStart === inp.value.length, n = window.SaBanks ? SaBanks.normalize(inp.value) : inp.value;
    if (atEnd){ inp.value = window.SaBanks ? SaBanks.group(n) : n; }
    ibanUI(true);
  }
  $("asForm").addEventListener("input", e => { const p = e.target.dataset.p; if (!p) return; if (p === "iban"){ onIban(e.target); mark(); return; } setPath(p, e.target.value); if (p.startsWith("awards.")) achPreview(); if (p === "name") $("asTitle").textContent = e.target.value.trim() || "جمعية جديدة"; mark(); });
  $("asForm").addEventListener("change", e => {
    if (e.target.tagName === "SELECT" && e.target.dataset.p){ setPath(e.target.dataset.p, e.target.value); mark(); }
    if (e.target.dataset && e.target.dataset.achpv){ const k = e.target.dataset.achpv; achPv = { ...achPv, [k]: k === "degree" ? +e.target.value : e.target.checked }; try { localStorage.setItem("as-ach-pv", JSON.stringify(achPv)); } catch {} const d = $("asForm").querySelector('[data-achpv="degree"]'); if (d) d.disabled = !achPv.kashida; achPreview(); return; }
    if (e.target.id === "asBankPick"){ cur.bank = e.target.value; cur.bankSource = e.target.value ? "manual" : ""; ibanUI(false); mark(); }
    if (e.target.id === "asLogoFile") pickLogo(e.target.files[0]);
    if (e.target.id === "asLhFile") pickLetterhead(e.target.files[0]);
    if (e.target.id === "asAttFile") pickFiles([...e.target.files]);
  });
  $("asForm").addEventListener("click", e => {
    const add = e.target.closest("[data-addrow]"), rm = e.target.closest("[data-rmrow]"), rf = e.target.closest("[data-rmfile]"), cl = e.target.closest("[data-clear]");
    if (add){ (cur[add.dataset.addrow] ||= []).push({}); renderForm(); mark(); }
    if (rm){ const [k, i] = rm.dataset.rmrow.split("."); cur[k].splice(+i, 1); renderForm(); mark(); }
    const mv = e.target.closest("[data-mvrow]");
    if (mv){ const [k, i, d] = mv.dataset.mvrow.split("."), a = +i, b = a + +d, list = cur[k] || []; if (b >= 0 && b < list.length){ [list[a], list[b]] = [list[b], list[a]]; renderForm(); mark(); const again = $("asForm").querySelector(`[data-mvrow="${k}.${b}.${d}"]`); if (again && !again.disabled) again.focus(); } }
    if (rf){ cur.files.splice(+rf.dataset.rmfile, 1); renderForm(); mark(); }
    if (cl){ cur[cl.dataset.clear] = null; renderForm(); mark(); }
  });
  $("asForm").addEventListener("focusout", e => { if (e.target.dataset && e.target.dataset.p === "iban" && window.SaBanks) e.target.value = SaBanks.group(e.target.value); });
  function mark(){ dirty = true; bar.dirty(); }

  /* ---------- logo, letterhead and files ---------- */
  const busyNote = t => { $("asState").textContent = t; };
  async function pickLogo(f){
    if (!f) return;
    try {
      if (window.Cloud && Cloud.ready()){ busyNote("جارٍ رفع الشعار…"); const up = await Cloud.upload(f, { folder: "associations" }); cur.logo = { url: up.url, name: f.name }; }
      else cur.logo = { url: await shrink(f), name: f.name };
      renderForm(); mark();
    } catch (e){ console.error(e); UI.alert(e.message === "too_big" ? "الشعار كبير، استخدم صورة أصغر." : window.Cloud ? Cloud.errText(e) : "تعذّر رفع الشعار"); busyNote(""); }
  }
  // without Cloudinary the logo is kept inside the record, scaled down
  function shrink(f){
    return new Promise((res, rej) => {
      const r = new FileReader(); r.onerror = rej;
      r.onload = () => { if (f.type === "image/svg+xml"){ return String(r.result).length <= LOGO_MAX ? res(String(r.result)) : rej(new Error("too_big")); }
        const img = new Image(); img.onerror = rej; img.onload = () => { const k = Math.min(1, 400 / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); const u = c.toDataURL("image/png"); u.length <= LOGO_MAX ? res(u) : rej(new Error("too_big")); }; img.src = r.result; };
      r.readAsDataURL(f);
    });
  }
  async function pickLetterhead(f){
    if (!f) return;
    if (!(window.Cloud && Cloud.ready())){ UI.alert("إرفاق الكليشة يحتاج ربط Cloudinary من التمكين التقني › الربط."); return; }
    try { busyNote("جارٍ رفع الكليشة…"); const up = await Cloud.upload(f, { folder: "associations" }); cur.letterheadFile = { url: up.url, name: f.name }; renderForm(); mark(); }
    catch (e){ console.error(e); UI.alert(Cloud.errText(e)); busyNote(""); }
  }
  async function pickFiles(fs){
    if (!fs.length) return;
    if (!(window.Cloud && Cloud.ready())){ UI.alert("إرفاق الملفات يحتاج ربط Cloudinary من التمكين التقني › الربط."); return; }
    for (const f of fs){
      try { busyNote(`جارٍ رفع «${f.name}»…`); const up = await Cloud.upload(f, { folder: "associations" }); (cur.files ||= []).push({ name: f.name.slice(0, 200), url: up.url, size: up.size }); }
      catch (e){ console.error(e); UI.alert(Cloud.errText(e)); }
    }
    renderForm(); mark();
  }

  /* ---------- open, save, delete ---------- */
  const FIN = ["iban", "bank", "bankCode", "bankSource", "vatNo", "fiscalYear"];
  let curFin = {};
  const FV = () => firebase.firestore.FieldValue;
  const dropFin = () => Object.fromEntries(FIN.map(k => [k, FV().delete()]));
  const finRef = id => db.collection("associations").doc(id).collection("private").doc("finance");
  async function open(id){
    const a = id ? byId(id) : null; if (id && !a) return;
    if (cur && !(await bar.guard())) return;
    cur = a ? JSON.parse(JSON.stringify(a)) : { name: "", board: [], files: [] }; curId = a ? a.id : null; dirty = false; curFin = {};
    // the financial fields live in their private record; an association whose values were never moved keeps showing its old ones
    if (a && db){ try { const f = await finRef(a.id).get(); if (f.exists){ const d = f.data(); FIN.forEach(k => { if (d[k] !== undefined) curFin[k] = d[k]; }); } } catch (e){ console.error("finance read", e && e.code); } }
    FIN.forEach(k => { if (curFin[k] !== undefined) cur[k] = curFin[k]; else if (cur[k] !== undefined) curFin[k] = cur[k]; });
    openG = new Set(["basic"]); $("asState").textContent = ""; bar.clean(a && a.updatedAt);
    renderList(); renderForm(); window.scrollTo(0, 0);
    if (!a) setTimeout(() => { const n = $("asForm").querySelector('[data-p="name"]'); if (n) n.focus(); }, 50);
  }
  async function close(){
    if (canWrite && !(await bar.guard())) return;
    cur = null; curId = null; dirty = false; renderList();
  }
  const clean = s => typeof s === "string" ? s.trim() : s;
  async function save(){
    if (!db || !canWrite || !cur) return false;
    const name = (cur.name || "").trim();
    if (!name){ UI.toast("اسم الجمعية مطلوب", "err"); openG.add("basic"); renderForm(); $("asForm").querySelector('[data-p="name"]').focus(); return false; }
    if (items.some(a => a.id !== curId && (a.name || "").trim() === name)){ UI.alert(`توجد جمعية مسجّلة باسم «${name}».`); return false; }
    if (window.SaBanks){
      const r = SaBanks.check(cur.iban || "");
      if (r.state !== "empty" && r.state !== "ok"){ UI.toast(r.state === "partial" ? "رقم الآيبان ناقص: 24 خانة تبدأ بـ SA" : IB_MSG[r.state] || "رقم الآيبان غير صحيح", "err"); openG.add("finance"); renderForm(); const ib = $("asForm").querySelector('[data-p="iban"]'); if (ib) ib.focus(); return false; }
      cur.iban = r.iban; if (r.bank){ cur.bank = r.bank.ar; cur.bankCode = r.code; cur.bankSource = "auto"; } else if (!r.iban && cur.bankSource === "auto"){ cur.bank = ""; cur.bankCode = ""; cur.bankSource = ""; }
    }
    const data = { updatedAt: new Date().toISOString(), updatedBy: me };
    FIELD_KEYS.filter(k => !FIN.includes(k)).forEach(k => { data[k] = clean(cur[k] ?? ""); });
    // every table of the form (board members, achievements): trimmed rows, empty ones dropped
    GROUPS.filter(g => g.table).forEach(g => { data[g.table.k] = (cur[g.table.k] || []).map(r => Object.fromEntries(Object.entries(r || {}).map(([k, v]) => [k, clean(v)]))).filter(r => Object.entries(r).some(([k, v]) => k !== "id" && v)); });
    // board members keep a lasting id (meeting attendance links to it); when a new term starts, the outgoing board is kept with its dates
    data.board = (data.board || []).map(r => r.id ? r : { ...r, id: "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7) });
    // the leadership posts point to the board member they are (same name, spelling and spaces aside)
    if (window.MeetAtt && MeetAtt.sameName){ const L = {}; ["chairman", "viceChairman", "treasurer"].forEach(k => { const r = data[k] && data.board.find(b => MeetAtt.sameName(b.name, data[k])); if (r) L[k] = r.id; }); data.leaders = L; }
    const prevA = curId && byId(curId);
    if (prevA && prevA.boardStart && data.boardStart && data.boardStart !== prevA.boardStart && data.boardStart >= (prevA.boardEnd || prevA.boardStart) && (prevA.board || []).length)
      data.boardHistory = [{ start: prevA.boardStart, end: prevA.boardEnd || "", board: prevA.board, archivedAt: data.updatedAt }, ...(prevA.boardHistory || [])].slice(0, 20);
    data.files = cur.files || []; data.logo = cur.logo || null; data.letterheadFile = cur.letterheadFile || null; data.headId = cur.headId || "";
    // which financial fields are filled (no values): what the completion bar needs once the values leave the main record
    const fin = Object.fromEntries(FIN.map(k => [k, clean(cur[k] ?? "")]));
    data.fin = { iban: !!fin.iban, bank: !!fin.bank, vatNo: !!fin.vatNo, fiscalYear: !!fin.fiscalYear }; data.finMoved = true;
    try {
      if (curId){ await finRef(curId).set({ ...fin, updatedAt: data.updatedAt, updatedBy: me }); await db.collection("associations").doc(curId).set({ ...data, ...dropFin() }, { merge: true }); }
      else { data.createdAt = data.updatedAt; data.createdBy = me; const id = "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); await db.collection("associations").doc(id).set(data); curId = id; await finRef(curId).set({ ...fin, updatedAt: data.updatedAt, updatedBy: me }); }
      curFin = { ...fin }; cur = { ...cur, ...data, ...fin }; dirty = false; renderForm(); UI.toast("حُفظت بيانات الجمعية");
      return true;
    } catch (e){ console.error("association save failed", e && e.code); UI.toast("تعذّر الحفظ. بياناتك باقية في النموذج", "err"); return false; }
  }
  /* removing an association for good: the admin only, for an archived association, after its name is typed (the letters
     and documents issued before stay). Everyone else archives it (archiveAssoc below). */
  function confirmDelete(a){
    return new Promise(res => {
      const back = document.createElement("div"); back.className = "ui-scrim";
      const box = document.createElement("div"); box.className = "ui-dialog as-delask"; box.setAttribute("role", "alertdialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "asDelT");
      box.innerHTML = `<h2 id="asDelT">حذف الجمعية نهائياً</h2>
        <p>ستُحذف «<b data-i18n-skip></b>» من قاعدة الجمعيات مع بياناتها (الأساسية، والتواصل، والحوكمة، والبيانات المالية، والإنجازات) وكليشتها المحفوظة في مكتبة اللوائح. لا يمكن التراجع عن الحذف.</p>
        <p class="muted-text">الخطابات والوثائق الصادرة سابقاً لا تتأثر، لكنها لن تجد بيانات الجمعية عند إنشاء خطابات جديدة لها.</p>
        <label class="as-delask-l">للتأكيد اكتب اسم الجمعية كما هو<input class="input" type="text" autocomplete="off" spellcheck="false"></label>
        <div class="ui-actions"><button type="button" class="btn danger" data-r="ok" disabled>حذف نهائياً</button><button type="button" class="btn ghost" data-r="no">إلغاء</button></div>`;
      box.querySelector("b").textContent = a.name;
      const inp = box.querySelector("input"), ok = box.querySelector('[data-r="ok"]');
      inp.addEventListener("input", () => { ok.disabled = inp.value.trim() !== String(a.name || "").trim(); });
      const done = v => { document.removeEventListener("keydown", key, true); back.remove(); box.remove(); res(v); };
      const key = e => { if (e.key === "Escape"){ e.stopPropagation(); done(false); } if (e.key === "Enter" && !ok.disabled && document.activeElement === inp) done(true); };
      document.addEventListener("keydown", key, true);
      back.addEventListener("click", () => done(false));
      box.addEventListener("click", e => { const b = e.target.closest("[data-r]"); if (b && !b.disabled) done(b.dataset.r === "ok"); });
      document.body.append(back, box); inp.focus();
    });
  }
  async function remove(){ const a = byId(curId); if (a) return archiveAssoc(a, true); }
  async function archiveAssoc(a, on){
    if (!a || !canWrite) return;
    if (on && !(await UI.confirm(`أرشفة «${a.name}»؟ تختفي من القوائم واختيار الجمعيات، وتبقى بياناتها ووثائقها ومحاضرها محفوظة، ويمكن استعادتها من «المؤرشفة».`, { ok: "أرشفة" }))) return;
    try {
      const FV = firebase.firestore.FieldValue;
      await db.collection("associations").doc(a.id).set(on ? { archived: true, archivedAt: new Date().toISOString(), archivedBy: me } : { archived: false, archivedAt: FV.delete(), archivedBy: FV.delete() }, { merge: true });
      window.Audit && Audit.log(on ? "assoc.archive" : "assoc.restore", "associations", a.id, a.name || "");
      if (on && curId === a.id){ cur = null; curId = null; dirty = false; bar.clean(); if (window.Orgs && Orgs.profileId() === a.id && Orgs.closeProfile) Orgs.closeProfile(); }
      renderList(); UI.toast(on ? "أُرشفت الجمعية" : "استُعيدت الجمعية");
    } catch (e){ console.error("association archive failed", e && e.code); UI.toast(on ? "تعذّرت الأرشفة" : "تعذّرت الاستعادة", "err"); }
  }
  async function deleteAssoc(a){
    if (!a || !admin || !a.archived) return;
    if (!(await confirmDelete(a))) return;
    try {
      for (let i = 0; i < (a.lhChunks || 0); i++) await db.collection("letterheads").doc(`${a.id}_${i}`).delete().catch(() => {});
      await finRef(a.id).delete().catch(() => {});
      await db.collection("associations").doc(a.id).delete();
      window.Audit && Audit.log("assoc.delete", "associations", a.id, a.name || "", { license: a.license || "" });
      if (!curId || curId === a.id){ cur = null; curId = null; dirty = false; bar.clean(); }
      renderList(); UI.toast("حُذفت الجمعية");
    } catch (e){ console.error("association delete failed", e && e.code); UI.toast("تعذّر الحذف", "err"); }
  }
  $("asNew").addEventListener("click", () => open(null));
  $("asBack").addEventListener("click", close);
  const bar = window.FormActionBar.create({
    host: $("asEditor"),
    isActive: () => !!cur && canWrite && !$("asEditor").hidden,
    onSave: save,
    onCancel: () => close(),
    // leaving without saving: the form goes back to what is saved (a new, unsaved association is dropped)
    onDiscard: () => { dirty = false; const a = curId && byId(curId); if (a) cur = { ...JSON.parse(JSON.stringify(a)), ...curFin }; else { cur = null; curId = null; } renderList(); if (cur) renderForm(); },
  });
  const moreMenu = (v) => { $("asMoreMenu").hidden = !v; $("asMore").setAttribute("aria-expanded", String(v)); };
  $("asMore").addEventListener("click", e => { e.stopPropagation(); moreMenu($("asMoreMenu").hidden); });
  document.addEventListener("click", e => { if (!e.target.closest("#asMoreWrap")) moreMenu(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape") moreMenu(false); });
  $("asDel").addEventListener("click", () => { moreMenu(false); remove(); });
  /* ---------- the associations page: four views of one list ----------
     Grid (cards) · List (wide rows) · Table (columns: sort, show/hide, reorder, resize, pages, CSV for Excel) · Compact.
     Search, filters, sort and page size are shared by every view and kept while switching. The person's choices are
     saved in UserPrefs "assocView" (Firestore userPrefs/{email}): view, columns (order, shown, widths), sort, page size,
     density. The data is the same `items` read from the associations collection; nothing is copied. Financial fields
     are never table columns. */
  const VIEWS = [["table", "الجدول", '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16M15 4v16"/>'], ["grid", "البطاقات", '<rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/>'],
    ["list", "القائمة", '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>'], ["compact", "العرض المضغوط", '<path d="M3 5h18M3 9.5h18M3 14h18M3 18.5h18"/>']];
  const SVG = d => `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const dash = v => (v == null || String(v).trim() === "" ? "—" : String(v));
  const dt = s => { const d = new Date(s); return isNaN(d) ? "" : new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "short", year: "numeric" }).format(d); };
  // the table's columns: [key, label, value(a) for sorting/export, base?]
  const COLS = [
    ["idx", "#", null, true], ["logo", "الشعار", null, true], ["name", "اسم الجمعية", a => a.name || "", true], ["license", "رقم الترخيص", a => a.license || "", true],
    ["category", "التصنيف", a => a.category || "", true], ["place", "المنطقة والمدينة", a => [a.region, a.city].filter(Boolean).join(" · "), true],
    ["chairman", "رئيس مجلس الإدارة", a => a.chairman || "", true], ["ceo", "المدير التنفيذي", a => a.ceo || "", true], ["pct", "اكتمال البيانات", a => completion(a).pct, true],
    ["shortName", "الاسم المختصر", a => a.shortName || ""], ["unifiedNo", "الرقم الموحد 700", a => a.unifiedNo || ""], ["founded", "تاريخ التأسيس", a => a.founded || ""],
    ["supervisor", "جهة الإشراف", a => a.supervisor || ""], ["field", "مجال العمل", a => a.field || ""], ["email", "البريد الإلكتروني", a => a.email || ""],
    ["phone", "رقم التواصل", a => a.mobile || a.phone || ""], ["website", "الموقع الإلكتروني", a => a.website || ""], ["updatedAt", "آخر تحديث", a => a.updatedAt || ""],
    ["actions", "الإجراءات", null, true],
  ];
  const COL = Object.fromEntries(COLS.map(c => [c[0], c]));
  const VDEF = () => ({ view: "table", cols: COLS.filter(c => c[3]).map(c => c[0]), widths: {}, sort: { k: "name", dir: 1 }, per: 25, density: "comfortable" });
  const vpref = () => { const p = { ...VDEF(), ...((window.UserPrefs && UserPrefs.get("assocView", null)) || {}) }; p.cols = (p.cols || []).filter(k => COL[k]); if (!p.cols.includes("name")) p.cols.unshift("name"); return p; };
  const vsave = patch => { if (window.UserPrefs) UserPrefs.set("assocView", { ...vpref(), ...patch }); };
  let page = 1;

  /* completion: the same rule as before (every field of the form, plus board members, logo and letterhead), now with
     the missing items listed by section so they can be opened directly */
  function completion(a){
    const missing = [];
    const has = k => FIN.includes(k) && a.fin && typeof a.fin[k] === "boolean" ? a.fin[k] : !!String(a[k] ?? "").trim();
    GROUPS.forEach(g => (g.fields || []).forEach(f => { if (!has(f.k)) missing.push({ g: g.key, gt: g.title, k: f.k, label: f.label }); }));
    if (!(a.board || []).length) missing.push({ g: "governance", gt: "الحوكمة والقيادة", k: "board", label: "أعضاء مجلس الإدارة" });
    if (!(a.logo && a.logo.url)) missing.push({ g: "files", gt: "الشعار والكليشة والمرفقات", k: "logo", label: "شعار الجمعية" });
    if (!(a.letterheadFile || a.lhChunks)) missing.push({ g: "files", gt: "الشعار والكليشة والمرفقات", k: "letterhead", label: "كليشة الجمعية" });
    const total = FIELD_KEYS.length + 3, pct = Math.round((total - missing.length) / total * 100);
    return { pct, missing };
  }
  const pctHtml = (a, small) => { const c = completion(a); return `<button type="button" class="as-pct${small ? " sm" : ""}" data-pct="${esc(a.id)}" title="اكتمال البيانات: اضغط لعرض الناقص"><span class="pbar ${c.pct >= 80 ? "good" : c.pct >= 50 ? "mid" : "low"}"><i style="width:${c.pct}%"></i></span><b>${c.pct}%</b></button>`; };
  const logoHtml = (a, cls = "") => { const l = a.logo && a.logo.url; return `<span class="as-logo ${cls}">${l ? `<img src="${esc(l)}" alt="" loading="lazy">` : `<b>${esc((a.shortName || a.name || "؟").trim()[0] || "؟")}</b>`}</span>`; };
  const moreBtn = a => `<button type="button" class="as-act-b" data-more="${esc(a.id)}" aria-label="إجراءات ${esc(a.name || "")}" title="الإجراءات">${SVG('<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>')}</button>`;

  /* ---------- search, filters, sort ---------- */
  const norm = s => String(s ?? "").replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").toLowerCase();
  function filtered(){
    const q = norm(($("asQ").value || "").trim()), reg = $("asFRegion").value, city = $("asFCity").value, cat = $("asFCat").value, fld = $("asFField").value, fp = $("asFPct").value;
    const p = vpref(), s = p.sort || { k: "name", dir: 1 }, col = COL[s.k], val = col && col[2] ? col[2] : (a => a.name || "");
    return pool().filter(a => (!reg || a.region === reg) && (!city || a.city === city) && (!cat || a.category === cat) && (!fld || a.field === fld)
      && (!fp || (() => { const x = completion(a).pct; return fp === "lt50" ? x < 50 : fp === "50" ? x >= 50 && x < 80 : fp === "80" ? x >= 80 : x === 100; })())
      && (!q || [a.name, a.shortName, a.license, a.unifiedNo, a.chairman, a.ceo, a.city, a.field].some(x => norm(x).includes(q))))
      .sort((a, b) => { const x = val(a), y = val(b); const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "ar", { numeric: true }); return (r || String(a.name || "").localeCompare(String(b.name || ""), "ar")) * (s.dir || 1); });
  }
  // the select boxes built from the data itself (cities and fields that are actually used)
  function fillFilters(){
    const keep = (id, vals, all) => { const el = $(id), v = el.value; el.innerHTML = `<option value="">${all}</option>` + [...new Set(vals.filter(Boolean))].sort((a, b) => a.localeCompare(b, "ar")).map(x => `<option>${esc(x)}</option>`).join(""); el.value = [...el.options].some(o => o.value === v) ? v : ""; };
    keep("asFCity", items.map(a => a.city), "كل المدن"); keep("asFField", items.map(a => a.field), "كل المجالات");
    keep("asFCat", [...(GROUPS[0].fields.find(f => f.k === "category").options || []), ...items.map(a => a.category)], "كل التصنيفات");
  }

  /* ---------- the four views ---------- */
  function viewGrid(list){
    return `<div class="as-grid-v">${list.map(a => `<article class="as-card2" data-open="${esc(a.id)}" tabindex="0">
      <div class="as-c2h">${logoHtml(a)}<div class="as-c2t"><h3>${esc(a.name || "بدون اسم")}</h3><p>${esc(dash(a.field))}</p></div>${moreBtn(a)}</div>
      <dl class="as-c2d"><div><dt>المدينة والمنطقة</dt><dd>${esc(dash([a.city, a.region].filter(Boolean).join(" · ")))}</dd></div><div><dt>رقم الترخيص</dt><dd dir="ltr">${esc(dash(a.license))}</dd></div>
        <div><dt>رئيس المجلس</dt><dd>${esc(dash(a.chairman))}</dd></div><div><dt>المدير التنفيذي</dt><dd>${esc(dash(a.ceo))}</dd></div></dl>
      <div class="as-c2f">${pctHtml(a)}</div></article>`).join("")}</div>`;
  }
  function viewList(list){
    return `<div class="as-list-v">${list.map(a => `<article class="as-row" data-open="${esc(a.id)}" tabindex="0">${logoHtml(a)}
      <div class="as-row-n"><b>${esc(a.name || "بدون اسم")}</b><small>${esc(dash([a.city, a.region].filter(Boolean).join(" · ")))} · ${esc(dash(a.field))}</small></div>
      <div class="as-row-m"><span><i>الترخيص</i><bdi>${esc(dash(a.license))}</bdi></span><span><i>المدير التنفيذي</i>${esc(dash(a.ceo))}</span></div>
      ${pctHtml(a)}<button type="button" class="btn small" data-open-btn="${esc(a.id)}">فتح الملف</button>${moreBtn(a)}</article>`).join("")}</div>`;
  }
  function viewCompact(list){
    return `<div class="as-compact-v">${list.map(a => `<div class="as-crow" data-open="${esc(a.id)}" tabindex="0">${logoHtml(a, "xs")}<b>${esc(a.name || "بدون اسم")}</b><bdi class="as-cl">${esc(dash(a.license))}</bdi><span class="as-cc">${esc(dash(a.city))}</span>${pctHtml(a, true)}<button type="button" class="linkbtn" data-open-btn="${esc(a.id)}">فتح</button></div>`).join("")}</div>`;
  }
  function cellHtml(k, a, i){
    switch (k){
      case "idx": return `<td class="as-td-idx">${i}</td>`;
      case "logo": return `<td class="as-td-logo">${logoHtml(a, "xs")}</td>`;
      case "name": return `<td class="as-td-name"><button type="button" class="as-name-b" data-open-btn="${esc(a.id)}">${esc(a.name || "بدون اسم")}</button></td>`;
      case "pct": return `<td>${pctHtml(a, true)}</td>`;
      case "actions": return `<td class="as-td-act">${moreBtn(a)}</td>`;
      case "founded": case "updatedAt": return `<td>${esc(dash(dt(COL[k][2](a))))}</td>`;
      case "license": case "unifiedNo": case "phone": case "email": case "website": return `<td><bdi>${esc(dash(COL[k][2](a)))}</bdi></td>`;
      default: return `<td>${esc(dash(COL[k][2](a)))}</td>`;
    }
  }
  function viewTable(list, start){
    const p = vpref(), s = p.sort || {}, cols = p.cols;
    const th = k => { const c = COL[k], sortable = !!c[2], w = p.widths[k]; return `<th data-col="${k}" draggable="true"${w ? ` style="width:${w}px"` : ""}${sortable ? ` aria-sort="${s.k === k ? (s.dir > 0 ? "ascending" : "descending") : "none"}"` : ""}>${sortable ? `<button type="button" class="as-th-b" data-sort="${k}">${esc(c[1])}<i>${s.k === k ? (s.dir > 0 ? "▲" : "▼") : ""}</i></button>` : `<span>${esc(c[1])}</span>`}<span class="as-rsz" data-rsz="${k}" aria-hidden="true"></span></th>`; };
    return `<div class="as-tbl-wrap"><table class="as-table${p.density === "compact" ? " dense" : ""}"><colgroup>${cols.map(k => `<col${p.widths[k] ? ` style="width:${p.widths[k]}px"` : ""}>`).join("")}</colgroup><thead><tr>${cols.map(th).join("")}</tr></thead>
      <tbody>${list.map((a, i) => `<tr data-row="${esc(a.id)}">${cols.map(k => cellHtml(k, a, start + i + 1)).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  function pager(total){
    const p = vpref(), pages = Math.max(1, Math.ceil(total / p.per)); if (page > pages) page = pages;
    return `<div class="as-pager"><label>عدد السجلات <select class="select" id="asPer">${[10, 25, 50, 100].map(n => `<option${n === p.per ? " selected" : ""}>${n}</option>`).join("")}</select></label>
      ${pages > 1 ? `<span class="as-pg"><button type="button" class="as-pg-b" data-pg="${page - 1}"${page <= 1 ? " disabled" : ""} aria-label="السابق">‹</button><b>${page} / ${pages}</b><button type="button" class="as-pg-b" data-pg="${page + 1}"${page >= pages ? " disabled" : ""} aria-label="التالي">›</button></span>` : ""}</div>`;
  }
  function renderList(){
    const box = $("asList"); if (!box) return;
    $("asSignin").hidden = !!db; $("asHome").hidden = !db || !!cur || profileOpen(); $("asEditor").hidden = !cur;
    if (window.Orgs) Orgs.redraw();
    $("asNew").hidden = !canWrite;
    if (!db || cur) return;
    fillFilters();
    const p = vpref(), list = filtered(), per = p.per || 25, pages = Math.max(1, Math.ceil(list.length / per)); if (page > pages) page = pages;
    const start = (page - 1) * per, slice = list.slice(start, start + per);
    $("asCount").textContent = `${list.length} من ${pool().length}`;
    const nArc = items.length - live().length; if (!nArc && showArch) showArch = false;
    $("asArch").hidden = !nArc; $("asArch").textContent = showArch ? "العودة إلى الجمعيات" : `المؤرشفة (${nArc})`; $("asArch").setAttribute("aria-pressed", String(showArch));
    $("asArchNote").hidden = !showArch;
    $("asViews").querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-checked", String(b.dataset.view === p.view)));
    $("asColsBtn").hidden = p.view !== "table";
    $("asSort").value = `${p.sort.k}:${p.sort.dir}`; if (!$("asSort").value) $("asSort").value = "name:1";
    $("asEmpty").hidden = !loaded || list.length > 0;
    $("asEmpty").textContent = showArch ? "لا توجد جمعيات مؤرشفة تطابق البحث" : live().length ? "لا توجد جمعيات تطابق البحث" : "لم تُضف أي جمعية بعد." + (canWrite ? " ابدأ بزر «جمعية جديدة»." : "");
    box.className = "as-views-box v-" + p.view;
    box.innerHTML = list.length ? ({ grid: viewGrid, list: viewList, compact: viewCompact, table: l => viewTable(l, start) }[p.view] || viewTable)(slice, start) + pager(list.length) : "";
  }
  $("asList").className = "as-views-box";

  /* ---------- the actions menu (only what exists, by permission) ---------- */
  function copyBasic(a){
    const lines = [["اسم الجمعية", a.name], ["رقم الترخيص", a.license], ["الرقم الموحد", a.unifiedNo], ["جهة الإشراف", a.supervisor], ["المنطقة", a.region], ["المدينة", a.city], ["الهاتف", a.phone || a.mobile], ["البريد الإلكتروني", a.email], ["الموقع الإلكتروني", a.website]].filter(x => String(x[1] || "").trim()).map(([k, v]) => `${k}: ${v}`).join("\n");
    (navigator.clipboard ? navigator.clipboard.writeText(lines) : Promise.reject()).then(() => UI.toast("نُسخت البيانات الأساسية")).catch(() => UI.toast("تعذّر النسخ", "err"));
  }
  let menuEl = null;
  const closeMenu = () => { if (menuEl){ menuEl.remove(); menuEl = null; } };
  function actionMenu(btn, a){
    closeMenu();
    const hr = !!window.HRLetters && Dash_can("#/hr/letters");
    const acts = [["profile", "عرض ملف الجمعية"], ...(canWrite ? [["edit", "تعديل بيانات الجمعية"]] : []), ...(window.Orgs ? [["docs", "الوثائق المرتبطة"]] : []),
      ...(hr ? [["letters", "الخطابات المرتبطة"], ["newLetter", "إنشاء خطاب جديد للجمعية"]] : []), ["copy", "نسخ البيانات الأساسية"], ...(a.archived ? [...(canWrite ? [["restore", "استعادة من الأرشيف"]] : []), ...(admin ? [["del", "حذف نهائي"]] : [])] : canWrite ? [["archive", "أرشفة الجمعية"]] : [])];
    menuEl = document.createElement("div"); menuEl.className = "as-amenu"; menuEl.setAttribute("role", "menu");
    menuEl.innerHTML = acts.map(([k, l]) => `<button type="button" role="menuitem" data-act="${k}"${k === "del" ? ' class="danger-text"' : ""}>${esc(l)}</button>`).join("");
    document.body.append(menuEl);
    const r = btn.getBoundingClientRect(), mw = menuEl.offsetWidth, mh = menuEl.offsetHeight;
    menuEl.style.top = Math.min(innerHeight - mh - 8, r.bottom + 4) + "px";
    menuEl.style.left = Math.max(8, Math.min(innerWidth - mw - 8, (document.documentElement.dir === "rtl" ? r.left : r.right - mw))) + "px";
    menuEl.addEventListener("click", e => { const b = e.target.closest("[data-act]"); if (!b) return; const k = b.dataset.act; closeMenu();
      if (k === "profile") (window.Orgs ? Orgs.openProfile(a.id) : open(a.id));
      else if (k === "edit") open(a.id);
      else if (k === "docs") Orgs.openProfile(a.id, "docs");
      else if (k === "letters") HRLetters.logFor(a.name || "");
      else if (k === "newLetter") HRLetters.newFor(a.name || "");
      else if (k === "copy") copyBasic(a);
      else if (k === "archive") archiveAssoc(a, true);
      else if (k === "restore") archiveAssoc(a, false);
      else if (k === "del") deleteAssoc(a);
    });
    menuEl.querySelector("button").focus();
  }
  const Dash_can = h => { const el = document.querySelector(`.nav a[href="${h}"]`); return !el || !el.classList.contains("sec-off"); };
  document.addEventListener("click", e => { if (menuEl && !e.target.closest(".as-amenu") && !e.target.closest("[data-more]")) closeMenu(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape"){ closeMenu(); closePct(); } });
  window.addEventListener("scroll", closeMenu, { passive: true });

  /* ---------- the missing items behind a completion bar ---------- */
  let pctEl = null;
  const closePct = () => { if (pctEl){ pctEl.remove(); pctEl = null; } };
  function showMissing(btn, a){
    closePct(); const c = completion(a);
    const by = {}; c.missing.forEach(m => (by[m.g] ||= { t: m.gt, list: [] }).list.push(m));
    pctEl = document.createElement("div"); pctEl.className = "as-pctpop"; pctEl.setAttribute("role", "dialog"); pctEl.setAttribute("aria-label", "البيانات الناقصة");
    pctEl.innerHTML = `<div class="as-pctpop-h"><b>اكتمال البيانات ${c.pct}%</b><button type="button" class="as-x" data-x aria-label="إغلاق">×</button></div>` + (c.missing.length ? Object.entries(by).map(([g, x]) => `<div class="as-pctpop-g"><span>${esc(x.t)}</span>${x.list.map(m => `<button type="button" data-goto="${esc(g)}" data-k="${esc(m.k)}"${canWrite ? "" : " disabled"}>${esc(m.label)}</button>`).join("")}</div>`).join("") : `<p>البيانات مكتملة</p>`)
      + (canWrite && c.missing.length ? `<p class="muted-text">اضغط خانة لفتحها في نموذج التعديل</p>` : "");
    document.body.append(pctEl);
    const r = btn.getBoundingClientRect(), w = pctEl.offsetWidth, h = pctEl.offsetHeight;
    pctEl.style.top = (r.bottom + 6 + h > innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + "px";
    pctEl.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + "px";
    pctEl.addEventListener("click", async e => {
      if (e.target.closest("[data-x]")){ closePct(); return; }
      const g = e.target.closest("[data-goto]"); if (!g || g.disabled) return; closePct();
      await open(a.id); if (!cur || cur.name === undefined) return;
      openG = new Set([g.dataset.goto]); renderForm();
      const el = $("asForm").querySelector(`[data-p="${CSS.escape(g.dataset.k)}"]`) || $("asForm").querySelector(`[data-g="${CSS.escape(g.dataset.goto)}"]`);
      if (el){ el.scrollIntoView({ block: "center" }); if (el.focus) el.focus(); }
    });
  }
  document.addEventListener("click", e => { if (pctEl && !e.target.closest(".as-pctpop") && !e.target.closest("[data-pct]")) closePct(); });

  /* ---------- toolbar and list events ---------- */
  ["asQ"].forEach(id => $(id).addEventListener("input", () => { page = 1; renderList(); }));
  ["asFRegion", "asFCity", "asFCat", "asFField", "asFPct"].forEach(id => $(id).addEventListener("change", () => { page = 1; renderList(); }));
  $("asSort").addEventListener("change", e => { const [k, d] = e.target.value.split(":"); vsave({ sort: { k, dir: +d } }); renderList(); });
  $("asViews").addEventListener("click", e => { const b = e.target.closest("[data-view]"); if (!b) return; vsave({ view: b.dataset.view }); renderList(); });
  $("asArch").addEventListener("click", () => { showArch = !showArch; page = 1; closeMenu(); renderList(); });
  $("asReset").addEventListener("click", () => { if (window.UserPrefs) UserPrefs.set("assocView", VDEF()); page = 1; renderList(); UI.toast("استُعيد العرض الافتراضي"); });
  $("asList").addEventListener("click", e => {
    const more = e.target.closest("[data-more]"); if (more){ e.stopPropagation(); const a = byId(more.dataset.more); if (a) actionMenu(more, a); return; }
    const pc = e.target.closest("[data-pct]"); if (pc){ e.stopPropagation(); const a = byId(pc.dataset.pct); if (a) showMissing(pc, a); return; }
    const so = e.target.closest("[data-sort]"); if (so){ const s = vpref().sort; vsave({ sort: { k: so.dataset.sort, dir: s.k === so.dataset.sort ? -s.dir : 1 } }); renderList(); return; }
    const pg = e.target.closest("[data-pg]"); if (pg && !pg.disabled){ page = +pg.dataset.pg; renderList(); $("asTools").scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    if (e.target.closest(".as-rsz")) return;
    const ob = e.target.closest("[data-open-btn]") || (!e.target.closest("button,a,select,input") && e.target.closest("[data-open]"));
    if (ob){ const id = ob.dataset.openBtn || ob.dataset.open; window.Orgs ? Orgs.openProfile(id) : open(id); }
  });
  $("asList").addEventListener("keydown", e => { const o = e.target.closest("[data-open]"); if (o && e.key === "Enter" && e.target === o) window.Orgs ? Orgs.openProfile(o.dataset.open) : open(o.dataset.open); });
  $("asList").addEventListener("change", e => { if (e.target.id === "asPer"){ vsave({ per: +e.target.value }); page = 1; renderList(); } });
  // table: drag a header to reorder, drag its edge to resize
  let dragCol = null;
  $("asList").addEventListener("dragstart", e => { const th = e.target.closest("th[data-col]"); if (!th) return; dragCol = th.dataset.col; e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", dragCol); } catch {} });
  $("asList").addEventListener("dragover", e => { if (dragCol && e.target.closest("th[data-col]")) e.preventDefault(); });
  $("asList").addEventListener("drop", e => { const th = e.target.closest("th[data-col]"); if (!dragCol || !th || th.dataset.col === dragCol) return; e.preventDefault(); const cols = vpref().cols.filter(k => k !== dragCol); cols.splice(cols.indexOf(th.dataset.col), 0, dragCol); dragCol = null; vsave({ cols }); renderList(); });
  $("asList").addEventListener("pointerdown", e => {
    const h = e.target.closest("[data-rsz]"); if (!h) return; e.preventDefault(); e.stopPropagation();
    const th = h.closest("th"), k = h.dataset.rsz, x0 = e.clientX, w0 = th.offsetWidth, rtl = document.documentElement.dir === "rtl";
    const col = th.closest("table").querySelectorAll("col")[[...th.parentElement.children].indexOf(th)];
    const move = ev => { const w = Math.max(48, Math.min(480, w0 + (rtl ? x0 - ev.clientX : ev.clientX - x0))); th.style.width = w + "px"; if (col) col.style.width = w + "px"; };
    const up = () => { document.removeEventListener("pointermove", move); document.removeEventListener("pointerup", up); vsave({ widths: { ...vpref().widths, [k]: th.offsetWidth } }); };
    document.addEventListener("pointermove", move); document.addEventListener("pointerup", up);
  });
  // the columns panel: show / hide, order, density, widths reset, export
  function colsPanel(){
    const p = vpref(), order = [...p.cols, ...COLS.map(c => c[0]).filter(k => !p.cols.includes(k))];
    const back = document.createElement("div"); back.className = "ui-scrim";
    const box = document.createElement("div"); box.className = "ui-dialog as-colsdlg"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "تخصيص الأعمدة");
    const paint = () => { const q = vpref(), ord = [...q.cols, ...COLS.map(c => c[0]).filter(k => !q.cols.includes(k))];
      box.innerHTML = `<h2>تخصيص الأعمدة</h2><p class="muted-text">البيانات المالية لا تظهر كأعمدة. اسحب رأس العمود في الجدول لإعادة ترتيبه، أو اسحب حافته لتغيير عرضه.</p>
        <ul class="as-collist">${ord.map((k, i) => `<li><label class="s-check"><input type="checkbox" data-c="${k}"${q.cols.includes(k) ? " checked" : ""}${k === "name" ? " disabled" : ""}> ${esc(COL[k][1])}</label><span><button type="button" data-cm="${k}:-1"${i ? "" : " disabled"} aria-label="أعلى">↑</button><button type="button" data-cm="${k}:1"${i < ord.length - 1 ? "" : " disabled"} aria-label="أسفل">↓</button></span></li>`).join("")}</ul>
        <div class="as-colopt"><label>كثافة الجدول <select class="select" data-dens><option value="comfortable"${q.density !== "compact" ? " selected" : ""}>مريح</option><option value="compact"${q.density === "compact" ? " selected" : ""}>مضغوط</option></select></label><button type="button" class="linkbtn" data-wreset>إعادة عرض الأعمدة</button><button type="button" class="linkbtn" data-csv>تصدير الجدول إلى Excel (CSV)</button></div>
        <div class="ui-actions"><button type="button" class="btn primary" data-x>تم</button></div>`; };
    paint(); document.body.append(back, box);
    const close = () => { back.remove(); box.remove(); renderList(); };
    back.addEventListener("click", close);
    box.addEventListener("change", e => { const c = e.target.dataset.c; if (c){ const q = vpref(), ord = [...q.cols, ...COLS.map(x => x[0]).filter(k => !q.cols.includes(k))]; const on = new Set(q.cols); e.target.checked ? on.add(c) : on.delete(c); vsave({ cols: ord.filter(k => on.has(k)) }); renderList(); }
      if (e.target.dataset.dens !== undefined){ vsave({ density: e.target.value }); renderList(); } });
    box.addEventListener("click", e => {
      if (e.target.closest("[data-x]")) return close();
      const m = e.target.closest("[data-cm]"); if (m){ const [k, d] = m.dataset.cm.split(":"); const q = vpref(), ord = [...q.cols, ...COLS.map(x => x[0]).filter(x => !q.cols.includes(x))], i = ord.indexOf(k), j = i + +d; if (j < 0 || j >= ord.length) return; [ord[i], ord[j]] = [ord[j], ord[i]]; vsave({ cols: ord.filter(x => q.cols.includes(x)) }); paint(); renderList(); return; }
      if (e.target.closest("[data-wreset]")){ vsave({ widths: {} }); renderList(); UI.toast("أُعيد عرض الأعمدة"); return; }
      if (e.target.closest("[data-csv]")) exportCsv();
    });
  }
  $("asColsBtn").addEventListener("click", colsPanel);
  // CSV (opens in Excel, Arabic kept): the shown columns of the filtered list, no financial fields
  function exportCsv(){
    const p = vpref(), cols = p.cols.filter(k => COL[k][2] || k === "idx"), list = filtered();
    const cell = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const rows = [cols.map(k => cell(COL[k][1])).join(","), ...list.map((a, i) => cols.map(k => cell(k === "idx" ? i + 1 : k === "pct" ? completion(a).pct + "%" : COL[k][2](a))).join(","))];
    const blob = new Blob(["﻿" + rows.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const l = document.createElement("a"); l.href = URL.createObjectURL(blob); l.download = "الجمعيات.csv"; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 2000);
    UI.toast(`صُدّرت ${list.length} جمعية`);
  }
  window.addEventListener("app:prefs", () => { if (!cur && db && !$("asHome").hidden) renderList(); });


  GROUPS[0].fields.find(f => f.k === "region").options.forEach(r => $("asFRegion").append(new Option(r, r)));

  function connect({ db: d, user }){
    if (unsub){ unsub(); unsub = null; }
    db = d; me = user ? user.email : ""; items = []; loaded = false; canWrite = false; admin = false;
    if (!db){ cur = null; renderList(); return; }
    db.collection("allowed").doc(me).get().then(a => {
      const p = a.exists ? a.data() : {}; admin = p.role === "admin"; canWrite = admin || !p.sections || p.sections.includes("governance"); copyFinance();
      renderList(); if (cur) renderForm();
    }).catch(() => {});
    unsub = db.collection("associations").onSnapshot(s => {
      items = s.docs.map(x => ({ id: x.id, ...x.data() })); loaded = true; renderList(); copyFinance();
      window.dispatchEvent(new CustomEvent("app:assocs", { detail: live() }));
    }, e => { console.error(e); loaded = true; renderList(); });
    renderList();
  }
  let copying = false;
  /* moving the financial data (step 2): an association whose main record still holds any of the values gets them in its
     private record first (a value already there is kept: it is the newer one), and the main record loses them in one write */
  async function copyFinance(){
    if (copying || !db || !canWrite) return; const todo = items.filter(a => !a.finMoved || FIN.some(k => a[k] !== undefined && a[k] !== null)); if (!todo.length) return; copying = true;
    let n = 0;
    try {
      for (const a of todo){
        const main = Object.fromEntries(FIN.map(k => [k, typeof a[k] === "string" ? a[k].trim() : (a[k] ?? "")]));
        const p = await finRef(a.id).get(), old = p.exists ? p.data() : {};
        const fin = Object.fromEntries(FIN.map(k => [k, String(old[k] ?? "").trim() ? old[k] : main[k]]));
        if (!p.exists || FIN.some(k => fin[k] !== (old[k] ?? ""))) await finRef(a.id).set({ ...fin, updatedAt: new Date().toISOString(), updatedBy: me, copiedFromMain: true }, { merge: true });
        const chk = await finRef(a.id).get(); if (!chk.exists || FIN.some(k => String(main[k] ?? "").trim() && !String(chk.data()[k] ?? "").trim())) continue;
        await db.collection("associations").doc(a.id).set({ finMoved: true, fin: { iban: !!fin.iban, bank: !!fin.bank, vatNo: !!fin.vatNo, fiscalYear: !!fin.fiscalYear }, ...dropFin() }, { merge: true });
        n++;
      }
      if (n) window.Audit && Audit.log("assoc.finance", "associations", "", "حذف النسخة المؤقتة من البيانات المالية من السجل الرئيسي (المرحلة الثانية)", { count: n });
    } catch (e){ console.error("finance move", e && e.code); }
    finally { copying = false; }
  }
  window.addEventListener("app:db", e => connect(e.detail));
  if (window.appDb) connect({ db: window.appDb, user: window.appUser });
  renderList();
})();
