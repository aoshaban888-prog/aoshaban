/* سجل العمليات (window.Audit): sensitive actions leave a trace in Firestore "audit" (firestore.rules: anyone allowed adds their
   own entries with the server's time, nobody edits or removes one, only an admin reads them).
   Audit.log(action, col, docId, label, detail) — called by the pages after the action succeeded; it never blocks the action.
   The admin reads the latest entries in التمكين التقني › الإعدادات العامة › سجل العمليات.
   Entries are written by the browser that did the action: a record of what the site did, not a tamper-proof server log. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const T = s => (window.I18n && I18n.t ? I18n.t(s) : s);
  const LABEL = {
    "assoc.delete": "حذف جمعية نهائياً", "assoc.archive": "أرشفة جمعية", "assoc.restore": "استعادة جمعية من الأرشيف", "assoc.finance": "نقل البيانات المالية للجمعيات",
    "meeting.delete": "حذف اجتماع نهائياً", "meeting.archive": "أرشفة اجتماع", "meeting.restore": "استعادة اجتماع من الأرشيف", "meeting.approve": "اعتماد محضر", "meeting.unapprove": "إلغاء اعتماد محضر",
    "doc.delete": "حذف وثيقة جمعية نهائياً", "doc.archive": "أرشفة وثيقة جمعية", "doc.restore": "استعادة وثيقة من الأرشيف",
    "letter.delete": "حذف خطاب من السجل", "letter.cancel": "إلغاء خطاب صادر",
    "request.delete": "حذف طلب",
    "user.add": "إضافة مستخدم", "user.remove": "إزالة مستخدم", "user.role": "تغيير دور مستخدم", "user.perms": "تغيير صلاحيات مستخدم",
  };
  let db = null, me = "";
  window.addEventListener("app:db", e => { db = e.detail && e.detail.db; me = ((e.detail && e.detail.user && e.detail.user.email) || "").toLowerCase(); });
  function log(action, col, docId, label, detail){
    if (!db || !me || !window.firebase || !firebase.firestore || !firebase.firestore.FieldValue) return Promise.resolve(false);
    const d = { by: me, at: firebase.firestore.FieldValue.serverTimestamp(), action: String(action).slice(0, 40), col: String(col || "").slice(0, 40), docId: String(docId || "").slice(0, 120),
      label: String(label || "").slice(0, 200), detail: (typeof detail === "string" ? detail : JSON.stringify(detail || {})).slice(0, 1000) };
    return db.collection("audit").add(d).then(() => true).catch(e => { console.error("audit", e && e.code); return false; });
  }

  // the admin's view: the latest 200 entries, newest first
  async function show(){
    const box = $("auditList"); if (!box) return;
    if (!db){ box.innerHTML = `<p class="muted-text">${T("سجّل الدخول لعرض السجل")}</p>`; return; }
    box.innerHTML = `<p class="muted-text">${T("جارٍ التحميل…")}</p>`;
    try {
      const s = await db.collection("audit").orderBy("at", "desc").limit(200).get();
      const rows = s.docs.map(x => x.data());
      if (!rows.length){ box.innerHTML = `<p class="muted-text">${T("لا توجد عمليات مسجلة بعد.")}</p>`; return; }
      const when = v => { const d = v && v.toDate ? v.toDate() : new Date(v || 0); return isNaN(d) ? "—" : new Intl.DateTimeFormat((document.documentElement.lang === "en" ? "en-GB" : "ar-SA") + "-u-ca-gregory-nu-latn", { timeZone: "Asia/Riyadh", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(d); };
      box.innerHTML = `<div class="og-tw"><table class="og-t"><thead><tr><th>${T("الوقت")}</th><th>${T("العملية")}</th><th>${T("السجل")}</th><th>${T("بواسطة")}</th></tr></thead><tbody>${rows.map(r => `<tr>
        <td>${esc(when(r.at))}</td><td>${esc(T(LABEL[r.action] || r.action))}</td><td>${esc(r.label || r.docId || "—")}</td><td>${esc(r.by || "—")}</td></tr>`).join("")}</tbody></table></div>
        <p class="muted-text">${T("آخر 200 عملية. السجل للقراءة فقط، ولا يمكن تعديل أي سطر أو حذفه.")}</p>`;
    } catch (e){ console.error(e); box.innerHTML = `<p class="muted-text">${T(e && e.code === "permission-denied" ? "سجل العمليات لمدير النظام فقط." : "تعذّر تحميل السجل.")}</p>`; }
  }
  document.addEventListener("click", e => { const b = e.target.closest('button[data-atab="audit"], #auditReload'); if (b) setTimeout(show, 0); });

  window.Audit = { log, show, LABEL };
})();
