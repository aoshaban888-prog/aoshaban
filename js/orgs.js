/* إدارة الجمعيات (المرحلة الرابعة): everything about an association around the directory record in "associations".
   - ملف الجمعية: one page per association (overview, documents, meetings and decisions, policies, linked tasks).
   - مركز الوثائق والاستحقاقات (orgs/deadlines): documents with expiry dates ("assocDocs"), board terms and policy reviews,
     sorted by days left, in bands of 90/60/30/15/7 days; the bell alerts once per band.
   - الاجتماعات والقرارات (orgs/meetings): minutes in "meetings"; each decision can become a task (linked both ways).
   - دورة حياة اللوائح: a stage per policy per association in associations.policyStages, read together with the
     approval data the policy library already keeps (approvals[pid].date / review).
   Only people with the governance section read or write these (see firestore.rules).
   Other pages: window.Orgs.deadlines(), .docs(), .meetings(), .openProfile(id), and the "app:orgs" event. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const todayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }); // made once (costly to create)
  const today = () => todayFmt.format(new Date());
  const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
  const days = d => Math.round((Date.parse(String(d).slice(0, 10) + "T12:00:00") - Date.parse(today() + "T12:00:00")) / 864e5);
  const addDays = (d, n) => { const x = new Date(String(d).slice(0, 10) + "T12:00:00"); x.setDate(x.getDate() + n); return x.toLocaleDateString("en-CA"); };
  const fmtG = d => isDay(d) ? new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d + "T12:00:00")) : "—";
  const fmtH = d => { try { return isDay(d) ? new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d + "T12:00:00")) : ""; } catch { return ""; } };
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const A = () => window.Assocs ? Assocs.list() : [];
  const assocName = id => { const a = window.Assocs && Assocs.byId(id); return a ? a.name : "—"; };
  const T = () => window.Tasks;

  const DOC_KINDS = ["ترخيص الجمعية", "شهادة التسجيل", "اللائحة الأساسية", "شهادة الزكاة والدخل", "شهادة الضريبة", "شهادة التأمينات الاجتماعية", "شهادة السعودة", "عقد أو اتفاقية", "وثيقة تأمين", "التقرير السنوي", "القوائم المالية المدققة", "أخرى"];
  const MEET_TYPES = ["اجتماع مجلس الإدارة", "جمعية عمومية عادية", "جمعية عمومية غير عادية", "اجتماع لجنة", "اجتماع إداري", "اجتماع آخر"];
  const MEET_ST = { planned: ["مجدول", "var(--info)"], held: ["منعقد", "var(--warn)"], approved: ["محضر معتمد", "var(--ok)"] };
  const BANDS = [7, 15, 30, 60, 90];
  const band = d => d < 0 ? "late" : (BANDS.find(b => d <= b) || "later");
  const BAND_L = { late: ["منتهية / فات موعدها", "var(--danger)"], 7: ["خلال 7 أيام", "var(--danger)"], 15: ["خلال 15 يوماً", "#ea580c"], 30: ["خلال 30 يوماً", "var(--warn)"], 60: ["خلال 60 يوماً", "#ca8a04"], 90: ["خلال 90 يوماً", "var(--info)"], later: ["بعد 90 يوماً", "var(--ok)"] };
  const left = d => d < 0 ? `منذ ${-d} ${-d === 1 ? "يوم" : "يوماً"}` : d === 0 ? "اليوم" : `بعد ${d} ${d === 1 ? "يوم" : "يوماً"}`;
  const STAGES = { none: ["غير معتمدة", "var(--muted)"], draft: ["مسودة", "var(--info)"], review: ["قيد المراجعة", "var(--warn)"], approved: ["معتمدة", "var(--ok)"], due: ["تقترب المراجعة", "#ca8a04"], late: ["فات موعد المراجعة", "var(--danger)"], cancelled: ["ملغاة", "var(--muted)"] };

  let db = null, me = "", can = false, admin = false, docs = [], meets = [], unsubs = [];
  // archiving instead of deleting: archived documents and minutes stay in the database, out of every list and deadline,
  // and come back from the «المؤرشفة» tab of the association; only the admin removes them for good
  let allDocs = [], allMeets = [];
  const stamp = on => on ? { archived: true, archivedAt: new Date().toISOString(), archivedBy: me }
    : { archived: false, archivedAt: firebase.firestore.FieldValue.delete(), archivedBy: firebase.firestore.FieldValue.delete() };
  const meetLabel = md => `${md.type || "اجتماع"}${md.number ? " " + md.number : ""} · ${assocName(md.assocId)}`;
  async function archiveItem(kind, id, on){
    const col = kind === "doc" ? "assocDocs" : "meetings", x = (kind === "doc" ? allDocs : allMeets).find(y => y.id === id); if (!x) return false;
    const label = kind === "doc" ? [x.title || x.kind || "", assocName(x.assocId)].filter(Boolean).join(" · ") : meetLabel(x);
    try { await db.collection(col).doc(id).set(stamp(on), { merge: true });
      window.Audit && Audit.log((kind === "doc" ? "doc." : "meeting.") + (on ? "archive" : "restore"), col, id, label);
      UI.toast(on ? (kind === "doc" ? "أُرشفت الوثيقة" : "أُرشف الاجتماع") : "استُعيد من الأرشيف"); return true;
    } catch { UI.toast(on ? "تعذّرت الأرشفة" : "تعذّرت الاستعادة", "err"); return false; }
  }
  async function purgeItem(kind, id){
    if (!admin) return; const col = kind === "doc" ? "assocDocs" : "meetings", x = (kind === "doc" ? allDocs : allMeets).find(y => y.id === id); if (!x) return;
    const label = kind === "doc" ? [x.title || x.kind || "", assocName(x.assocId)].filter(Boolean).join(" · ") : meetLabel(x);
    if (!(await UI.confirm(`حذف «${label}» نهائياً؟ لا يمكن التراجع عن هذا الحذف.`, { ok: "حذف نهائياً", danger: true }))) return;
    try { await db.collection(col).doc(id).delete(); window.Audit && Audit.log(kind === "doc" ? "doc.delete" : "meeting.delete", col, id, label, kind === "doc" ? {} : { date: x.date || "", status: x.status || "" }); UI.toast("حُذف نهائياً"); }
    catch { UI.toast("تعذّر الحذف", "err"); }
  }
  function archivedTab(a){
    const d = allDocs.filter(x => x.archived && x.assocId === a.id), m = allMeets.filter(x => x.archived && x.assocId === a.id);
    if (!d.length && !m.length) return '<p class="ig-empty">لا توجد عناصر مؤرشفة لهذه الجمعية.</p>';
    const row = (kind, x, t, sub) => `<tr data-arc="${kind}" data-id="${esc(x.id)}"><td>${esc(t)}<small>${esc(sub)}</small></td><td>${fmtG((x.archivedAt || "").slice(0, 10))}<small>${esc(T() && T().personName ? T().personName(x.archivedBy) : x.archivedBy || "")}</small></td>
      <td class="og-ta">${can ? '<button type="button" class="btn small ghost" data-a="restore">استعادة</button>' : ""}${admin ? '<button type="button" class="btn small ghost danger-text" data-a="purge">حذف نهائي</button>' : ""}</td></tr>`;
    return `<p class="muted-text">العناصر المؤرشفة لا تظهر في القوائم ولا في الاستحقاقات، وتبقى محفوظة حتى تُستعاد.${admin ? " الحذف النهائي متاح للمدير فقط." : ""}</p>
      <div class="og-tw"><table class="og-t"><thead><tr><th>العنصر</th><th>أُرشف في</th><th></th></tr></thead><tbody>${[
        ...d.map(x => row("doc", x, x.title || x.kind || "وثيقة", "وثيقة")), ...m.map(x => row("meet", x, `${x.type || "اجتماع"}${x.number ? " " + x.number : ""}`, "محضر اجتماع · " + fmtG(x.date)))].join("")}</tbody></table></div>`;
  }
  let pid = null, ptab = "overview", polAll = false;

  /* ---------- derived data ---------- */
  function polStage(a, p){
    const ap = (a.approvals || {})[p] || {}, st = (a.policyStages || {})[p] || {};
    if (st.stage === "cancelled") return "cancelled";
    const approvedAfter = ap.date && (!st.at || ap.date >= String(st.at).slice(0, 10));
    if ((st.stage === "draft" || st.stage === "review") && !approvedAfter) return st.stage;
    if (ap.date){ if (isDay(ap.review)){ const d = days(ap.review); if (d < 0) return "late"; if (d <= 60) return "due"; } return "approved"; }
    return st.stage === "draft" || st.stage === "review" ? st.stage : "none";
  }
  const policyTitle = p => { const x = T() && T().policies ? T().policies.find(y => y.id === p) : null; return x ? x.title : "لائحة"; };
  function deadlines(){
    if (!can) return [];
    const out = [];
    docs.forEach(x => { if (isDay(x.expires)) out.push({ key: "d:" + x.id, kind: "doc", kindLabel: x.kind || "وثيقة", title: x.title || x.kind || "وثيقة", assocId: x.assocId, date: x.expires, doc: x.id }); });
    A().forEach(a => {
      if (isDay(a.boardEnd)) out.push({ key: "b:" + a.id, kind: "board", kindLabel: "دورة المجلس", title: "نهاية دورة مجلس الإدارة", assocId: a.id, date: a.boardEnd });
      Object.entries(a.approvals || {}).forEach(([p, ap]) => { if (ap && isDay(ap.review) && polStage(a, p) !== "cancelled") out.push({ key: `r:${a.id}:${p}`, kind: "review", kindLabel: "مراجعة لائحة", title: "مراجعة " + policyTitle(p), assocId: a.id, date: ap.review, policy: p }); });
    });
    meets.forEach(m => (m.decisions || []).forEach(d => { if (isDay(d.due) && !decisionDone(d)) out.push({ key: `q:${m.id}:${d.id}`, kind: "decision", kindLabel: "قرار", title: d.text, assocId: m.assocId, date: d.due, meeting: m.id }); }));
    // an archived association brings no deadlines
    return out.filter(x => { const a = window.Assocs && Assocs.byId(x.assocId); return !(a && a.archived); }).map(x => ({ ...x, assoc: assocName(x.assocId), days: days(x.date), band: band(days(x.date)) })).sort((a, b) => a.date.localeCompare(b.date));
  }
  const taskOf = d => d.taskId && T() && T().byId ? T().byId.get(d.taskId) : null;
  const decisionDone = d => { const t = taskOf(d); return d.done || (t && t.status === "done"); };
  function decisionState(d){
    const t = taskOf(d);
    if (decisionDone(d)) return ["منفّذ", "var(--ok)"];
    if (d.taskId && !t) return ["مهمة غير متاحة", "var(--muted)"];
    if (isDay(d.due) && days(d.due) < 0) return ["متأخر", "var(--danger)"];
    if (t) return [t.status === "doing" ? "قيد التنفيذ" : t.status === "waiting" ? "بانتظار طرف آخر" : "مفتوح", "var(--info)"];
    return ["بدون مهمة", "var(--warn)"];
  }
  const emit = () => window.dispatchEvent(new CustomEvent("app:orgs"));

  /* ---------- small UI helpers ---------- */
  const pill = (l, c) => `<span class="og-pill" style="--c:${c}">${esc(l)}</span>`;
  const assocOpts = sel => `<option value="">— اختر الجمعية —</option>` + A().slice().sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar")).map(a => `<option value="${esc(a.id)}"${a.id === sel ? " selected" : ""}>${esc(a.name)}</option>`).join("");
  function dialog(title, body, { wide } = {}){
    return new Promise(res => {
      const back = document.createElement("div"); back.className = "ui-scrim";
      const box = document.createElement("div"); box.className = "ui-dialog og-dlg" + (wide ? " wide" : ""); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
      box.innerHTML = `<h2>${esc(title)}</h2><form novalidate>${body}<div class="ui-actions"><button class="btn primary" type="submit">حفظ</button><button class="btn" type="button" data-x>إلغاء</button></div></form>`;
      document.body.append(back, box);
      const f = box.querySelector("form"), close = v => { back.remove(); box.remove(); document.removeEventListener("keydown", esc_); res(v); };
      const esc_ = e => { if (e.key === "Escape") close(null); };
      document.addEventListener("keydown", esc_);
      box.querySelector("[data-x]").addEventListener("click", () => close(null)); back.addEventListener("click", () => close(null));
      f.addEventListener("submit", e => { e.preventDefault(); const bad = [...f.querySelectorAll("[required]")].find(i => !i.value.trim()); if (bad){ bad.focus(); UI.toast("أكمل الخانات المطلوبة", "err"); return; } close({ f, box }); });
      setTimeout(() => { const i = f.querySelector("input,select,textarea"); i && i.focus(); }, 30);
      box._form = f;
    });
  }
  async function upload(f){
    if (!f) return null;
    if (!(window.Cloud && Cloud.ready())){ UI.alert("إرفاق الملفات يحتاج ربط Cloudinary من التمكين التقني › الربط."); return null; }
    try { const up = await Cloud.upload(f, { folder: "associations" }); return { url: up.url, name: f.name.slice(0, 200) }; }
    catch (e){ console.error(e); UI.alert(Cloud.errText(e)); return null; }
  }

  /* ---------- documents ---------- */
  async function editDoc(id, preset = {}, renew = false){
    if (!db || !can) return;
    const x = id ? docs.find(d => d.id === id) : null; const v = x ? { ...x } : { assocId: pid || "", ...preset };
    if (renew){ v.issued = today(); v.expires = isDay(x.expires) ? addDays(x.expires, 365) : ""; }
    const r = await dialog(renew ? "تجديد الوثيقة" : x ? "تعديل الوثيقة" : "وثيقة جديدة", `
      <label class="ig-f"><span>الجمعية <b class="req">*</b></span><select class="select" name="assocId" required ${renew ? "disabled" : ""}>${assocOpts(v.assocId)}</select></label>
      <div class="lf-row"><label class="ig-f"><span>نوع الوثيقة</span><select class="select" name="kind">${DOC_KINDS.map(k => `<option${k === v.kind ? " selected" : ""}>${k}</option>`).join("")}</select></label>
        <label class="ig-f"><span>اسم الوثيقة <i>(اختياري)</i></span><input class="input" name="title" value="${esc(v.title || "")}" placeholder="يُستخدم النوع إن تُرك فارغاً"></label></div>
      <div class="lf-row"><label class="ig-f"><span>الرقم</span><input class="input" name="number" dir="ltr" value="${esc(v.number || "")}"></label>
        <label class="ig-f"><span>جهة الإصدار</span><input class="input" name="issuer" value="${esc(v.issuer || "")}"></label></div>
      <div class="lf-row"><label class="ig-f"><span>تاريخ الإصدار</span><input class="input" type="date" name="issued" value="${esc(v.issued || "")}"></label>
        <label class="ig-f"><span>تاريخ الانتهاء</span><input class="input" type="date" name="expires" value="${esc(v.expires || "")}"></label></div>
      <label class="ig-f"><span>${renew ? "الوثيقة بعد التجديد" : "الملف"} <i>(اختياري)</i></span><input class="input" type="file" name="file"></label>
      ${v.file && !renew ? `<p class="muted-text">الملف الحالي: <a href="${esc(v.file.url)}" target="_blank" rel="noopener">${esc(v.file.name)}</a></p>` : ""}
      <label class="ig-f"><span>ملاحظات</span><textarea class="input" name="notes" rows="2">${esc(renew ? "" : v.notes || "")}</textarea></label>`);
    if (!r) return;
    const f = r.f, file = f.file.files[0] ? await upload(f.file.files[0]) : null;
    if (f.issued.value && f.expires.value && f.expires.value < f.issued.value){ UI.toast("تاريخ الانتهاء قبل تاريخ الإصدار", "err"); return; }
    const now = new Date().toISOString();
    const data = { assocId: renew ? x.assocId : f.assocId.value, kind: f.kind.value, title: f.title.value.trim(), number: f.number.value.trim(), issuer: f.issuer.value.trim(),
      issued: f.issued.value || null, expires: f.expires.value || null, notes: f.notes.value.trim(), updatedAt: now, updatedBy: me };
    if (file) data.file = file; else if (!x) data.file = null;
    if (renew) data.history = [...(x.history || []), { issued: x.issued || null, expires: x.expires || null, number: x.number || "", file: x.file || null, at: now }];
    try {
      if (x) await db.collection("assocDocs").doc(x.id).set(data, { merge: true });
      else await db.collection("assocDocs").doc(uid("d")).set({ ...data, createdAt: now, createdBy: me });
      UI.toast(renew ? "جُدّدت الوثيقة" : "حُفظت الوثيقة");
    } catch (e){ console.error(e); UI.toast("تعذّر الحفظ", "err"); }
  }
  async function removeDoc(id){
    const x = docs.find(d => d.id === id); if (!x) return;
    if (!(await UI.confirm(`أرشفة «${x.title || x.kind}» من وثائق ${assocName(x.assocId)}؟ تختفي من القوائم والاستحقاقات، ويمكن استعادتها من تبويب «المؤرشفة» في ملف الجمعية.`, { ok: "أرشفة" }))) return;
    await archiveItem("doc", id, true);
  }
  function docsTable(list, showAssoc){
    if (!list.length) return `<p class="ig-empty">لا توجد وثائق مسجّلة بعد.${can ? " أضف الترخيص وشهادة التسجيل وغيرها لتصلك تنبيهات قبل انتهائها." : ""}</p>`;
    return `<div class="og-tw"><table class="og-t"><thead><tr><th>الوثيقة</th>${showAssoc ? "<th>الجمعية</th>" : ""}<th>الرقم</th><th>الإصدار</th><th>الانتهاء</th><th>المتبقي</th><th></th></tr></thead><tbody>${list.map(x => {
      const d = isDay(x.expires) ? days(x.expires) : null, b = d === null ? null : BAND_L[band(d)];
      return `<tr data-doc="${esc(x.id)}"><td><b>${esc(x.title || x.kind)}</b>${x.title ? `<small>${esc(x.kind)}</small>` : ""}${x.file ? `<small><a href="${esc(x.file.url)}" target="_blank" rel="noopener">📎 ${esc(x.file.name)}</a></small>` : ""}</td>
        ${showAssoc ? `<td>${esc(assocName(x.assocId))}</td>` : ""}<td dir="ltr" class="og-num">${esc(x.number || "—")}</td><td>${fmtG(x.issued)}</td><td>${fmtG(x.expires)}<small>${fmtH(x.expires)}</small></td>
        <td>${b ? pill(left(d), b[1]) : '<span class="muted-text">بلا انتهاء</span>'}</td>
        <td class="og-act">${can ? `<button type="button" class="btn small" data-a="renew">تجديد</button><button type="button" class="btn small ghost" data-a="edit">تعديل</button><button type="button" class="btn small ghost danger-text" data-a="del" aria-label="أرشفة">أرشفة</button>` : ""}</td></tr>`; }).join("")}</tbody></table></div>`;
  }

  /* ---------- meetings and decisions ---------- */
  let mt = null; // the meeting being edited: { id|null, data }
  function openMeeting(id, preset = {}){
    const m = id ? meets.find(x => x.id === id) : null; if (id && !m) return;
    mt = { id: m ? m.id : null, data: m ? JSON.parse(JSON.stringify(m)) : { assocId: pid || "", type: MEET_TYPES[0], status: "planned", date: today(), decisions: [], ...preset }, dirty: false, ui: {} };
    if (bar) bar.clean(m && m.updatedAt);
    if (location.hash !== "#/orgs/meetings") location.hash = "#/orgs/meetings"; else drawMeetings();
  }
  function meetingForm(){
    const m = mt.data, ro = can ? "" : "disabled", people = T() && T().people ? T().people : [];
    const ui = mt.ui || (mt.ui = {}), isOpen = k => ui[k] !== false;
    const sec = (k, title, body, note) => `<details class="og-acc card" data-sec="${k}"${isOpen(k) ? " open" : ""}><summary><span>${title}</span>${note ? `<small class="og-accs">${note}</small>` : ""}</summary><div class="og-accb">${body}</div></details>`;
    const ctx = mctx(), items = boardItems(m);
    return `<header class="ig-rbar"><button class="btn small ghost" type="button" data-m="back"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>الاجتماعات</button>
      <div class="ig-rt"><h1>${esc(m.type || "اجتماع")}${m.number ? " رقم " + esc(m.number) : ""}</h1><span class="muted-text" id="mtState">${mt.dirty ? "تغييرات غير محفوظة" : ""}</span></div>
      <div class="actions og-mact"><button class="btn small" type="button" data-m="preview"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg><span>معاينة المحضر</span></button><button class="btn small" type="button" data-m="print"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/></svg><span>طباعة المحضر</span></button><button class="btn small" type="button" data-m="pdf"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v3h16v-3"/></svg><span>حفظ PDF</span></button>${can ? '<button class="btn small primary" type="button" data-m="save"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M8 3v5h7V3M7 21v-7h10v7"/></svg><span>حفظ المحضر</span></button>' : ""}${mt.id && can ? '<span class="og-more"><button class="btn small ghost og-morebtn" type="button" data-m="more" aria-haspopup="menu" aria-expanded="false" aria-label="المزيد من الخيارات">⋯</button><div class="og-moremenu" role="menu" hidden><button type="button" role="menuitem" class="danger-text" data-m="del">أرشفة المحضر</button></div></span>' : ""}</div></header>
      <fieldset class="og-mform" ${ro}>
      ${sec("basic", "البيانات الأساسية للاجتماع", `<div class="as-grid">
        <label class="ig-f"><span>الجمعية <b class="req">*</b></span><select class="select" data-k="assocId">${assocOpts(m.assocId)}</select></label>
        ${headField(m)}
        <label class="ig-f"><span>نوع الاجتماع</span><select class="select" data-k="type">${MEET_TYPES.concat(MEET_TYPES.includes(m.type) || !m.type ? [] : [m.type]).map(t => `<option${t === m.type ? " selected" : ""}>${t}</option>`).join("")}</select></label>
        <label class="ig-f"><span>رقم الاجتماع</span><input class="input" data-k="number" value="${esc(m.number || "")}" placeholder="مثال: 3/2026"></label>
        <label class="ig-f"><span>الحالة</span><select class="select" data-k="status">${Object.entries(MEET_ST).map(([k, [l]]) => `<option value="${k}"${k === m.status ? " selected" : ""}>${l}</option>`).join("")}</select></label>
        <label class="ig-f"><span>التاريخ</span><input class="input" type="date" data-k="date" value="${esc(m.date || "")}"></label>
        <label class="ig-f"><span>وقت البداية</span><input class="input" type="time" data-k="time" value="${esc(m.time || "")}"></label>
        <label class="ig-f"><span>وقت الانتهاء</span><input class="input" type="time" data-k="endTime" value="${esc(m.endTime || "")}"><small class="og-hnote" id="mtEndChk"${m.endTime && m.time && m.endTime <= m.time ? "" : " hidden"}>وقت الانتهاء يجب أن يكون بعد وقت البداية</small></label>
        <label class="ig-f"><span>ترتيب الدورة <i>(في محضر مجلس الإدارة)</i></span><input class="input" data-k="session" value="${esc(m.session || "")}" placeholder="الأولى"></label>
        <label class="ig-f as-wide"><span>المكان أو رابط الاجتماع</span><input class="input" data-k="place" value="${esc(m.place || "")}"></label>
      </div>`)}
      ${window.MeetAtt ? MeetAtt.sections(ctx, isOpen) : ""}
      ${items ? sec("agenda", "جدول الأعمال", AgendaItems.agendaHtml(items, can), String(items.filter(x => nz(x.title)).length || ""))
        : sec("agenda", "جدول الأعمال", `<label class="ig-f"><span>بند في كل سطر</span><textarea class="input" rows="4" data-k="agenda">${esc(m.agenda || "")}</textarea></label>`)}
      ${items ? sec("minutes", "القرارات والتوصيات", AgendaItems.decisionsHtml(items, can) + legacyPanel(m, items))
        : sec("minutes", "المحضر والمناقشات", `<textarea class="input" rows="7" data-k="minutes" aria-label="المحضر والمناقشات">${esc(m.minutes || "")}</textarea>`)}
      ${sec("sum", "ملخص المحضر", `<p class="muted-text">ملخص قصير للاجتماع وقراراته يكتبه الذكاء الاصطناعي من البنود والقرارات وأعداد الحضور (دون أسماء الحاضرين أو بريدهم)، ويمكنك تعديله قبل الحفظ.</p>
        <textarea class="input" rows="6" data-k="summary" aria-label="ملخص المحضر" placeholder="لم يُكتب ملخص بعد">${esc(m.summary || "")}</textarea>
        ${can ? `<div class="og-sumact"><button type="button" class="btn small" data-m="aisum"${aiBusy ? " disabled" : ""}>${aiBusy ? "جارٍ التلخيص…" : nz(m.summary) ? "إعادة التلخيص بالذكاء الاصطناعي" : "تلخيص بالذكاء الاصطناعي"}</button>${aiBusy ? '<button type="button" class="btn small ghost" data-m="aistop">إيقاف</button>' : ""}</div>` : ""}`, nz(m.summary) ? "✓" : "")}
      ${sec("dec", items ? "متابعة تنفيذ القرارات" : "القرارات والتوصيات", `<p class="muted-text">${items ? "لمتابعة التنفيذ: حوّل القرار إلى مهمة لها مسؤول وموعد. جدول المحضر يُبنى من «القرارات والتوصيات» لكل بند." : "حوّل كل قرار إلى مهمة لها مسؤول وموعد، وتتحدث حالته من المهمة."}</p>
        <datalist id="mtTopics">${(items ? items.map(x => nz(x.title)).filter(Boolean) : lines(m.agenda)).map(x => `<option value="${esc(x)}">`).join("")}</datalist>
        <datalist id="mtPeople">${people.map(p => `<option value="${esc(p.email)}">${esc(p.name || "")}</option>`).join("")}</datalist>
        <div class="og-decs">${(m.decisions || []).map((d, i) => { const [sl, sc] = decisionState(d); return `<div class="og-dec" data-i="${i}">
          <span class="og-dn">${i + 1}</span>
          <input class="input og-dtopic" data-d="topic" list="mtTopics" placeholder="المحور (من جدول الأعمال)" value="${esc(d.topic || "")}" aria-label="المحور">
          <textarea class="input" rows="2" data-d="text" placeholder="نص القرار">${esc(d.text || "")}</textarea>
          <input class="input" data-d="owner" list="mtPeople" placeholder="المسؤول" value="${esc(d.owner || "")}">
          <input class="input" type="date" data-d="due" value="${esc(d.due || "")}" aria-label="موعد التنفيذ">
          <div class="og-ds">${pill(sl, sc)}${d.taskId ? `<button type="button" class="linkbtn" data-m="task" data-i="${i}">فتح المهمة</button>` : can ? `<button type="button" class="btn small" data-m="totask" data-i="${i}">تحويل إلى مهمة</button>` : ""}</div>
          ${can ? `<button type="button" class="as-rm" data-m="rmdec" data-i="${i}" aria-label="حذف القرار">✕</button>` : ""}</div>`; }).join("") || '<p class="muted-text">لا توجد قرارات بعد.</p>'}</div>
        ${can ? '<button type="button" class="ini-add" data-m="adddec">+ إضافة قرار</button>' : ""}`, (m.decisions || []).length ? String(m.decisions.length) : "")}
      ${sec("app", "الاعتماد والمرفقات", `<div class="og-file">${m.file ? `<a href="${esc(m.file.url)}" target="_blank" rel="noopener">📎 ${esc(m.file.name)}</a> <button type="button" class="linkbtn danger-text" data-m="unfile">إزالة</button>` : '<span class="muted-text">لا يوجد ملف محضر موقّع</span>'} <label class="btn small">إرفاق المحضر الموقّع<input type="file" id="mtFile" hidden></label></div>
        <p class="muted-text">اعتماد المحضر من خانة «الحالة» في البيانات الأساسية. المحضر المعتمد يحتفظ بأسماء الحاضرين وصفاتهم كما سُجّلت، ولا تتغير بتحديث بيانات الجمعية.</p>
        ${window.MeetAtt ? MeetAtt.outInner(ctx) : ""}`)}
      </fieldset>`;
  }
  // board meetings: the agenda as items, each with its own decisions (js/agenda-items.js). A meeting saved with the old text
  // fields is turned into items when it opens (one item per line, the decisions whose topic is that item); nothing is saved
  // until the person saves, and minutes saved as approved keep their old fields untouched.
  function boardItems(m){
    if (!window.AgendaItems || !/مجلس الإدارة/.test(m.type || "")) return null;
    if (Array.isArray(m.items)) return m.items;
    const stored = m.id ? meets.find(x => x.id === m.id) : null;
    if (stored && stored.status === "approved") return null;
    const r = AgendaItems.fromLegacy(m.agenda, m.decisions); m.items = r.items; m.itemsRest = r.rest;
    return m.items;
  }
  // the old «المحضر والمناقشات» text and decisions without a matching item: shown to be placed by hand, never spread at random
  function legacyPanel(m, items){
    const rest = m.itemsRest || [], txt = nz(m.minutes) && !m.minutesMoved ? m.minutes : "";
    if (!txt && !rest.length) return "";
    return `<div class="ai-legacy"><b>بيانات محفوظة سابقاً تحتاج مراجعتك</b>
      ${txt ? `<p class="muted-text">نص «المحضر والمناقشات» المحفوظ قبل نظام البنود. لم يُوزَّع تلقائياً؛ انسخ ما يخص كل بند إلى خانته، ويبقى النص محفوظاً كما هو.</p><div class="ai-legacy-t">${esc(txt)}</div>
        ${can ? `<div class="ai-legacy-a">${items.length === 1 ? '<button type="button" class="btn small" data-m="mlink">إضافة النص إلى قرارات البند ١</button>' : ""}<button type="button" class="btn small ghost" data-m="mdone">تمت المراجعة، إخفاء النص</button></div>` : ""}` : ""}
      ${rest.length ? `<p class="muted-text">قرارات محفوظة لم ترتبط ببند من جدول الأعمال (تبقى في «متابعة تنفيذ القرارات»):</p><ul>${rest.map(d => `<li>${d.topic ? `<b>${esc(d.topic)}:</b> ` : ""}${esc(d.text)}</li>`).join("")}</ul>` : ""}</div>`;
  }
  function lockApproved(box){
    box.querySelectorAll(".og-mform input, .og-mform select, .og-mform textarea, .og-mform button").forEach(el => { if (!el.closest('[data-sec="dec"]') && !el.closest(".og-file")) el.disabled = true; });
    box.querySelectorAll('.og-moremenu [data-m="del"]').forEach(b => b.remove());
    const mb = box.querySelector(".og-more"); if (mb && !mb.querySelector(".og-moremenu button")) mb.remove();
    const f = box.querySelector(".og-mform"); if (f) f.insertAdjacentHTML("beforebegin", '<p class="og-frozen" role="status">المحضر معتمد: لا يعدّله ولا يحذفه إلا مدير النظام. يمكنك إرفاق المحضر الموقّع ومتابعة تنفيذ القرارات.</p>');
  }
  // what the attendance module works on: the meeting being edited and its association
  function mctx(){ return mt ? { m: mt.data, a: window.Assocs ? Assocs.byId(mt.data.assocId) : null, can, approved: mt.data.status === "approved" } : null; }
  const markM = () => { mt.dirty = true; const s = $("mtState"); if (s) s.textContent = "تغييرات غير محفوظة"; if (bar) bar.dirty(); };
  // minutes saved as approved are frozen: only an admin changes or removes them; anyone in the section may still attach the
  // signed copy and follow up the decisions (the same limits are in firestore.rules › meetings)
  const frozen = () => { const s = mt && mt.id ? meets.find(x => x.id === mt.id) : null; return !!(s && s.status === "approved" && !admin); };
  async function saveMeeting(quiet){
    if (!db || !can || !mt) return false;
    const m = mt.data;
    if (!m.assocId){ UI.toast("اختر الجمعية", "err"); return false; }
    const now = new Date().toISOString();
    if (frozen()){
      const patch = { file: m.file || null, decisions: (m.decisions || []).filter(d => (d.text || "").trim() || (d.topic || "").trim() || d.taskId).map(d => ({ id: d.id || uid("q"), topic: (d.topic || "").trim(), text: (d.text || "").trim(), owner: (d.owner || "").trim(), due: d.due || null, taskId: d.taskId || null, done: !!d.done })), updatedAt: now, updatedBy: me };
      try { await db.collection("meetings").doc(mt.id).set(patch, { merge: true }); mt.data = { ...m, ...patch }; mt.dirty = false; if (bar) bar.clean(now); if (!quiet) UI.toast("حُفظ الاجتماع"); drawMeetings(); return true; }
      catch (e){ console.error(e); UI.toast(e && e.code === "permission-denied" ? "المحضر معتمد؛ لا يُعدَّل إلا المرفق ومتابعة القرارات" : "تعذّر الحفظ", "err"); return false; }
    }
    const wasApproved = (() => { const s = mt.id ? meets.find(x => x.id === mt.id) : null; return !!(s && s.status === "approved"); })();
    const data = { assocId: m.assocId, type: m.type || MEET_TYPES[0], number: (m.number || "").trim(), status: MEET_ST[m.status] ? m.status : "planned", date: m.date || null, time: m.time || "", endTime: m.endTime || "", session: (m.session || "").trim(), place: (m.place || "").trim(),
      attendees: m.attendees || "", absent: m.absent || "", agenda: Array.isArray(m.items) ? m.items.map(x => nz(x.title)).filter(Boolean).join("\n") : m.agenda || "",
      items: Array.isArray(m.items) ? m.items.filter(x => nz(x.title) || nz(x.decisions)).map(x => ({ id: x.id || uid("i"), title: nz(x.title).slice(0, 2000), decisions: String(x.decisions || "").trim().slice(0, 20000) })) : (m.items || null),
      minutesMoved: !!m.minutesMoved, minutes: m.minutes || "", file: m.file || null, summary: nz(m.summary).slice(0, 20000),
      // the attendance as it was on the day (names, roles, term, statuses) and its counts
      headId: m.headId || "", ...docSnap(m),
      attendance: m.attendance && window.MeetAtt ? { ...MeetAtt.clean(m.attendance), result: MeetAtt.result(m.attendance, window.Assocs && Assocs.byId(m.assocId), m.type) } : (m.attendance || null),
      decisions: (m.decisions || []).filter(d => (d.text || "").trim() || (d.topic || "").trim() || d.taskId).map(d => ({ id: d.id || uid("q"), topic: (d.topic || "").trim(), text: (d.text || "").trim(), owner: (d.owner || "").trim(), due: d.due || null, taskId: d.taskId || null, done: !!d.done })),
      updatedAt: now, updatedBy: me };
    try {
      if (mt.id) await db.collection("meetings").doc(mt.id).set(data, { merge: true });
      else { mt.id = uid("m"); await db.collection("meetings").doc(mt.id).set({ ...data, createdAt: now, createdBy: me }); }
      const what = `${data.type || ""}${data.number ? " " + data.number : ""} · ${assocName(data.assocId)}`;
      if (!wasApproved && data.status === "approved") window.Audit && Audit.log("meeting.approve", "meetings", mt.id, what, { date: data.date || "" });
      if (wasApproved && data.status !== "approved") window.Audit && Audit.log("meeting.unapprove", "meetings", mt.id, what, { status: data.status });
      mt.data = { ...m, ...data }; mt.dirty = false; if (bar) bar.clean(now); if (!quiet) UI.toast("حُفظ الاجتماع"); drawMeetings(); return true;
    } catch (e){ console.error(e); UI.toast("تعذّر الحفظ", "err"); return false; }
  }
  async function decisionToTask(i){
    const d = mt.data.decisions[i]; if (!d || !(d.text || "").trim()){ UI.toast("اكتب نص القرار أولاً", "err"); return; }
    if (!T() || !T().db){ UI.toast("المهام غير متاحة الآن", "err"); return; }
    d.id ||= uid("q");
    if (!(await saveMeeting(true))) return;
    const people = T().people || [], o = (d.owner || "").trim(), p = people.find(x => x.email === o || x.name === o);
    const m = mt.data, label = `قرار ${m.type}${m.number ? " " + m.number : ""} · ${assocName(m.assocId)}`;
    try {
      const tid = await T().create({ title: d.text.slice(0, 200), description: `قرار من ${label}${m.date ? " بتاريخ " + fmtG(m.date) : ""}.${o && !p ? "\nالمسؤول: " + o : ""}`, due: d.due || null, priority: "high", scope: "work",
        assignee: p ? p.email : null, link: { type: "meeting", id: mt.id, decision: d.id, assocId: m.assocId, label } }, { logText: "أنشأ المهمة من قرار اجتماع" });
      const dec = mt.data.decisions.find(x => x.id === d.id); if (dec) dec.taskId = tid;
      await saveMeeting(true); UI.toast("أُنشئت مهمة للقرار");
    } catch (e){ console.error(e); }
  }
  /* ---------- the minutes as an official document (js/doc-engine.js: one engine for preview, print and PDF) ---------- */
  // the letterhead of a meeting: "" = the association's default, "none" = without a letterhead; approved minutes keep the one they were approved on
  function headOf(m){
    const D = window.NasaqDoc; if (!D) return null;
    const a = window.Assocs && Assocs.byId(m.assocId);
    const id = m.status === "approved" && m.doc && m.doc.headId ? m.doc.headId : m.headId;
    if (id === "none") return null;
    const h = id ? D.headById(id, a) : D.defaultHead(a);
    // approved minutes: the margins they were approved with
    return h && m.status === "approved" && m.doc && m.doc.headId === h.id && m.doc.margins ? { ...h, margins: m.doc.margins } : h;
  }
  function headField(m){
    const D = window.NasaqDoc; if (!D) return "";
    const a = window.Assocs && Assocs.byId(m.assocId), { linked, others } = D.headsFor(a);
    const WHY = { default: "الافتراضية للجمعية", name: "باسم الجمعية", file: "من ملف الجمعية" };
    const cur = m.headId === "none" ? "none" : m.headId || (linked[0] ? linked[0].head.id : "none");
    const known = cur === "none" || linked.some(x => x.head.id === cur) || others.some(h => h.id === cur);
    const opt = (v, l) => `<option value="${esc(v)}"${v === cur ? " selected" : ""}>${esc(l)}</option>`;
    const note = !a ? "" : !linked.length ? `<small class="og-hnote">${esc(D.noHeadReason(a))} <button type="button" class="linkbtn" data-m="heads">إعدادات الكليشات</button></small>`
      : m.status === "approved" && m.doc ? '<small class="muted-text">المحضر معتمد على هذه الكليشة.</small>' : "";
    return `<label class="ig-f" id="mtHeadF"><span>الكليشة الرسمية</span><select class="select" data-k="headId">
      ${linked.map(x => opt(x.head.id, `${x.head.name} — ${WHY[x.why]}`)).join("")}
      ${others.length ? `<optgroup label="كليشات أخرى">${others.map(h => opt(h.id, h.name)).join("")}</optgroup>` : ""}
      ${known ? "" : opt(cur, "كليشة لم تعد موجودة")}${opt("none", "الطباعة دون كليشة")}</select>${note}</label>`;
  }
  function endCheck(){ const n = $("mtEndChk"); if (n && mt) n.hidden = !(mt.data.endTime && mt.data.time && mt.data.endTime <= mt.data.time); }
  function refreshHead(){ const f = $("mtHeadF"); if (f && mt){ const t = document.createElement("template"); t.innerHTML = headField(mt.data); f.replaceWith(t.content.firstElementChild); } }
  // at approval: which letterhead, which version and which margins (later changes to the letterhead are noticed)
  function docSnap(m){
    if (m.status !== "approved") return {};
    const stored = m.id ? meets.find(x => x.id === m.id) : null, was = !!(stored && stored.status === "approved");
    const h = headOf({ ...m, doc: null }), id = h ? h.id : "none";
    // minutes already approved keep their template (none for those approved before templates: the standard output stays)
    const tpl = was ? ((stored.doc && stored.doc.tpl) || null) : window.MinutesTpl ? MinutesTpl.snap(MinutesTpl.forType(m.type || "اجتماع آخر")) : null;
    const base = was && m.doc && m.doc.headId === id ? m.doc : { headId: id, headName: h ? h.name || "" : "", headVer: h ? h.updatedAt || "" : "", margins: h ? h.margins || null : null, at: new Date().toISOString(), by: me };
    return { doc: { ...base, tpl } };
  }
  const nz = s => String(s ?? "").trim();
  /* the minutes summary: the meeting as plain text (no names of attendees, no e-mail addresses) goes to /api/initiative,
     and the text streams into «ملخص المحضر»; nothing is saved until the person saves the meeting */
  let aiBusy = null;
  const AI_ERR = { not_configured: "أداة الذكاء الاصطناعي لم تُفعَّل بعد: أضف مفتاح Claude (ANTHROPIC_API_KEY) في إعدادات مشروع Vercel.", unauthorized: "انتهت جلسة الدخول. سجّل الدخول من جديد ثم أعد المحاولة.",
    rate_limited: "الخدمة مشغولة الآن. انتظر قليلاً ثم أعد المحاولة.", refused: "تعذّر تلخيص هذا المحضر.", too_long: "المحضر أطول من الحد المسموح للتلخيص.", network: "تعذّر الاتصال. تأكد من الإنترنت ثم أعد المحاولة." };
  function minutesText(m){
    const a = window.Assocs && Assocs.byId(m.assocId), out = [];
    out.push(`الجمعية: ${a ? a.name : "—"}`, `نوع الاجتماع: ${m.type || "اجتماع"}${m.number ? " رقم " + m.number : ""}${m.session ? "، الدورة " + m.session : ""}`);
    if (m.date) out.push(`التاريخ: ${m.date}${m.time ? " الساعة " + m.time : ""}${m.endTime ? " إلى " + m.endTime : ""}`);
    if (m.place) out.push(`المكان: ${m.place}`);
    const r = m.attendance && window.MeetAtt ? (m.attendance.result || MeetAtt.result(m.attendance, a, m.type)) : null;
    if (r && r.total) out.push(`الحضور: ${r.present || 0} حاضر من ${r.total}، ${r.excused || 0} معتذر، ${r.absent || 0} غائب${r.quorum === "met" ? "، والنصاب مكتمل" : r.quorum === "notmet" ? "، والنصاب غير مكتمل" : ""}`);
    const items = Array.isArray(m.items) ? m.items.filter(x => nz(x.title) || nz(x.decisions)) : null;
    if (items && items.length) out.push("", "البنود وقراراتها:", ...items.map((x, i) => `${i + 1}. ${nz(x.title) || "بند"}${nz(x.decisions) ? "\n   القرارات والتوصيات: " + nz(x.decisions).replace(/\n+/g, " / ") : ""}`));
    else if (lines(m.agenda).length) out.push("", "جدول الأعمال:", ...lines(m.agenda).map((x, i) => `${i + 1}. ${x}`));
    if (nz(m.minutes) && !(items && m.minutesMoved)) out.push("", "المحضر والمناقشات:", nz(m.minutes));
    const decs = (m.decisions || []).filter(d => nz(d.text));
    if (decs.length) out.push("", "القرارات المطلوب تنفيذها:", ...decs.map((d, i) => `${i + 1}. ${d.topic ? "(" + nz(d.topic) + ") " : ""}${nz(d.text)}${d.due ? " — موعد التنفيذ " + d.due : ""}${d.done ? " — منفّذ" : ""}`));
    return out.join("\n");
  }
  async function summarizeMinutes(){
    if (!mt || aiBusy || !can || frozen()) return;
    const m = mt.data, body = minutesText(m);
    if (body.split("\n").length < 4 && !nz(m.minutes)){ UI.toast("اكتب بنود الاجتماع أو قراراته أولاً", "err"); return; }
    if (nz(m.summary) && !(await UI.confirm("استبدال الملخص الحالي بملخص جديد؟", { ok: "استبدال" }))) return;
    const prompt = `أنت أمين سر مجلس إدارة في جمعية أهلية سعودية. اكتب ملخصاً تنفيذياً لمحضر الاجتماع التالي بالعربية الفصحى.
الصيغة: نص عادي بلا رموز Markdown ولا عناوين. فقرة افتتاحية من سطرين أو ثلاثة (نوع الاجتماع وتاريخه والحضور والنصاب إن وُجد)، ثم سطر «أبرز القرارات:» تليه القرارات في أسطر تبدأ بـ «- »، ثم سطر «المتابعة:» إن كانت هناك قرارات لها مواعيد تنفيذ.
اعتمد على ما في المحضر فقط، ولا تضف أسماء أو أرقاماً أو قرارات غير مذكورة. اجعل الملخص في حدود 150 إلى 250 كلمة.

المحضر:
${body}`;
    const ctl = new AbortController(); aiBusy = ctl; m.summary = ""; drawMeetings();
    const box = () => document.querySelector('#mtView [data-k="summary"]');
    let err = "", text = "";
    try {
      const token = window.appUser && window.appUser.getIdToken ? await window.appUser.getIdToken() : "";
      const r = await fetch("/api/initiative", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token }, body: JSON.stringify({ mode: "summarize", prompt }), signal: ctl.signal });
      if (!r.ok){ let j = {}; try { j = await r.json(); } catch {} err = j.error || (r.status === 404 ? "not_configured" : "server"); }
      else {
        const rd = r.body.getReader(), dec = new TextDecoder();
        for (;;){ const { done, value } = await rd.read(); if (done) break; text += dec.decode(value, { stream: true }); const b = box(); if (b) b.value = text.replace(/\n?\[\[ERROR:\w+\]\]\s*$/, ""); }
        const e = /\[\[ERROR:(\w+)\]\]\s*$/.exec(text); if (e){ err = e[1]; text = text.replace(/\n?\[\[ERROR:\w+\]\]\s*$/, ""); }
      }
    } catch { err = ctl.signal.aborted ? "stopped" : "network"; }
    aiBusy = null;
    if (!mt || mt.data !== m) return;
    m.summary = text.trim(); if (m.summary) markM(); drawMeetings();
    if (err === "stopped") UI.toast("أوقف التلخيص");
    else if (err) UI.alert(AI_ERR[err] || "تعذّر التلخيص الآن. أعد المحاولة بعد قليل.", { title: "تعذّر التلخيص" });
    else if (m.summary) UI.toast("كُتب الملخص. راجعه ثم احفظ الاجتماع");
  }
  const lines = s => String(s || "").split("\n").map(x => x.trim()).filter(Boolean);
  const tm = t => (t && window.NasaqTimePicker ? NasaqTimePicker.format(t).replace(/[⁦-⁩]/g, "") : t || "");
  // the topics (المحاور) and their decisions: the agenda items in order, each with the decisions whose topic is that item (by its text,
  // spacing and spelling aside), then decisions on a topic that is not in the agenda; nothing depends on the position in the list.
  // Decisions saved before topics existed: paired with the agenda item at the same place only when there are as many of each.
  function topicRows(m, ag){
    const k = s => nz(s).replace(/\s+/g, " ").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
    const decs = (m.decisions || []).filter(x => nz(x.text) || nz(x.topic)), used = new Set();
    const old = decs.length === ag.length && decs.every(x => !nz(x.topic));
    const who = x => (x.owner && T() && T().personName ? T().personName(x.owner) : x.owner || "");
    const row = (topic, ds) => ({ "المحور": topic, "القرار": ds.map(x => nz(x.text)).filter(Boolean).join("\n"), "المسؤول": [...new Set(ds.map(who).filter(Boolean))].join("، "), "الموعد": ds.map(x => isDay(x.due) ? fmtG(x.due) : "").filter(Boolean).join("، ") });
    const rows = ag.map((item, i) => { const ds = decs.filter((x, j) => !used.has(j) && (old ? j === i : k(x.topic) === k(item))); ds.forEach(x => used.add(decs.indexOf(x))); return row(item, ds); });
    decs.forEach((x, j) => { if (!used.has(j)) rows.push(row(nz(x.topic), [x])); });
    return rows;
  }
  // the data a minutes template can use (js/minutes-tpl.js lists them)
  function minutesCtx(m, a){
    const d = isDay(m.date) ? new Date(m.date + "T12:00:00") : null;
    const F = (cal, o) => new Intl.DateTimeFormat(`ar-SA-u-ca-${cal}-nu-latn`, { timeZone: "Asia/Riyadh", ...o });
    const hp = d ? F("islamic-umalqura", { day: "2-digit", month: "2-digit", year: "numeric" }).formatToParts(d) : [], hg = k => (hp.find(x => x.type === k) || {}).value || "";
    const t12 = t => { const p = /^(\d{2}):(\d{2})/.exec(t || ""); if (!p) return ""; const h = +p[1]; return `${h % 12 || 12}:${p[2]}${h < 12 ? "ص" : "م"}`; };
    const att = m.attendance, ms = (att && att.members) || [], by = s => ms.filter(x => x.status === s);
    const row = x => ({ "الاسم": x.name || "", "المنصب": x.role || "", "الملاحظة": x.note || "", "سبب_الاعتذار": x.note || "" });
    const st = att && window.MeetAtt ? MeetAtt.stats(att) : null, q = att && window.MeetAtt ? MeetAtt.quorum(att, a, m.type) : null;
    const chair = ms.find(x => /رئيس/.test(x.role || "") && !/نائب/.test(x.role || ""));
    const ag = lines(m.agenda);
    return {
      scalars: { "اليوم": d ? F("gregory", { weekday: "long" }).format(d) : "", "التاريخ_الهجري": d ? `${hg("day")}/${hg("month")}/${hg("year")}هـ` : "", "التاريخ_الميلادي": d ? `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}م` : "",
        "التاريخ_الكامل": d ? `${F("islamic-umalqura", { day: "numeric", month: "long", year: "numeric" }).format(d).replace(/\s*هـ$/, "")} هـ، الموافق ${F("gregory", { day: "numeric", month: "long", year: "numeric" }).format(d)} م` : "",
        "السنة": d ? String(d.getFullYear()) : "", "السنة_الهجرية": hg("year"), "رقم_الاجتماع": m.number || "", "نوع_الاجتماع": m.type || "", "ترتيب_الدورة": nz(m.session) || "الأولى",
        "اسم_الجمعية": a ? a.name || "" : "", "مقر_الجمعية": a ? a.name || "" : "", "مكان_الاجتماع": m.place || "", "وقت_البداية": t12(m.time), "وقت_النهاية": t12(m.endTime),
        "رئيس_المجلس": chair ? chair.name : (a && a.chairman) || "", "عدد_المؤهلين": st ? String(st.total) : "", "عدد_الحاضرين": st ? String(st.present) : "", "عدد_المعتذرين": st ? String(st.excused) : "", "عدد_الغائبين": st ? String(st.absent) : "",
        "ارتفاع_صف_التوقيع": (n => n <= 6 ? "25mm" : n <= 8 ? "22mm" : "20mm")(Math.max(5, att ? by("present").length : lines(m.attendees).length)),
        "نسبة_الحضور": st ? st.pct + "%" : "", "حالة_النصاب": q ? { met: "مكتمل", notmet: "غير مكتمل", review: "يحتاج إلى مراجعة" }[q.state] : "", "المحضر_والمناقشات": m.minutes || "" },
      lists: {
        "الحاضرون": att ? by("present").map(row) : lines(m.attendees).map(n => ({ "الاسم": n })), "المعتذرون": att ? by("excused").map(row) : lines(m.absent).map(n => ({ "الاسم": n })), "الغائبون": by("absent").map(row),
        "المدعوون": ((att && att.guests) || []).filter(g => g.status !== "absent" && g.status !== "excused").map(g => ({ "الاسم": g.name, "الصفة": g.role, "الجهة": g.org, "المنصب": g.role })),
        "القرارات": Array.isArray(m.items) ? m.items.filter(x => nz(x.title) || nz(x.decisions)).map(x => ({ "المحور": nz(x.title), "القرار": String(x.decisions || "").trim(), "المسؤول": "", "الموعد": "" })) : topicRows(m, ag),
        "بنود_الأعمال": (Array.isArray(m.items) ? m.items.map(x => nz(x.title)).filter(Boolean) : ag).map(x => ({ "البند": x })), "فقرات_المحضر": lines(m.minutes).map(x => ({ "النص": x })),
      },
    };
  }
  function minutesDoc(m, tplOverride){
    const D = window.NasaqDoc, a = window.Assocs && Assocs.byId(m.assocId), head = headOf(m), notes = [];
    const id = m.status === "approved" && m.doc && m.doc.headId ? m.doc.headId : m.headId;
    if (!head) notes.push(id === "none" ? "المحضر دون كليشة حسب الاختيار." : id ? "الكليشة المختارة لم تعد موجودة؛ يظهر المحضر دون كليشة." : D.noHeadReason(a));
    if (head && m.status === "approved" && m.doc && m.doc.headVer && head.updatedAt && m.doc.headVer !== head.updatedAt) notes.push("عُدّلت الكليشة بعد اعتماد هذا المحضر؛ تظهر صورتها الحالية بهوامش الاعتماد.");
    if (head && head.fromFile) notes.push("الكليشة من صورة ملف الجمعية بهوامش افتراضية؛ لضبط الهوامش أنشئ كليشة بها في إعدادات الكليشات.");
    const type = m.type || "اجتماع", title = "محضر " + (/^اجتماع/.test(type) ? type : "اجتماع " + type);
    const d = isDay(m.date) ? new Date(m.date + "T12:00:00") : null;
    const F = (cal, o) => new Intl.DateTimeFormat(`ar-SA-u-ca-${cal}-nu-latn`, { timeZone: "Asia/Riyadh", ...o });
    const date = d ? `${F("islamic-umalqura", { day: "numeric", month: "long", year: "numeric" }).format(d).replace(/\s*هـ$/, "")} هـ، الموافق ${F("gregory", { day: "numeric", month: "long", year: "numeric" }).format(d)} م` : "";
    const meta = [["رقم الاجتماع", m.number], ["اليوم", d ? F("gregory", { weekday: "long" }).format(d) : ""], ["التاريخ", date], ["الوقت", tm(m.time)], ["مكان الانعقاد", m.place]].filter(x => nz(x[1]));
    let html = `<h1 class="nd-title nd-keepnext">${esc(title)}</h1>`;
    if (meta.length) html += `<table class="nd-meta"><tbody>${meta.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("")}</tbody></table>`;
    const att = window.MeetAtt ? MeetAtt.printHtml(m, a) : null;
    html += att !== null ? att : (lines(m.attendees).length ? `<h2>الحضور</h2><ol>${lines(m.attendees).map(x => `<li>${esc(x)}</li>`).join("")}</ol>` : "") + (lines(m.absent).length ? `<h2>المعتذرون</h2><ol>${lines(m.absent).map(x => `<li>${esc(x)}</li>`).join("")}</ol>` : "");
    if (lines(m.agenda).length) html += `<h2>جدول الأعمال</h2><ol>${lines(m.agenda).map(x => `<li>${esc(x)}</li>`).join("")}</ol>`;
    if (lines(m.minutes).length) html += `<h2>المحضر والمناقشات</h2>${lines(m.minutes).map(x => `<p>${esc(x)}</p>`).join("")}`;
    const decs = (m.decisions || []).filter(x => nz(x.text));
    if (decs.length) html += `<h2>القرارات والتوصيات</h2><table class="nd-dec"><thead><tr><th>م</th><th>القرار</th><th>المسؤول</th><th>موعد التنفيذ</th></tr></thead><tbody>${decs.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.text)}</td><td>${esc(x.owner && T() && T().personName ? T().personName(x.owner) : x.owner || "—")}</td><td>${isDay(x.due) ? fmtG(x.due) : "—"}</td></tr>`).join("")}</tbody></table>`;
    // the approval on the physical left (name, role and signature centred), the meeting's secretary on the right
    const chair = ((m.attendance && m.attendance.members) || []).find(x => /رئيس/.test(x.role || "") && !/نائب/.test(x.role || ""));
    const apName = chair ? chair.name : (a && /مجلس الإدارة/.test(type) ? a.chairman || "" : ""), apRole = chair ? chair.role : /مجلس الإدارة/.test(type) ? "رئيس مجلس الإدارة" : "رئيس الاجتماع";
    html += `<h2 class="nd-keepnext">التوقيعات والاعتماد</h2><div class="nd-sign"><div class="nd-sg"><b>أمين الاجتماع</b><span class="nd-sn">&nbsp;</span><span class="nd-sl">التوقيع</span></div><div class="nd-sg nd-sg-ap"><b>${esc(apRole)}</b><span class="nd-sn">${esc(apName) || "&nbsp;"}</span><span class="nd-sl">التوقيع</span></div></div>`;
    const logo = a && a.logo && a.logo.url;
    const plainHead = `<div class="nd-plain">${logo ? `<img src="${esc(logo)}" alt="">` : ""}<b>${esc(a ? a.name : "")}</b></div>`;
    // the template of the meeting type (approved minutes: the one they were approved on); its own sizes and class
    const MT = window.MinutesTpl, stored = m.id ? meets.find(x => x.id === m.id) : null;
    const tpl = tplOverride || (MT ? MT.forMeeting(m, stored) : null);
    let out = html, cls = "";
    if (tpl && MT){
      const cx = { ...minutesCtx(m, a), generic: html }; out = MT.render(tpl, cx); cls = MT.ensureCss(tpl);
      const LBL = { "القرارات": "المحاور والقرارات", "الحاضرون": "الأعضاء الحاضرين" };
      (cx.overflow || []).filter((x, i, arr) => arr.findIndex(y => y.list === x.list) === i).forEach(x => notes.push(`عدد ${LBL[x.list] || x.list} (${x.n}) أكثر من صفوف النموذج (${x.min})، فأُضيفت صفوف في الجدول دون حذف شيء.`));
      if (/\{\{\s*وقت_النهاية\s*\}\}/.test(tpl.body || "")){ if (!m.endTime) notes.push("لم يُحدَّد وقت انتهاء الاجتماع."); else if (m.time && m.endTime <= m.time) notes.push("وقت انتهاء الاجتماع يساوي وقت البداية أو يسبقه؛ راجعه."); }
    }
    return { head, html: out, cls, tpl, maxPages: tpl && tpl.pages ? tpl.pages : 0, plainHead, notes, L: { date: m.date, ref: m.number || "—", fields: { "الجهة الموجه لها": title } } };
  }
  const docName = m => `محضر ${m.type || "اجتماع"}${m.number ? " " + String(m.number).replace("/", "-") : ""}${isDay(m.date) ? " " + m.date : ""}`;
  // from the form as it is now (unsaved changes included): nothing is saved or approved by previewing, printing or saving a PDF
  function previewMeeting(){
    if (!window.NasaqDoc || !mt) return;
    NasaqDoc.preview({ title: "معاينة محضر الاجتماع", build: () => minutesDoc(mt.data), name: docName(mt.data), canSave: can, onSave: async () => { const ok = await saveMeeting(); return ok; } });
  }
  function printMeeting(){ if (window.NasaqDoc && mt) NasaqDoc.print(minutesDoc(mt.data)); }
  function pdfMeeting(){ if (window.NasaqDoc && mt) NasaqDoc.pdf(minutesDoc(mt.data), docName(mt.data)); }

  let mtab = "list", mAssoc = "";
  function drawMeetings(){
    const box = $("mtView"); if (!box || box.closest(".view").hidden) return;
    $("mtNew").hidden = !can || !!mt;
    if (bar) bar.setVisible(!!mt && can);
    if (!db){ box.innerHTML = '<p class="muted-text">سجّل الدخول لعرض الاجتماعات</p>'; return; }
    if (mt){ if (window.MinutesTpl) MinutesTpl.hide(); box.innerHTML = meetingForm(); if (frozen()) lockApproved(box); return; }
    const list = meets.filter(m => !mAssoc || m.assocId === mAssoc).sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
    const decs = list.flatMap(m => (m.decisions || []).map(d => ({ m, d })));
    const open = decs.filter(x => !decisionDone(x.d)).length;
    box.innerHTML = `<div class="rq-filters"><select class="select" id="mtAssoc" aria-label="الجمعية"><option value="">كل الجمعيات</option>${A().map(a => `<option value="${esc(a.id)}"${a.id === mAssoc ? " selected" : ""}>${esc(a.name)}</option>`).join("")}</select>
      <div class="fu-tabs og-tabs"><button type="button" data-mt="list" aria-pressed="${mtab === "list"}">الاجتماعات <i>${list.length}</i></button><button type="button" data-mt="dec" aria-pressed="${mtab === "dec"}">سجل القرارات <i>${open}</i></button>${window.MinutesTpl ? `<button type="button" data-mt="tpl" aria-pressed="${mtab === "tpl"}">قوالب المحاضر</button>` : ""}</div></div>
      ${mtab === "tpl" && window.MinutesTpl ? MinutesTpl.tab() : mtab === "list" ? meetingsList(list, !mAssoc) : decisionsLog(decs)}`;
    if (mtab !== "tpl" && window.MinutesTpl) MinutesTpl.hide();
  }
  function meetingsList(list, showAssoc){
    if (!list.length) return `<p class="ig-empty">لا توجد اجتماعات مسجّلة.${can ? " ابدأ بزر «اجتماع جديد»." : ""}</p>`;
    return `<div class="og-meets">${list.map(m => { const decs = m.decisions || [], done = decs.filter(decisionDone).length, st = MEET_ST[m.status] || MEET_ST.planned;
      return `<button type="button" class="og-meet card" data-meet="${esc(m.id)}"><span class="og-md"><b>${isDay(m.date) ? new Date(m.date + "T12:00:00").getDate() : "—"}</b><small>${isDay(m.date) ? new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "short", year: "numeric" }).format(new Date(m.date + "T12:00:00")) : ""}</small></span>
        <span class="og-mt"><b>${esc(m.type)}${m.number ? " رقم " + esc(m.number) : ""}</b><small>${showAssoc ? esc(assocName(m.assocId)) + " · " : ""}${fmtH(m.date)}${m.place ? " · " + esc(m.place) : ""}</small></span>
        <span class="og-mq">${decs.length ? `${done}/${decs.length} قرار منفّذ` : "بدون قرارات"}</span>${pill(st[0], st[1])}</button>`; }).join("")}</div>`;
  }
  function decisionsLog(decs){
    if (!decs.length) return '<p class="ig-empty">لا توجد قرارات مسجّلة.</p>';
    const rank = x => decisionDone(x.d) ? 2 : isDay(x.d.due) && days(x.d.due) < 0 ? 0 : 1;
    return `<div class="og-tw"><table class="og-t"><thead><tr><th>القرار</th><th>الجمعية</th><th>الاجتماع</th><th>المسؤول</th><th>الموعد</th><th>الحالة</th><th></th></tr></thead><tbody>${decs.sort((a, b) => rank(a) - rank(b) || String(a.d.due || "9").localeCompare(String(b.d.due || "9"))).map(({ m, d }) => { const [sl, sc] = decisionState(d);
      return `<tr data-meet="${esc(m.id)}" data-dec="${esc(d.id)}"><td><b>${esc(d.text)}</b></td><td>${esc(assocName(m.assocId))}</td><td><button type="button" class="linkbtn" data-a="meet">${esc(m.type)}${m.number ? " " + esc(m.number) : ""}</button><small>${fmtG(m.date)}</small></td>
        <td>${esc(d.owner && T() ? T().personName(d.owner) : d.owner || "—")}</td><td>${fmtG(d.due)}</td><td>${pill(sl, sc)}</td>
        <td class="og-act">${d.taskId && taskOf(d) ? '<button type="button" class="btn small ghost" data-a="task">المهمة</button>' : ""}</td></tr>`; }).join("")}</tbody></table></div>`;
  }

  /* ---------- deadlines center ---------- */
  let dAssoc = "", dKind = "", dBand = "soon";
  function drawDeadlines(){
    const box = $("dlView"); if (!box || box.closest(".view").hidden) return;
    $("dlNew").hidden = !can;
    if (!db){ box.innerHTML = '<p class="muted-text">سجّل الدخول لعرض الاستحقاقات</p>'; return; }
    const all = deadlines().filter(x => (!dAssoc || x.assocId === dAssoc) && (!dKind || x.kind === dKind));
    const cnt = {}; all.forEach(x => { cnt[x.band] = (cnt[x.band] || 0) + 1; });
    const soon = all.filter(x => x.band !== "later");
    const list = dBand === "all" ? all : dBand === "soon" ? soon : all.filter(x => String(x.band) === dBand);
    const KIND = { doc: "الوثائق", board: "دورات المجالس", review: "مراجعات اللوائح", decision: "قرارات الاجتماعات" };
    box.innerHTML = `<div class="og-bands">${["late", 7, 15, 30, 60, 90].map(b => `<button type="button" class="og-band" data-band="${b}" aria-pressed="${dBand === String(b)}" style="--c:${BAND_L[b][1]}"><b>${cnt[b] || 0}</b><span>${BAND_L[b][0]}</span></button>`).join("")}</div>
      <div class="rq-filters"><select class="select" id="dlAssoc" aria-label="الجمعية"><option value="">كل الجمعيات</option>${A().map(a => `<option value="${esc(a.id)}"${a.id === dAssoc ? " selected" : ""}>${esc(a.name)}</option>`).join("")}</select>
        <select class="select" id="dlKind" aria-label="النوع"><option value="">كل الأنواع</option>${Object.entries(KIND).map(([k, l]) => `<option value="${k}"${k === dKind ? " selected" : ""}>${l}</option>`).join("")}</select>
        <div class="fu-tabs og-tabs"><button type="button" data-band="soon" aria-pressed="${dBand === "soon"}">خلال 90 يوماً <i>${soon.length}</i></button><button type="button" data-band="later" aria-pressed="${dBand === "later"}">لاحقاً <i>${cnt.later || 0}</i></button><button type="button" data-band="all" aria-pressed="${dBand === "all"}">الكل <i>${all.length}</i></button></div></div>
      ${list.length ? `<div class="og-tw"><table class="og-t"><thead><tr><th>الاستحقاق</th><th>الجمعية</th><th>النوع</th><th>التاريخ</th><th>المتبقي</th><th></th></tr></thead><tbody>${list.map(x => `<tr data-key="${esc(x.key)}">
        <td><b>${esc(x.title)}</b></td><td><button type="button" class="linkbtn" data-a="assoc" data-id="${esc(x.assocId)}">${esc(x.assoc)}</button></td><td>${esc(x.kindLabel)}</td>
        <td>${fmtG(x.date)}<small>${fmtH(x.date)}</small></td><td>${pill(left(x.days), BAND_L[x.band][1])}</td>
        <td class="og-act">${x.kind === "doc" && can ? '<button type="button" class="btn small" data-a="renew">تجديد</button>' : ""}${x.kind === "decision" ? '<button type="button" class="btn small ghost" data-a="meet">الاجتماع</button>' : ""}${x.kind !== "decision" ? '<button type="button" class="btn small ghost" data-a="task">+ مهمة</button>' : ""}</td></tr>`).join("")}</tbody></table></div>`
        : `<p class="ig-empty">${all.length ? "لا توجد استحقاقات في هذا التصنيف." : "لا توجد استحقاقات بعد. أضف وثائق الجمعيات بتواريخ انتهائها، أو حدّد نهاية دورة المجلس في بيانات الجمعية."}</p>`}`;
  }
  async function deadlineTask(x){
    if (!T() || !T().db) return;
    const due = x.days > 14 ? addDays(x.date, -14) : today();
    try { await T().create({ title: `${x.kind === "doc" ? "تجديد" : x.kind === "board" ? "التجهيز لانتخاب مجلس جديد" : "متابعة"}: ${x.title} · ${x.assoc}`.slice(0, 200), due, priority: x.days <= 30 ? "high" : "medium", scope: "work",
      description: `الاستحقاق في ${fmtG(x.date)} (${fmtH(x.date)}).` }, { logText: "أنشأ المهمة من مركز الاستحقاقات" }); UI.toast("أُنشئت مهمة بموعد قبل الاستحقاق بأسبوعين"); } catch {}
  }

  /* ---------- policy lifecycle ---------- */
  async function setStage(a, p, stage){
    try { await db.collection("associations").doc(a.id).set({ policyStages: { [p]: stage ? { stage, at: new Date().toISOString(), by: me } : null } }, { merge: true }); UI.toast(stage ? "تغيّرت حالة اللائحة" : "أُلغيت الحالة اليدوية"); }
    catch (e){ console.error(e); UI.toast("تعذّر الحفظ", "err"); }
  }
  function policiesTab(a){
    const pol = T() && T().policies ? T().policies : [];
    const rows = pol.map(p => ({ p, st: polStage(a, p.id), ap: (a.approvals || {})[p.id] || {} }));
    const counts = {}; rows.forEach(r => { counts[r.st] = (counts[r.st] || 0) + 1; });
    const shown = polAll ? rows : rows.filter(r => r.st !== "none");
    const order = { late: 0, due: 1, review: 2, draft: 3, approved: 4, none: 5, cancelled: 6 };
    return `<div class="og-life"><span>مسودة</span><i>←</i><span>قيد المراجعة</span><i>←</i><span>معتمدة</span><i>←</i><span>مراجعة دورية</span></div>
      <div class="og-chips">${Object.entries(STAGES).filter(([k]) => counts[k]).map(([k, [l, c]]) => pill(`${l}: ${counts[k]}`, c)).join(" ")}</div>
      <label class="s-check og-all"><input type="checkbox" id="ogPolAll"${polAll ? " checked" : ""}> <span>عرض كل لوائح المكتبة (${pol.length})</span></label>
      ${shown.length ? `<div class="og-tw"><table class="og-t"><thead><tr><th>اللائحة</th><th>الحالة</th><th>الإصدار</th><th>الاعتماد</th><th>المراجعة القادمة</th><th></th></tr></thead><tbody>${shown.sort((x, y) => order[x.st] - order[y.st]).map(({ p, st, ap }) => `<tr data-pol="${esc(p.id)}">
        <td><b>${esc(p.title)}</b>${ap.resolution ? `<small>قرار ${esc(ap.resolution)}</small>` : ""}</td><td>${pill(STAGES[st][0], STAGES[st][1])}</td><td>${esc(ap.version || "—")}</td><td>${fmtG(ap.date)}</td>
        <td>${fmtG(ap.review)}${isDay(ap.review) ? `<small>${left(days(ap.review))}</small>` : ""}</td>
        <td class="og-act">${can ? `<select class="select og-stage" aria-label="تغيير الحالة"><option value="">تغيير الحالة…</option><option value="draft">مسودة</option><option value="review">بدء المراجعة</option><option value="cancelled">ملغاة</option><option value="-">إلغاء الحالة اليدوية</option></select>` : ""}<button type="button" class="btn small ghost" data-a="lib">المكتبة</button>${can && (st === "due" || st === "late" || st === "review") ? '<button type="button" class="btn small ghost" data-a="ptask">+ مهمة</button>' : ""}</td></tr>`).join("")}</tbody></table></div>`
        : `<p class="ig-empty">لا توجد لوائح معتمدة أو قيد العمل لهذه الجمعية. بيانات الاعتماد تُدخل من «اللوائح والسياسات › بيانات الاعتماد»${pol.length ? "، أو اعرض كل لوائح المكتبة لتبدأ مسودة" : ""}.</p>`}
      <p class="muted-text og-note">«معتمدة» و«المراجعة القادمة» من بيانات الاعتماد في مكتبة اللوائح. الحالة اليدوية (مسودة أو قيد المراجعة) تنتهي تلقائياً حين يُسجَّل اعتماد أحدث منها.</p>`;
  }

  /* ---------- the association profile ---------- */
  function openProfile(id, tab){ pid = id; ptab = tab || "overview"; if (location.hash !== "#/orgs/associations") location.hash = "#/orgs/associations"; drawProfile(); window.scrollTo(0, 0); }
  function closeProfile(){ pid = null; drawProfile(); window.Assocs && Assocs.refresh && Assocs.refresh(); }
  function drawProfile(){
    const box = $("asProfile"); if (!box) return;
    const a = pid && window.Assocs ? Assocs.byId(pid) : null;
    const editing = window.Assocs && Assocs.editing && Assocs.editing();
    box.hidden = !a || editing;
    if ($("asHome")) $("asHome").hidden = !db || !!a || editing;
    if (!a || editing) return;
    const myDocs = docs.filter(x => x.assocId === a.id), myMeets = meets.filter(m => m.assocId === a.id), dl = deadlines().filter(x => x.assocId === a.id);
    const tasks = T() && T().list ? T().list.filter(t => !t.parentId && !t.archived && ((t.link && t.link.assocId === a.id) || (a.name && (t.title || "").includes(a.name)))) : [];
    const TABS = [["overview", "نظرة عامة"], ["docs", `الوثائق والاستحقاقات <i>${myDocs.length}</i>`], ["meetings", `الاجتماعات والقرارات <i>${myMeets.length}</i>`], ["policies", "اللوائح والسياسات"], ["tasks", `المهام المرتبطة <i>${tasks.filter(t => t.status !== "done" && t.status !== "cancelled").length}</i>`]];
    const nArc = allDocs.filter(x => x.archived && x.assocId === a.id).length + allMeets.filter(x => x.archived && x.assocId === a.id).length;
    if (nArc) TABS.push(["archived", `المؤرشفة <i>${nArc}</i>`]); else if (ptab === "archived") ptab = "overview";
    const logo = a.logo && a.logo.url;
    box.innerHTML = `<header class="ig-rbar"><button class="btn small ghost" type="button" data-p="back"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>الجمعيات</button></header>
      <section class="og-hero card"><span class="as-logo big">${logo ? `<img src="${esc(logo)}" alt="">` : `<b>${esc((a.shortName || a.name || "؟").trim()[0])}</b>`}</span>
        <div class="og-hn"><h1>${esc(a.name)}</h1><p>${esc([a.field, a.city || a.region, a.license ? "ترخيص " + a.license : ""].filter(Boolean).join(" · ") || "—")}</p></div>
        <div class="actions"><button class="btn small" type="button" data-p="edit">${can ? "تعديل البيانات" : "عرض كل البيانات"}</button>${can ? '<button class="btn small" type="button" data-p="doc">+ وثيقة</button><button class="btn small primary" type="button" data-p="meet">+ اجتماع</button>' : ""}</div></section>
      <div class="fu-tabs og-ptabs" role="tablist">${TABS.map(([k, l]) => `<button type="button" role="tab" data-pt="${k}" aria-pressed="${ptab === k}">${l}</button>`).join("")}</div>
      <div class="og-pbody">${ptab === "overview" ? overview(a, myDocs, myMeets, dl) : ptab === "docs" ? docsTable(myDocs.sort((x, y) => String(x.expires || "9").localeCompare(String(y.expires || "9"))), false)
        : ptab === "meetings" ? meetingsList(myMeets.sort((x, y) => String(y.date || "").localeCompare(String(x.date || ""))), false) : ptab === "policies" ? policiesTab(a) : ptab === "archived" ? archivedTab(a) : tasksTab(tasks)}</div>`;
  }
  const boardOf = a => window.MeetAtt ? MeetAtt.boardList(a) : (a.board || []);
  function overview(a, myDocs, myMeets, dl){
    const yr = today().slice(0, 4), decs = myMeets.flatMap(m => m.decisions || []), openDecs = decs.filter(d => !decisionDone(d)).length;
    const valid = myDocs.filter(x => !isDay(x.expires) || days(x.expires) >= 0).length, expired = myDocs.length - valid, soon = myDocs.filter(x => isDay(x.expires) && days(x.expires) >= 0 && days(x.expires) <= 90).length;
    const pol = T() && T().policies ? T().policies : [], stg = pol.map(p => polStage(a, p.id));
    const board = isDay(a.boardEnd) ? days(a.boardEnd) : null;
    const info = [["رقم الترخيص", a.license], ["الرقم الموحد", a.unifiedNo], ["تاريخ التأسيس", a.founded ? fmtG(a.founded) : ""], ["جهة الإشراف", a.supervisor], ["رئيس مجلس الإدارة", a.chairman], ["المدير التنفيذي", a.ceo], ["المدير المالي", a.treasurer],
      ["دورة المجلس", a.boardStart || a.boardEnd ? `${fmtG(a.boardStart)} ← ${fmtG(a.boardEnd)}` : ""], ["الهاتف", a.phone || a.mobile], ["البريد", a.email]].filter(x => x[1]);
    return `<div class="og-kpis">
        <div><b>${valid}</b><span>وثائق سارية</span>${soon ? `<small style="color:var(--warn)">${soon} تنتهي خلال 90 يوماً</small>` : ""}${expired ? `<small style="color:var(--danger)">${expired} منتهية</small>` : ""}</div>
        <div><b>${myMeets.filter(m => String(m.date || "").startsWith(yr)).length}</b><span>اجتماعات ${yr}</span></div>
        <div class="${openDecs ? "warn" : ""}"><b>${openDecs}</b><span>قرارات لم تُنفّذ</span><small>من ${decs.length}</small></div>
        <div><b>${stg.filter(s => s === "approved" || s === "due").length}</b><span>لوائح معتمدة</span>${stg.filter(s => s === "late").length ? `<small style="color:var(--danger)">${stg.filter(s => s === "late").length} فات موعد مراجعتها</small>` : ""}</div>
        <div class="${board !== null && board <= 90 ? "warn" : ""}"><b>${board === null ? "—" : board < 0 ? "انتهت" : board}</b><span>${board === null ? "دورة المجلس غير محددة" : board < 0 ? "دورة المجلس" : "يوماً على نهاية دورة المجلس"}</span></div>
      </div>
      <div class="og-two">
        <section class="card"><div class="card-h"><h2>الاستحقاقات القادمة</h2><a class="link" href="#/orgs/deadlines">مركز الاستحقاقات</a></div>
          ${dl.filter(x => x.days <= 365).slice(0, 7).map(x => `<div class="og-dl"><span>${esc(x.title)}<small>${esc(x.kindLabel)} · ${fmtG(x.date)}</small></span>${pill(left(x.days), BAND_L[x.band][1])}</div>`).join("") || '<p class="muted-text">لا توجد استحقاقات خلال سنة.</p>'}</section>
        <section class="card"><div class="card-h"><h2>بيانات أساسية</h2></div><dl class="og-info">${info.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("") || '<p class="muted-text">لم تُستكمل بيانات الجمعية بعد.</p>'}</dl>
          ${boardOf(a).length ? `<h3 class="og-h3">أعضاء مجلس الإدارة</h3><ul class="og-board">${boardOf(a).map((b, i) => { const r = window.MeetAtt ? MeetAtt.memberRecord(a, myMeets, b) : null; return `<li><button type="button" class="og-bm" data-p="mhist" data-i="${i}" title="سجل حضور العضو"><b>${esc(b.name || "")}</b><small>${esc(b.role || "")}</small>${r && r.eligible ? `<em>حضور ${r.pct}% (${r.present}/${r.eligible})</em>` : ""}</button></li>`; }).join("")}</ul>` : ""}</section>
      </div>
      ${a.vision || a.mission ? `<section class="card og-vm">${a.vision ? `<div><h3 class="og-h3">الرؤية</h3><p>${esc(a.vision)}</p></div>` : ""}${a.mission ? `<div><h3 class="og-h3">الرسالة</h3><p>${esc(a.mission)}</p></div>` : ""}</section>` : ""}`;
  }
  function tasksTab(tasks){
    if (!tasks.length) return '<p class="ig-empty">لا توجد مهام مرتبطة بهذه الجمعية. المهام التي تُنشأ من قرارات اجتماعاتها، أو يرد اسمها في عنوانها، تظهر هنا.</p>';
    const S = window.TaskCore ? TaskCore.ST : {};
    return `<div class="og-tw"><table class="og-t"><thead><tr><th>المهمة</th><th>الحالة</th><th>المسؤول</th><th>الموعد</th></tr></thead><tbody>${tasks.sort((x, y) => String(x.due || "9").localeCompare(String(y.due || "9"))).map(t => `<tr data-task="${esc(t.id)}">
      <td><button type="button" class="linkbtn" data-a="task">${esc(t.title)}</button>${t.link && t.link.label ? `<small>${esc(t.link.label)}</small>` : ""}</td><td>${esc((S[t.status] && (S[t.status].label || S[t.status])) || t.status)}</td><td>${esc(T().personName(t.assignee || t.owner))}</td><td>${fmtG(t.due)}</td></tr>`).join("")}</tbody></table></div>`;
  }

  /* ---------- events ---------- */
  document.addEventListener("click", async e => {
    const prof = e.target.closest("#asProfile"), mv = e.target.closest("#mtView"), dv = e.target.closest("#dlView");
    if (!prof && !mv && !dv) return;
    const a = pid && window.Assocs ? Assocs.byId(pid) : null;
    const pb = e.target.closest("[data-p]");
    if (prof && pb){ const k = pb.dataset.p;
      if (k === "back") closeProfile(); if (k === "edit") Assocs.edit(pid); if (k === "doc") editDoc(null); if (k === "meet") openMeeting(null, { assocId: pid }); if (k === "mhist" && a && window.MeetAtt){ const b = boardOf(a)[+pb.dataset.i]; if (b) MeetAtt.showRecord(a, meets, b, openMeeting); } return; }
    const pt = e.target.closest("[data-pt]"); if (pt){ ptab = pt.dataset.pt; drawProfile(); return; }
    const meetBtn = e.target.closest("[data-meet]");
    if (meetBtn && meetBtn.classList.contains("og-meet")){ openMeeting(meetBtn.dataset.meet); return; }
    const act = e.target.closest("[data-a]");
    if (act){
      const k = act.dataset.a, tr = act.closest("tr");
      if (tr && tr.dataset.arc){ if (k === "restore") archiveItem(tr.dataset.arc, tr.dataset.id, false); if (k === "purge") purgeItem(tr.dataset.arc, tr.dataset.id); return; }
      if (tr && tr.dataset.doc){ if (k === "renew") editDoc(tr.dataset.doc, {}, true); if (k === "edit") editDoc(tr.dataset.doc); if (k === "del") removeDoc(tr.dataset.doc); return; }
      if (k === "task" && tr && tr.dataset.task){ TaskDetail.open(tr.dataset.task); return; }
      if (tr && tr.dataset.dec){ const m = meets.find(x => x.id === tr.dataset.meet), d = m && (m.decisions || []).find(x => x.id === tr.dataset.dec);
        if (k === "meet") openMeeting(m.id); if (k === "task" && d && d.taskId) TaskDetail.open(d.taskId); return; }
      if (tr && tr.dataset.key){ const x = deadlines().find(y => y.key === tr.dataset.key); if (!x) return;
        if (k === "assoc") openProfile(x.assocId); if (k === "renew") editDoc(x.doc, {}, true); if (k === "task") deadlineTask(x); if (k === "meet") openMeeting(x.meeting); return; }
      if (tr && tr.dataset.pol && a){ const p = tr.dataset.pol;
        if (k === "lib"){ location.hash = "#/governance/library"; setTimeout(() => window.dispatchEvent(new CustomEvent("app:open-policy", { detail: p })), 120); }
        if (k === "ptask" && T()){ const ap = (a.approvals || {})[p] || {}; try { await T().create({ title: `مراجعة ${policyTitle(p)} · ${a.name}`.slice(0, 200), due: isDay(ap.review) && days(ap.review) > 0 ? ap.review : addDays(today(), 14), priority: "medium", scope: "work", link: { type: "policy", id: p, assocId: a.id, label: policyTitle(p) } }); UI.toast("أُنشئت مهمة المراجعة"); } catch {} }
        return; }
    }
    const db_ = e.target.closest("[data-band]"); if (db_ && dv){ dBand = db_.dataset.band; drawDeadlines(); return; }
    const mtb = e.target.closest("[data-mt]"); if (mtb){ mtab = mtb.dataset.mt; drawMeetings(); return; }
    const mb = e.target.closest("[data-m]");
    if (mb && mt){ const k = mb.dataset.m, i = +mb.dataset.i;
      if (k === "back"){ if (mt.dirty && can && bar && !(await bar.guard())) return; const back = mt.data.assocId; mt = null; if (pid && pid === back){ location.hash = "#/orgs/associations"; ptab = "meetings"; } else drawMeetings(); }
      if (k === "save") saveMeeting();
      if (k === "print") printMeeting();
      if (k === "preview") previewMeeting();
      if (k === "pdf") pdfMeeting();
      if (k === "heads" && window.HRLetters) HRLetters.openHeads();
      if (k === "mlink" && Array.isArray(mt.data.items) && mt.data.items.length === 1){ if (!(await UI.confirm("إضافة نص «المحضر والمناقشات» السابق إلى قرارات البند الأول؟ يمكنك تعديله بعد ذلك.", { ok: "إضافة" }))) return; const it = mt.data.items[0]; it.decisions = [nz(it.decisions), nz(mt.data.minutes)].filter(Boolean).join("\n"); mt.data.minutesMoved = true; markM(); drawMeetings(); }
      if (k === "aisum") summarizeMinutes();
      if (k === "aistop" && aiBusy) aiBusy.abort();
      if (k === "mdone"){ mt.data.minutesMoved = true; markM(); drawMeetings(); }
      if (k === "more"){ const menu = mb.parentElement.querySelector(".og-moremenu"); if (menu){ menu.hidden = !menu.hidden; mb.setAttribute("aria-expanded", String(!menu.hidden)); if (!menu.hidden) menu.querySelector("button").focus(); } }
      if (k === "adddec"){ (mt.data.decisions ||= []).push({ id: uid("q"), text: "", owner: "", due: "" }); markM(); drawMeetings(); setTimeout(() => { const t = [...document.querySelectorAll('#mtView [data-d="text"]')].pop(); t && t.focus(); }, 20); }
      if (k === "rmdec"){ const d = mt.data.decisions[i]; if (d && d.taskId && !(await UI.confirm("القرار مرتبط بمهمة. حذف القرار لا يحذف المهمة. متابعة؟", { ok: "حذف القرار" }))) return; mt.data.decisions.splice(i, 1); markM(); drawMeetings(); }
      if (k === "totask") decisionToTask(i);
      if (k === "task"){ const d = mt.data.decisions[i]; if (d && d.taskId){ if (taskOf(d)) TaskDetail.open(d.taskId); else UI.toast("المهمة غير متاحة لك", "err"); } }
      if (k === "unfile"){ mt.data.file = null; markM(); drawMeetings(); }
      if (k === "del"){ if (frozen() || !mt.id) return; if (!(await UI.confirm("أرشفة الاجتماع ومحضره؟ يختفي من القوائم، ويمكن استعادته من تبويب «المؤرشفة» في ملف الجمعية. المهام التي أُنشئت من قراراته تبقى.", { ok: "أرشفة" }))) return; if (await archiveItem("meet", mt.id, true)){ mt = null; drawMeetings(); } }
    }
  });
  document.addEventListener("input", e => {
    if (!mt || !e.target.closest("#mtView")) return;
    const k = e.target.dataset.k, dk = e.target.dataset.d;
    if (k){ mt.data[k] = e.target.value; markM(); if (k === "assocId"){ delete mt.data.headId; refreshHead(); }
      if (k === "agenda"){ const dl = $("mtTopics"); if (dl) dl.innerHTML = lines(e.target.value).map(x => `<option value="${esc(x)}">`).join(""); }
      if (k === "time" || k === "endTime") endCheck();
      if (k === "type") setTimeout(() => { if (mt) drawMeetings(); }, 0); }
    if (dk){ const i = +e.target.closest(".og-dec").dataset.i; mt.data.decisions[i][dk] = e.target.value; markM(); }
  });
  document.addEventListener("change", async e => {
    const t = e.target;
    if (t.id === "mtAssoc"){ mAssoc = t.value; drawMeetings(); }
    if (t.id === "dlAssoc"){ dAssoc = t.value; drawDeadlines(); }
    if (t.id === "dlKind"){ dKind = t.value; drawDeadlines(); }
    if (t.id === "ogPolAll"){ polAll = t.checked; drawProfile(); }
    if (t.id === "mtFile" && mt){ const f = await upload(t.files[0]); if (f){ mt.data.file = f; markM(); drawMeetings(); } }
    if (t.classList.contains("og-stage")){ const a = Assocs.byId(pid), p = t.closest("tr").dataset.pol; if (a && t.value) setStage(a, p, t.value === "-" ? null : t.value); t.value = ""; }
    if (mt && t.closest("#mtView") && (t.dataset.k || t.dataset.d) && t.tagName === "SELECT"){ /* handled by input */ }
  });
  $("mtNew") && $("mtNew").addEventListener("click", () => openMeeting(null, { assocId: mAssoc }));
  // the sticky save bar (js/form-bar.js) under the meeting form
  const bar = window.FormActionBar && $("mtView") ? FormActionBar.create({
    host: $("mtView").parentElement,
    isActive: () => !!mt && can && !$("mtView").closest(".view").hidden,
    onSave: () => saveMeeting(),
    onCancel: () => { const bk = document.querySelector('#mtView [data-m="back"]'); if (bk) bk.click(); },
    onDiscard: () => { if (!mt) return; mt.dirty = false; const m = mt.id && meets.find(x => x.id === mt.id); if (m) mt.data = JSON.parse(JSON.stringify(m)); },
  }) : null;
  if (bar) bar.setVisible(false);
  if (window.MeetAtt) MeetAtt.attach({ ctx: mctx, mark: () => markM() });
  if (window.AgendaItems) AgendaItems.attach({ ctx: () => (mt && Array.isArray(mt.data.items) && /مجلس الإدارة/.test(mt.data.type || "") ? { items: mt.data.items, can } : null), mark: () => markM(), redraw: () => drawMeetings(),
    onTitles: its => { const dl = $("mtTopics"); if (dl) dl.innerHTML = its.map(x => nz(x.title)).filter(Boolean).map(x => `<option value="${esc(x)}">`).join(""); } });
  if (window.MinutesTpl) MinutesTpl.hook({ me: () => me, docFor: t => {
    const ty = (t.types || [])[0], real = meets.filter(x => !ty || x.type === ty).sort((x, y) => String(y.date || "").localeCompare(String(x.date || "")))[0];
    const m = real ? JSON.parse(JSON.stringify(real)) : { assocId: (A()[0] || {}).id || "", type: ty || "اجتماع آخر", number: "1/2026", date: today(), time: "17:00", endTime: "18:00", decisions: [], agenda: "", minutes: "" };
    return minutesDoc(m, t);
  } });
  window.addEventListener("app:minutes-tpl", () => { if (window.NasaqDoc && NasaqDoc.isOpen()) NasaqDoc.refresh(); });
  document.addEventListener("toggle", e => { const d = e.target; if (mt && d.matches && d.matches("#mtView details[data-sec]")) (mt.ui ||= {})[d.dataset.sec] = d.open; }, true);
  $("dlNew") && $("dlNew").addEventListener("click", () => editDoc(null, { assocId: dAssoc }));
  window.addEventListener("beforeunload", e => { if (mt && mt.dirty) e.preventDefault(); });

  function redraw(){ drawProfile(); drawMeetings(); drawDeadlines(); }
  function connect({ db: d, user }){
    unsubs.forEach(u => u()); unsubs = [];
    db = d; me = user ? user.email : ""; docs = []; meets = []; allDocs = []; allMeets = []; can = false; mt = null;
    if (!db){ redraw(); return; }
    db.collection("allowed").doc(me).get().then(s => {
      const p = s.exists ? s.data() : {}; admin = p.role === "admin"; can = admin || !p.sections || p.sections.includes("governance");
      if (!can){ redraw(); emit(); return; }
      unsubs.push(db.collection("assocDocs").onSnapshot(s => { allDocs = s.docs.map(x => ({ id: x.id, ...x.data() })); docs = allDocs.filter(x => !x.archived); redraw(); emit(); }, e => console.warn("assocDocs", e.code || e)));
      unsubs.push(db.collection("meetings").onSnapshot(s => { allMeets = s.docs.map(x => ({ id: x.id, ...x.data() })); meets = allMeets.filter(x => !x.archived);
        if (mt && mt.id && !mt.dirty){ const m = meets.find(x => x.id === mt.id); if (m) mt.data = JSON.parse(JSON.stringify(m)); else mt = null; }
        redraw(); emit(); }, e => console.warn("meetings", e.code || e)));
      redraw();
    }).catch(() => {});
    redraw();
  }
  window.Orgs = { deadlines, docs: () => docs.slice(), meetings: () => meets.slice(), openProfile, closeProfile: () => closeProfile(), openMeeting, profileId: () => pid, redraw: drawProfile };
  window.addEventListener("app:db", e => connect(e.detail));
  window.addEventListener("app:assocs", () => { drawProfile(); drawDeadlines(); emit(); if (mt && !mt.dirty) drawMeetings(); });
  window.addEventListener("app:heads", () => { if (mt) refreshHead(); if (window.NasaqDoc && NasaqDoc.isOpen()) NasaqDoc.refresh(); });
  document.addEventListener("click", e => { if (!e.target.closest(".og-more")) document.querySelectorAll(".og-moremenu").forEach(x => { if (!x.hidden){ x.hidden = true; const b = x.parentElement.querySelector("[data-m=more]"); if (b) b.setAttribute("aria-expanded", "false"); } }); });
  window.addEventListener("app:tasks", () => { clearTimeout(redraw._t); redraw._t = setTimeout(() => { drawProfile(); if (!mt || !mt.dirty) drawMeetings(); drawDeadlines(); }, 80); });
  window.addEventListener("app:view", e => {
    if (e.detail === "orgs/meetings") setTimeout(drawMeetings, 20);
    if (e.detail === "orgs/deadlines") setTimeout(drawDeadlines, 20);
    if (e.detail === "orgs/associations") setTimeout(drawProfile, 20);
  });
  if (window.appDb) connect({ db: window.appDb, user: window.appUser });
})();
