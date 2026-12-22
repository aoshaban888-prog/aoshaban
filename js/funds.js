/* تنمية الموارد المالية (funds/*): the shared core of the section, its dashboard and its charts.
   Data (Firestore, section "funds"; firestore.rules lets only the admin and the people given the section read or write it):
   - fundDonors   الجهات المانحة: one record per donor (no duplicates: the name is checked before a new one is added)
   - fundGrants   طلبات الدعم: one record per request, with its status history, payments, follow-ups and file list inside it,
                  so every figure has one source: requested / approved are fields; received is the sum of the payments
   - fundOpps     الفرص التمويلية · fundTargets المستهدفات (association + year + quarter, 0 = the whole year)
   - fundFiles    small attachments (≤ 700 KB) kept inside the protected database; bigger ones go to Cloudinary
   - fundMeta/counter  the running request number FR-YYYY-0001
   Figures follow the dates: submissions by the submission date, approvals by the approval date, money received by each
   payment's own date. Requests not decided yet never count in the acceptance rate.
   The other files of the section: js/funds-pages.js (requests, donors, opportunities, follow-ups, archive) and
   js/funds-io.js (reports, Excel export and import). They share window.FR. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const todayFmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" });
  const today = () => todayFmt.format(new Date());
  const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
  const days = d => Math.round((Date.parse(String(d).slice(0, 10) + "T12:00:00") - Date.parse(today() + "T12:00:00")) / 864e5);
  const addDays = (s, n) => { const d = new Date(s + "T12:00:00"); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
  const AR = "٠١٢٣٤٥٦٧٨٩";
  const num = v => { if (typeof v === "number") return Number.isFinite(v) ? v : 0; const s = String(v ?? "").replace(/[٠-٩]/g, d => AR.indexOf(d)).replace(/[٫,]/g, m => m === "٫" ? "." : "").replace(/[^\d.-]/g, ""); const n = parseFloat(s); return Number.isFinite(n) ? n : 0; };
  const NF = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
  const nf = n => NF.format(Math.round(n || 0));
  const CUR = { SAR: "ر.س", USD: "$", EUR: "€", AED: "د.إ", KWD: "د.ك", QAR: "ر.ق" };
  const money = (n, c) => `${nf(n)} ${CUR[c || "SAR"] || c || "ر.س"}`;
  const short = n => { const a = Math.abs(n); return a >= 1e6 ? (n / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, "") + " م" : a >= 1e3 ? (n / 1e3).toFixed(a >= 1e4 ? 0 : 1).replace(/\.0$/, "") + " ألف" : nf(n); };
  const cal = () => (window.UserPrefs && UserPrefs.get("dtCal", null)) || ((window.siteSettings || {}).calendar === "islamic" ? "islamic" : "gregory");
  const fmtD = s => !isDay(s) ? "—" : window.NasaqDatePicker ? NasaqDatePicker.format(s, cal()) : s.split("-").reverse().join("/");
  const hijriOf = s => isDay(s) && window.NasaqDatePicker ? NasaqDatePicker.format(s, "islamic") : "";
  const dateCell = s => isDay(s) ? `<time datetime="${s}" title="${esc(cal() === "islamic" ? s.split("-").reverse().join("/") : hijriOf(s))}">${esc(fmtD(s))}</time>` : "—";
  const T = s => (window.I18n && I18n.t ? I18n.t(s) : s);
  const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
  const monthLabel = ym => { const [y, m] = ym.split("-"); return `${MONTHS[+m - 1]} ${y}`; };
  const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

  /* ---------- statuses ---------- */
  const STATUS = {
    draft: ["مسودة", "#64748b"], ready: ["جاهز للرفع", "#0891b2"], submitted: ["تم الرفع", "#2563eb"], review: ["قيد الدراسة", "#7c3aed"],
    missing: ["بانتظار استكمال المتطلبات", "#d97706"], accepted: ["مقبول", "#16a34a"], partial: ["مقبول جزئياً", "#65a30d"], rejected: ["مرفوض", "#dc2626"],
    awaitPay: ["بانتظار صرف الدعم", "#0d9488"], recvPartial: ["تم استلام الدعم جزئياً", "#0e7490"], recvFull: ["تم استلام الدعم بالكامل", "#15803d"], closed: ["مغلق", "#475569"],
  };
  const ORDER = Object.keys(STATUS);
  const PRE = ["draft", "ready"], STUDY = ["submitted", "review", "missing"], WON = ["accepted", "partial", "awaitPay", "recvPartial", "recvFull"];
  const pill = s => { const [l, c] = STATUS[s] || STATUS.draft; return `<span class="fr-pill" style="--c:${c}">${esc(l)}</span>`; };
  const received = g => (g.payments || []).reduce((s, p) => s + num(p.amount), 0);
  const isWon = g => WON.includes(g.status) || (g.status === "closed" && num(g.approved) > 0);
  const isLost = g => g.status === "rejected";
  const isSubmitted = g => !PRE.includes(g.status);
  const isOpen = g => !["rejected", "recvFull", "closed"].includes(g.status);
  const remaining = g => isWon(g) ? Math.max(0, num(g.approved) - received(g)) : 0;
  const approvedDay = g => isDay(g.approvedAt) ? g.approvedAt : isDay(g.submittedAt) ? g.submittedAt : String(g.createdAt || "").slice(0, 10);
  const lastPayDay = g => (g.payments || []).map(p => p.date).filter(isDay).sort().pop() || "";
  function needsFollow(g){
    if (g.archived || !isOpen(g) || PRE.includes(g.status)) return false;
    const td = today();
    return (isDay(g.nextFollow) && g.nextFollow <= td) || (STUDY.includes(g.status) && isDay(g.expectedReply) && g.expectedReply < td) || (!isDay(g.nextFollow) && !isDay(g.lastFollow) && STUDY.includes(g.status) && isDay(g.submittedAt) && days(g.submittedAt) < -14);
  }
  const followLate = g => isDay(g.nextFollow) && g.nextFollow < today() && isOpen(g) && !g.archived;

  /* ---------- state ---------- */
  const S = { db: null, me: "", admin: false, access: false, donors: [], grants: [], opps: [], targets: [], ready: { donors: false, grants: false, opps: false, targets: false }, unsubs: [] };
  const donorBy = id => S.donors.find(d => d.id === id) || null;
  const grantBy = id => S.grants.find(g => g.id === id) || null;
  const assocs = () => window.Assocs ? Assocs.list() : [];
  const assocName = g => { const a = g && g.assocId && window.Assocs && Assocs.byId(g.assocId); return a ? a.name : (g && g.assocName) || ""; };
  const donorName = g => { const d = g && g.donorId && donorBy(g.donorId); return d ? d.name : (g && g.donorName) || ""; };
  const live = () => S.grants.filter(g => !g.archived);
  const norm = s => String(s || "").replace(/[ً-ْـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/^(ال)/, "").replace(/\s+/g, " ").trim().toLowerCase();
  const findDonor = name => { const n = norm(name); return n ? S.donors.find(d => norm(d.name) === n || (d.aliases || []).some(a => norm(a) === n)) || null : null; };
  const personName = e => window.Tasks && Tasks.personName ? Tasks.personName(e) : e;
  const people = () => { const p = window.Tasks && Tasks.people ? Tasks.people : []; return (Array.isArray(p) ? p : [...(p.values ? p.values() : [])]).map(x => typeof x === "string" ? { email: x, name: x } : { email: x.email || x.id, name: x.name || x.email || x.id }).filter(x => x.email); };

  /* ---------- filters (shared by the dashboard, the requests and the reports; saved per person) ---------- */
  const FDEF = () => ({ period: "all", year: +today().slice(0, 4), month: +today().slice(5, 7), quarter: Math.ceil(+today().slice(5, 7) / 3), from: "", to: "", assoc: "", donor: "", status: "", q: "" });
  let F = FDEF();
  try { F = { ...F, ...((window.UserPrefs && UserPrefs.get("fundsFilter", null)) || {}), q: "" }; } catch {}
  const saveF = () => { if (window.UserPrefs) UserPrefs.set("fundsFilter", { ...F, q: "" }); };
  function range(f = F){
    if (f.period === "year") return [`${f.year}-01-01`, `${f.year}-12-31`];
    if (f.period === "month"){ const m = String(f.month).padStart(2, "0"); return [`${f.year}-${m}-01`, `${f.year}-${m}-31`]; }
    if (f.period === "quarter"){ const a = (f.quarter - 1) * 3 + 1; return [`${f.year}-${String(a).padStart(2, "0")}-01`, `${f.year}-${String(a + 2).padStart(2, "0")}-31`]; }
    if (f.period === "range") return [f.from || "0000-01-01", f.to || "9999-12-31"];
    return null;
  }
  const inR = (d, r) => !r || (isDay(d) && d >= r[0] && d <= r[1]);
  // the set of requests the filters keep (the period by submission date; drafts have none, so they use the creation day)
  const subDay = g => isDay(g.submittedAt) ? g.submittedAt : String(g.createdAt || "").slice(0, 10);
  function filtered(opt = {}){
    const f = { ...F, ...opt }, r = range(f), q = norm(f.q);
    return (opt.all ? S.grants : live()).filter(g => (!f.assoc || g.assocId === f.assoc || (!g.assocId && g.assocName === f.assoc)) && (!f.donor || g.donorId === f.donor) && (!f.status || statusMatch(g, f.status))
      && (opt.noPeriod || inR(subDay(g), r)) && (!q || norm([g.no, g.project, assocName(g), donorName(g), g.field, g.donorRef, g.desc].join(" ")).includes(q)));
  }
  // status filter: a status key or a group
  const GROUPS = { won: ["مقبولة (كل المقبولة)", isWon], lost: ["مرفوضة", isLost], study: ["قيد الدراسة (كل المرفوعة غير المحسومة)", g => STUDY.includes(g.status)], follow: ["تحتاج متابعة", needsFollow], late: ["متأخرة عن موعد المتابعة", followLate], unpaid: ["معتمدة ولم يُستلم كامل مبلغها", g => remaining(g) > 0], open: ["المفتوحة", isOpen] };
  const statusMatch = (g, s) => GROUPS[s] ? GROUPS[s][1](g) : g.status === s;
  function filterBar(id, o = {}){
    const yrs = [...new Set([+today().slice(0, 4), ...S.grants.map(g => +subDay(g).slice(0, 4)).filter(y => y > 1990)])].sort((a, b) => b - a);
    const opt = (v, l, cur) => `<option value="${esc(v)}"${String(v) === String(cur) ? " selected" : ""}>${esc(l)}</option>`;
    const r = range();
    return `<div class="fr-fbar" id="${id}" role="search">
      ${o.search === false ? "" : `<div class="rq-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input class="input" data-ff="q" type="search" value="${esc(F.q)}" placeholder="ابحث برقم الطلب أو المشروع أو الجمعية أو الجهة" aria-label="بحث في طلبات الدعم"></div>`}
      <select class="select" data-ff="period" aria-label="الفترة">${[["all", "جميع الفترات"], ["year", "السنة"], ["quarter", "الربع السنوي"], ["month", "الشهر"], ["range", "نطاق مخصص"]].map(([v, l]) => opt(v, l, F.period)).join("")}</select>
      ${["year", "quarter", "month"].includes(F.period) ? `<select class="select" data-ff="year" aria-label="السنة">${yrs.map(y => opt(y, y, F.year)).join("")}</select>` : ""}
      ${F.period === "quarter" ? `<select class="select" data-ff="quarter" aria-label="الربع">${[1, 2, 3, 4].map(q => opt(q, "الربع " + ["الأول", "الثاني", "الثالث", "الرابع"][q - 1], F.quarter)).join("")}</select>` : ""}
      ${F.period === "month" ? `<select class="select" data-ff="month" aria-label="الشهر">${MONTHS.map((m, i) => opt(i + 1, m, F.month)).join("")}</select>` : ""}
      ${F.period === "range" ? `<label class="fr-fl"><span>من</span><input class="input" type="date" data-ff="from" value="${esc(F.from)}"></label><label class="fr-fl"><span>إلى</span><input class="input" type="date" data-ff="to" value="${esc(F.to)}"></label>` : ""}
      <select class="select" data-ff="assoc" aria-label="الجمعية">${opt("", "كل الجمعيات", F.assoc)}${assocs().map(a => opt(a.id, a.name, F.assoc)).join("")}</select>
      <select class="select" data-ff="donor" aria-label="الجهة المانحة">${opt("", "كل الجهات المانحة", F.donor)}${S.donors.slice().sort((a, b) => a.name.localeCompare(b.name, "ar")).map(d => opt(d.id, d.name, F.donor)).join("")}</select>
      ${o.status === false ? "" : `<select class="select" data-ff="status" aria-label="حالة الطلب">${opt("", "كل الحالات", F.status)}<optgroup label="مجموعات">${Object.entries(GROUPS).map(([k, [l]]) => opt(k, l, F.status)).join("")}</optgroup><optgroup label="الحالة">${ORDER.map(k => opt(k, STATUS[k][0], F.status)).join("")}</optgroup></select>`}
      ${F.period !== "all" || F.assoc || F.donor || F.status || F.q ? '<button type="button" class="btn small ghost" data-ff-reset>مسح التصفية</button>' : ""}
      ${r && F.period !== "range" ? `<span class="fr-frange muted-text">${fmtD(r[0])} – ${fmtD(r[1].replace(/-31$/, "-" + new Date(+r[1].slice(0, 4), +r[1].slice(5, 7), 0).getDate()))}</span>` : ""}
    </div>`;
  }
  const onFilter = [];
  document.addEventListener("change", e => {
    const t = e.target.closest && e.target.closest("[data-ff]"); if (!t || t.dataset.ff === "q") return;
    const k = t.dataset.ff; F[k] = ["year", "month", "quarter"].includes(k) ? +t.value : t.value; saveF(); onFilter.forEach(fn => fn());
  });
  document.addEventListener("input", e => {
    const t = e.target.closest && e.target.closest('[data-ff="q"]'); if (!t) return;
    F.q = t.value; clearTimeout(onFilter._t);
    onFilter._t = setTimeout(() => { const id = t.closest(".fr-fbar").id, pos = t.selectionStart; onFilter.forEach(fn => fn()); const n = document.querySelector(`#${id} [data-ff="q"]`); if (n){ n.focus(); n.setSelectionRange(pos, pos); } }, 220);
  });
  document.addEventListener("click", e => { if (e.target.closest("[data-ff-reset]")){ F = FDEF(); saveF(); onFilter.forEach(fn => fn()); } });

  /* ---------- figures ---------- */
  function figures(base, r){
    // base: requests kept by association / donor / status; r: the period (null = all)
    const sub = base.filter(g => isSubmitted(g) && inR(subDay(g), r));
    const won = base.filter(g => isWon(g) && inR(approvedDay(g), r)), lost = base.filter(g => isLost(g) && inR(isDay(g.rejectedAt) ? g.rejectedAt : subDay(g), r));
    const pays = base.flatMap(g => (g.payments || []).filter(p => inR(p.date, r)).map(p => ({ g, amount: num(p.amount), date: p.date })));
    const study = base.filter(g => STUDY.includes(g.status) && inR(subDay(g), r));
    return {
      donors: S.donors.filter(d => !d.archived).length,
      submitted: sub.length, requested: sub.reduce((s, g) => s + num(g.requested), 0),
      assocs: new Set(won.map(g => g.assocId || g.assocName).filter(Boolean)).size,
      approved: won.reduce((s, g) => s + num(g.approved), 0), received: pays.reduce((s, p) => s + p.amount, 0),
      remaining: base.filter(g => isWon(g) && inR(approvedDay(g), r)).reduce((s, g) => s + remaining(g), 0),
      won: won.length, lost: lost.length, study: study.length, follow: base.filter(needsFollow).length,
      rate: won.length + lost.length ? Math.round(won.length / (won.length + lost.length) * 100) : null, sub, wonL: won, lostL: lost, pays,
    };
  }
  // per month: submissions by submission date, approvals by approval date, money by payment date
  function monthly(base, r){
    const m = new Map(), get = k => { if (!m.has(k)) m.set(k, { ym: k, n: 0, requested: 0, approved: 0, received: 0, won: 0, lost: 0, follow: 0 }); return m.get(k); };
    base.forEach(g => {
      if (isSubmitted(g) && isDay(subDay(g)) && inR(subDay(g), r)){ const o = get(subDay(g).slice(0, 7)); o.n++; o.requested += num(g.requested); if (needsFollow(g)) o.follow++; }
      if (isWon(g) && isDay(approvedDay(g)) && inR(approvedDay(g), r)){ const o = get(approvedDay(g).slice(0, 7)); o.won++; o.approved += num(g.approved); }
      if (isLost(g)){ const d = isDay(g.rejectedAt) ? g.rejectedAt : subDay(g); if (isDay(d) && inR(d, r)) get(d.slice(0, 7)).lost++; }
      (g.payments || []).forEach(p => { if (isDay(p.date) && inR(p.date, r)) get(p.date.slice(0, 7)).received += num(p.amount); });
    });
    return [...m.values()].sort((a, b) => b.ym.localeCompare(a.ym));
  }

  /* ---------- writing ---------- */
  const now = () => new Date().toISOString();
  async function nextNo(){
    const y = +today().slice(0, 4), ref = S.db.collection("fundMeta").doc("counter");
    const n = await S.db.runTransaction(async tx => { const s = await tx.get(ref), d = s.exists ? s.data() : null; const last = d && d.year === y ? d.last + 1 : 1; tx.set(ref, { year: y, last }); return last; });
    return `FR-${y}-${String(n).padStart(4, "0")}`;
  }
  const audit = (a, id, label, detail) => window.Audit && Audit.log(a, "fundGrants", id, label, detail);
  // status changes always go to the history (who, when, from, to, note)
  function withStatus(prev, next, note){
    const h = (prev && prev.history) || [];
    if (prev && prev.status === next.status) return h;
    return [...h, { from: prev ? prev.status || "" : "", to: next.status, at: now(), by: S.me, note: String(note || "").slice(0, 500) }].slice(-300);
  }
  function autoStatus(g){
    // money received moves an approved request along by itself (never back, never out of «مغلق»)
    if (!WON.includes(g.status) || !num(g.approved)) return g.status;
    const r = received(g);
    if (r >= num(g.approved) - 0.5) return "recvFull";
    if (r > 0) return "recvPartial";
    return g.status;
  }
  async function saveGrant(id, patch, note){
    const prev = id ? grantBy(id) : null, next = { ...(prev || {}), ...patch };
    const st = autoStatus(next); if (st !== next.status){ next.status = st; patch.status = st; note = (note ? note + " · " : "") + "تلقائياً بعد تسجيل الدفعات"; }
    if (next.status === "rejected" && !isDay(next.rejectedAt)){ patch.rejectedAt = today(); }
    if (WON.includes(next.status) && !isDay(next.approvedAt) && num(next.approved) > 0){ patch.approvedAt = today(); }
    const out = { ...patch, history: withStatus(prev, next, note), updatedAt: now(), updatedBy: S.me };
    if (prev){ await S.db.collection("fundGrants").doc(id).set(out, { merge: true }); if (prev.status !== next.status) audit("fund.status", id, next.no || next.project, `${STATUS[prev.status] ? STATUS[prev.status][0] : prev.status} ← ${STATUS[next.status][0]}`); return id; }
    const no = patch.no || await nextNo();
    const ref = await S.db.collection("fundGrants").add({ currency: "SAR", payments: [], followups: [], files: [], archived: false, ...out, no, createdBy: S.me, createdAt: now() });
    audit("fund.create", ref.id, no + " · " + (patch.project || ""), ""); return ref.id;
  }
  async function saveDonor(id, patch){
    if (id){ await S.db.collection("fundDonors").doc(id).set({ ...patch, updatedAt: now(), updatedBy: S.me }, { merge: true }); return id; }
    const ref = await S.db.collection("fundDonors").add({ files: [], archived: false, ...patch, createdBy: S.me, createdAt: now(), updatedAt: now() }); return ref.id;
  }

  /* ---------- files: small ones in the protected database, bigger ones in Cloudinary when it is set ---------- */
  const SMALL = 700 * 1024;
  const OK_TYPES = /\.(pdf|docx?|xlsx?|csv|pptx?|png|jpe?g|gif|webp|heic|txt)$/i;
  async function storeFile(file, link){
    if (!OK_TYPES.test(file.name)) throw new Error("type");
    if (file.size <= SMALL){
      const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1] || ""); r.onerror = rej; r.readAsDataURL(file); });
      const ref = await S.db.collection("fundFiles").add({ ...link, name: file.name.slice(0, 200), type: file.type || "", size: file.size, data, by: S.me, at: now() });
      return { fileId: ref.id };
    }
    if (window.Cloud && Cloud.ready()){ const u = await Cloud.upload(file, { folder: "funds" }); return { url: u.url }; }
    throw new Error("big");
  }
  async function fileBlob(f){
    if (f.url) return null;
    const s = await S.db.collection("fundFiles").doc(f.fileId).get(); if (!s.exists) throw new Error("gone");
    const d = s.data(), bin = atob(d.data || ""), b = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return new Blob([b], { type: d.type || f.type || "application/octet-stream" });
  }
  async function openFile(f, download){
    try {
      if (f.url){ window.open(f.url, "_blank", "noopener"); return; }
      const bl = await fileBlob(f), u = URL.createObjectURL(bl);
      if (download || !/^(application\/pdf|image\/|text\/plain)/.test(bl.type)){ const a = document.createElement("a"); a.href = u; a.download = f.name || "file"; document.body.append(a); a.click(); a.remove(); }
      else window.open(u, "_blank", "noopener");
      setTimeout(() => URL.revokeObjectURL(u), 60000);
    } catch { UI.toast("تعذّر فتح الملف", "err"); }
  }
  const dropFile = f => f.fileId ? S.db.collection("fundFiles").doc(f.fileId).delete().catch(() => {}) : Promise.resolve();
  const fileErr = e => e && e.message === "type" ? "صيغة الملف غير مدعومة. المسموح: PDF وWord وExcel والصور." : e && e.message === "big" ? "الملف أكبر من 700 ك.ب. فعّل Cloudinary من «التمكين التقني › الربط» لرفع الملفات الكبيرة، أو صغّر الملف." : "تعذّر رفع الملف";

  /* ---------- calendar (the unified calendar, and Google Calendar through it) ---------- */
  function events(){
    if (!S.access) return [];
    const out = [];
    live().filter(isOpen).forEach(g => {
      const t = `${g.project || "طلب دعم"} · ${donorName(g)}`;
      if (isDay(g.nextFollow)) out.push({ key: "frf:" + g.id, date: g.nextFollow, title: "متابعة طلب دعم: " + t, kind: "fund", kindLabel: "متابعة طلب دعم", color: "#0d9488", assoc: assocName(g), href: "#/funds/requests?g=" + g.id });
      if (isDay(g.expectedReply) && STUDY.includes(g.status)) out.push({ key: "frr:" + g.id, date: g.expectedReply, title: "الرد المتوقع: " + t, kind: "fund", kindLabel: "رد متوقع على طلب دعم", color: "#0d9488", assoc: assocName(g), href: "#/funds/requests?g=" + g.id });
    });
    S.opps.filter(o => !o.archived && o.status !== "closed" && isDay(o.deadline)).forEach(o => out.push({ key: "fro:" + o.id, date: o.deadline, title: "إغلاق التقديم: " + o.name, kind: "fund", kindLabel: "فرصة تمويلية", color: "#0d9488", href: "#/funds/opportunities" }));
    return out;
  }

  /* ---------- charts (plain SVG and HTML; a click opens the matching requests) ---------- */
  const PAL = ["var(--a1)", "#0d9488", "#2563eb", "#d97706", "#db2777", "#65a30d", "#0891b2", "#9333ea", "#dc2626", "#475569"];
  function donut(items, center){
    const tot = items.reduce((s, x) => s + x.v, 0); if (!tot) return '<p class="fr-nodata">لا توجد بيانات في هذه الفترة.</p>';
    let a = 0; const R = 54, C = 2 * Math.PI * R;
    const arcs = items.filter(x => x.v).map(x => { const l = x.v / tot * C, s = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${x.c}" stroke-width="22" stroke-dasharray="${l} ${C - l}" stroke-dashoffset="${-a}" data-go='${esc(JSON.stringify(x.go || {}))}' tabindex="0" role="button"><title>${esc(x.l)}: ${nf(x.v)}</title></circle>`; a += l; return s; }).join("");
    return `<div class="fr-donut"><svg viewBox="0 0 140 140" role="img" aria-label="${esc(center || "")}"><g transform="rotate(-90 70 70)">${arcs}</g><text x="70" y="66" text-anchor="middle" class="fr-dn">${nf(tot)}</text><text x="70" y="86" text-anchor="middle" class="fr-dl">${esc(center || "")}</text></svg>
      <ul class="fr-legend">${items.filter(x => x.v).map(x => `<li><button type="button" data-go='${esc(JSON.stringify(x.go || {}))}'><i style="background:${x.c}"></i>${esc(x.l)}<b>${nf(x.v)}</b></button></li>`).join("")}</ul></div>`;
  }
  function hbars(items, fmt = short){
    const max = Math.max(0, ...items.map(x => Math.max(x.v, x.v2 || 0, x.v3 || 0))); if (!max) return '<p class="fr-nodata">لا توجد بيانات في هذه الفترة.</p>';
    return `<ul class="fr-hbars">${items.map(x => `<li><button type="button" data-go='${esc(JSON.stringify(x.go || {}))}' title="${esc(x.l)}"><span class="fr-hl">${esc(x.l)}</span>
      <span class="fr-ht">${[["v", "var(--a2)", x.t1], ["v2", "var(--a1)", x.t2], ["v3", "#0d9488", x.t3]].filter(([k]) => x[k] != null).map(([k, c, t]) => `<i style="width:${Math.max(1.5, x[k] / max * 100)}%;background:${c}" title="${esc((t || "") + " " + nf(x[k]))}"></i>`).join("")}</span><b>${fmt(x.v)}${x.v2 != null ? ` / ${fmt(x.v2)}` : ""}${x.v3 != null ? ` / ${fmt(x.v3)}` : ""}</b></button></li>`).join("")}</ul>`;
  }
  function colBars(cols, series){
    const max = Math.max(0, ...cols.flatMap(c => series.map(s => c[s.k]))); if (!max) return '<p class="fr-nodata">لا توجد بيانات في هذه الفترة.</p>';
    return `<div class="fr-cols" style="--n:${cols.length}">${cols.map(c => `<button type="button" class="fr-col" data-go='${esc(JSON.stringify(c.go || {}))}' title="${esc(c.l)}">
      <span class="fr-cb">${series.map(s => `<i style="height:${c[s.k] / max * 100}%;background:${s.c}" title="${esc(s.l)}: ${nf(c[s.k])}"></i>`).join("")}</span><small>${esc(c.s || c.l)}</small></button>`).join("")}</div>
      <p class="fr-keys">${series.map(s => `<span><i style="background:${s.c}"></i>${esc(s.l)}</span>`).join("")}</p>`;
  }
  function lineChart(pts, series){
    const max = Math.max(0, ...pts.flatMap(p => series.map(s => p[s.k]))); if (!max) return '<p class="fr-nodata">لا توجد بيانات في هذه الفترة.</p>';
    const W = 600, H = 180, x = i => 24 + i * (W - 48) / Math.max(1, pts.length - 1), y = v => H - 22 - v / max * (H - 40);
    return `<svg class="fr-line" viewBox="0 0 ${W} ${H}" role="img" aria-label="تطور الأداء التمويلي">${[0, .5, 1].map(f => `<line x1="20" x2="${W - 20}" y1="${y(max * f)}" y2="${y(max * f)}" class="fr-grid"/><text x="${W - 18}" y="${y(max * f) + 4}" class="fr-ax">${short(max * f)}</text>`).join("")}
      ${series.map(s => `<polyline fill="none" stroke="${s.c}" stroke-width="2.5" stroke-linejoin="round" points="${pts.map((p, i) => `${x(i)},${y(p[s.k])}`).join(" ")}"/>${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p[s.k])}" r="3.5" fill="${s.c}" data-go='${esc(JSON.stringify(p.go || {}))}'><title>${esc(p.l)} · ${esc(s.l)}: ${nf(p[s.k])}</title></circle>`).join("")}`).join("")}
      ${pts.map((p, i) => `<text x="${x(i)}" y="${H - 4}" text-anchor="middle" class="fr-ax">${esc(p.s)}</text>`).join("")}</svg>
      <p class="fr-keys">${series.map(s => `<span><i style="background:${s.c}"></i>${esc(s.l)}</span>`).join("")}</p>`;
  }

  /* ---------- the dashboard ---------- */
  const CHARTS = {
    status: "توزيع طلبات الدعم حسب الحالة", monthly: "المطلوب والمعتمد والمستلم شهرياً", assocs: "توزيع الدعم حسب الجمعيات", donors: "توزيع الدعم حسب الجهات المانحة",
    trend: "تطور الأداء التمويلي خلال العام", reasons: "أبرز أسباب رفض طلبات الدعم", targets: "المستهدف المالي مقابل المحقق",
  };
  const CDEF = ["status", "monthly", "assocs", "donors"];
  const chartsOn = () => { const c = window.UserPrefs ? UserPrefs.get("fundsCharts", null) : null; return Array.isArray(c) ? c.filter(k => CHARTS[k]) : CDEF; };
  function chart(k, base, r){
    if (k === "status"){
      const by = {}; base.forEach(g => { if (inR(subDay(g), r)) by[g.status] = (by[g.status] || 0) + 1; });
      return donut(ORDER.map(s => ({ l: STATUS[s][0], v: by[s] || 0, c: STATUS[s][1], go: { status: s } })), "طلب");
    }
    if (k === "monthly"){
      const y = F.period === "all" ? +today().slice(0, 4) : +(r ? r[0] : today()).slice(0, 4);
      const rr = r || [`${y}-01-01`, `${y}-12-31`], ms = monthly(base, rr).reverse();
      const all = []; let d = rr[0].slice(0, 7); const end = (rr[1] > today() ? today() : rr[1]).slice(0, 7);
      for (let i = 0; i < 36 && d <= end; i++){ all.push(ms.find(x => x.ym === d) || { ym: d, requested: 0, approved: 0, received: 0 }); const [yy, mm] = d.split("-").map(Number); d = mm === 12 ? `${yy + 1}-01` : `${yy}-${String(mm + 1).padStart(2, "0")}`; }
      return colBars(all.slice(-12).map(m => ({ l: monthLabel(m.ym), s: MONTHS[+m.ym.slice(5) - 1].slice(0, 3), requested: m.requested, approved: m.approved, received: m.received, go: { period: "month", year: +m.ym.slice(0, 4), month: +m.ym.slice(5) } })),
        [{ k: "requested", l: "المطلوب", c: "var(--a2)" }, { k: "approved", l: "المعتمد", c: "var(--a1)" }, { k: "received", l: "المستلم", c: "#0d9488" }]);
    }
    if (k === "assocs" || k === "donors"){
      const m = new Map(), key = g => k === "assocs" ? (g.assocId || g.assocName || "—") : (g.donorId || "—");
      base.forEach(g => { const o = m.get(key(g)) || { g, req: 0, app: 0, rec: 0 }; if (isSubmitted(g) && inR(subDay(g), r)) o.req += num(g.requested); if (isWon(g) && inR(approvedDay(g), r)) o.app += num(g.approved); (g.payments || []).forEach(p => { if (inR(p.date, r)) o.rec += num(p.amount); }); m.set(key(g), o); });
      const list = [...m.entries()].filter(([, o]) => o.req || o.app || o.rec).sort((a, b) => b[1].app - a[1].app || b[1].req - a[1].req).slice(0, 8);
      return hbars(list.map(([id, o]) => ({ l: (k === "assocs" ? assocName(o.g) : donorName(o.g)) || "—", v: o.req, v2: o.app, v3: o.rec, t1: "المطلوب", t2: "المعتمد", t3: "المستلم", go: k === "assocs" ? { assoc: o.g.assocId || "" } : { donor: id } })))
        + '<p class="fr-keys"><span><i style="background:var(--a2)"></i>المطلوب</span><span><i style="background:var(--a1)"></i>المعتمد</span><span><i style="background:#0d9488"></i>المستلم</span></p>';
    }
    if (k === "trend"){
      const y = r ? +r[0].slice(0, 4) : +today().slice(0, 4), ms = monthly(base, [`${y}-01-01`, `${y}-12-31`]);
      let a = 0, b = 0, c = 0; const pts = MONTHS.map((l, i) => { const ym = `${y}-${String(i + 1).padStart(2, "0")}`, m = ms.find(x => x.ym === ym) || {}; a += m.requested || 0; b += m.approved || 0; c += m.received || 0; return { l: `${l} ${y}`, s: l.slice(0, 3), req: a, app: b, rec: c, go: { period: "month", year: y, month: i + 1 } }; }).filter((p, i) => `${y}-${String(i + 1).padStart(2, "0")}` <= today().slice(0, 7) || y < +today().slice(0, 4));
      return `<p class="muted-text fr-cnote">تراكمي خلال عام ${y}</p>` + lineChart(pts, [{ k: "req", l: "المطلوب", c: "var(--a2)" }, { k: "app", l: "المعتمد", c: "var(--a1)" }, { k: "rec", l: "المستلم", c: "#0d9488" }]);
    }
    if (k === "reasons"){
      const m = new Map(); base.filter(g => isLost(g) && inR(isDay(g.rejectedAt) ? g.rejectedAt : subDay(g), r)).forEach(g => { const k2 = String(g.rejectReason || "غير محدد").trim() || "غير محدد"; m.set(k2, (m.get(k2) || 0) + 1); });
      return hbars([...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([l, v]) => ({ l, v, go: { status: "rejected", q: l === "غير محدد" ? "" : l } })), nf);
    }
    if (k === "targets") return targetsBlock(true);
    return "";
  }
  // المستهدفات: per association, for the year (or the quarter) of the filter
  function targetRows(){
    const y = ["year", "quarter", "month"].includes(F.period) ? F.year : +today().slice(0, 4), q = F.period === "quarter" ? F.quarter : 0;
    const rr = q ? [`${y}-${String((q - 1) * 3 + 1).padStart(2, "0")}-01`, `${y}-${String(q * 3).padStart(2, "0")}-31`] : [`${y}-01-01`, `${y}-12-31`];
    const ts = S.targets.filter(t => t.year === y && (q ? t.quarter === q || t.quarter === 0 : t.quarter === 0) && (!F.assoc || t.assocId === F.assoc));
    const byA = new Map(); ts.forEach(t => { const cur = byA.get(t.assocId); if (!cur || (q && t.quarter === q)) byA.set(t.assocId, t); });
    return { y, q, rows: [...byA.values()].map(t => {
      const gs = S.grants.filter(g => g.assocId === t.assocId), app = gs.filter(g => isWon(g) && inR(approvedDay(g), rr)).reduce((s, g) => s + num(g.approved), 0);
      const rec = gs.reduce((s, g) => s + (g.payments || []).filter(p => inR(p.date, rr)).reduce((a, p) => a + num(p.amount), 0), 0);
      const amount = q && t.quarter === 0 ? num(t.amount) / 4 : num(t.amount);
      return { t, name: (window.Assocs && Assocs.byId(t.assocId) || {}).name || t.assocName || "—", amount, app, rec, pctA: amount ? Math.round(app / amount * 100) : 0, pctR: amount ? Math.round(rec / amount * 100) : 0, left: Math.max(0, amount - rec) };
    }).sort((a, b) => b.amount - a.amount) };
  }
  function targetsBlock(compact){
    const { y, q, rows } = targetRows();
    if (!rows.length) return `<p class="fr-nodata">لا توجد مستهدفات لعام ${y}${q ? " (الربع " + q + ")" : ""}.${compact ? "" : " حدّدها من زر «تحديد المستهدفات»."}</p>`;
    return `<div class="fr-tgts">${rows.map(x => `<div class="fr-tgt"><div class="fr-tgh"><b>${esc(x.name)}</b><span>المستهدف ${money(x.amount)}</span></div>
      <div class="fr-prog" title="المعتمد ${x.pctA}% · المستلم ${x.pctR}%"><i class="a" style="width:${Math.min(100, x.pctA)}%"></i><i class="r" style="width:${Math.min(100, x.pctR)}%"></i></div>
      <div class="fr-tgm"><span><i class="a"></i>المعتمد ${money(x.app)} (${x.pctA}%)</span><span><i class="r"></i>المستلم فعلياً ${money(x.rec)} (${x.pctR}%)</span><span>المتبقي لتحقيق المستهدف ${money(x.left)}</span></div></div>`).join("")}</div>`;
  }
  function kpi(v, l, go, cls = "", small = ""){ return `<button type="button" class="fr-kpi ${cls}" data-go='${esc(JSON.stringify(go || {}))}'><b>${v}</b><span>${esc(l)}</span>${small ? `<small>${small}</small>` : ""}</button>`; }
  function drawDash(box){
    const base = filtered({ noPeriod: true, q: "" }), r = range(), f = figures(base, r);
    box.innerHTML = `${filterBar("frDashF", { search: false })}
      <div class="fr-kpis">
        ${kpi(nf(f.donors), "إجمالي الجهات المانحة", { page: "donors" })}
        ${kpi(nf(f.submitted), "طلبات الدعم المرفوعة", { status: "" })}
        ${kpi(nf(f.assocs), "الجمعيات المستفيدة", { status: "won" })}
        ${kpi(short(f.requested), "إجمالي الدعم المطلوب", { status: "" }, "", "ر.س")}
        ${kpi(short(f.approved), "إجمالي الدعم المعتمد", { status: "won" }, "ok", "ر.س")}
        ${kpi(short(f.received), "المستلم فعلياً", { status: "won" }, "ok", "ر.س")}
        ${kpi(short(f.remaining), "المتبقي غير المستلم", { status: "unpaid" }, f.remaining ? "warn" : "", "ر.س")}
        ${kpi(nf(f.won), "طلبات مقبولة", { status: "won" }, "ok")}
        ${kpi(nf(f.lost), "طلبات مرفوضة", { status: "lost" }, f.lost ? "bad" : "")}
        ${kpi(nf(f.study), "قيد الدراسة", { status: "study" })}
        ${kpi(nf(f.follow), "تحتاج متابعة", { status: "follow" }, f.follow ? "warn" : "")}
        ${kpi(f.rate == null ? "—" : f.rate + "%", "نسبة القبول", { status: "won" }, "", f.rate == null ? "لا توجد طلبات محسومة" : `من ${f.won + f.lost} طلباً محسوماً`)}
      </div>
      <div class="fr-dhead"><h2>الرسوم البيانية</h2><button type="button" class="btn small" data-fa="charts">تخصيص لوحة التحكم</button></div>
      <div class="fr-charts">${chartsOn().map(k => `<section class="card fr-chart ${k === "trend" ? "wide" : ""}"><h3>${esc(CHARTS[k])}</h3>${chart(k, base, r)}</section>`).join("") || '<p class="ig-empty">أخفيت كل الرسوم. أظهرها من «تخصيص لوحة التحكم».</p>'}</div>
      <section class="card fr-sec"><div class="card-h"><h2>المستهدفات المالية</h2><button type="button" class="btn small" data-fa="targets">تحديد المستهدفات</button></div>${targetsBlock(false)}</section>
      ${S.grants.length ? "" : '<p class="ig-empty">لا توجد طلبات دعم بعد. ابدأ بإضافة الجهات المانحة ثم «إضافة طلب دعم»، أو استورد ملف الإكسل الحالي من صفحة طلبات الدعم.</p>'}`;
  }
  async function customize(){
    const on = new Set(chartsOn());
    const back = document.createElement("div"); back.className = "ui-scrim";
    const box = document.createElement("div"); box.className = "ui-dialog og-dlg"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    box.innerHTML = `<h2>تخصيص لوحة التحكم</h2><p class="muted-text">اختر الرسوم التي تظهر في لوحتك. يُحفظ اختيارك لحسابك.</p><div class="fr-chk">${Object.entries(CHARTS).map(([k, l]) => `<label class="s-check"><input type="checkbox" value="${k}"${on.has(k) ? " checked" : ""}> ${esc(l)}</label>`).join("")}</div>
      <div class="ui-actions"><button class="btn primary" type="button" data-r="ok">حفظ</button><button class="btn" type="button" data-r="def">الافتراضي</button><button class="btn ghost" type="button" data-r="no">إلغاء</button></div>`;
    document.body.append(back, box);
    const close = () => { back.remove(); box.remove(); };
    back.addEventListener("click", close);
    box.addEventListener("click", e => { const b = e.target.closest("[data-r]"); if (!b) return;
      if (b.dataset.r === "ok") UserPrefs.set("fundsCharts", [...box.querySelectorAll("input:checked")].map(i => i.value));
      if (b.dataset.r === "def") UserPrefs.set("fundsCharts", CDEF);
      close(); draw(); });
  }
  async function editTargets(){
    const y0 = ["year", "quarter", "month"].includes(F.period) ? F.year : +today().slice(0, 4);
    const back = document.createElement("div"); back.className = "ui-scrim";
    const box = document.createElement("div"); box.className = "ui-dialog og-dlg wide"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    const paint = y => {
      const val = (a, q) => { const t = S.targets.find(x => x.assocId === a && x.year === y && x.quarter === q); return t ? num(t.amount) : ""; };
      box.innerHTML = `<h2>المستهدفات المالية</h2><p class="muted-text">مستهدف سنوي لكل جمعية، ويمكن تحديد مستهدف لكل ربع. اترك الخانة فارغة لإزالة المستهدف.</p>
        <label class="ig-f fr-ty"><span>السنة</span><select class="select" data-ty>${[y - 2, y - 1, y, y + 1, y + 2].map(v => `<option${v === y ? " selected" : ""}>${v}</option>`).join("")}</select></label>
        <div class="og-tw"><table class="og-t fr-tt"><thead><tr><th>الجمعية</th><th>السنوي (ر.س)</th><th>الربع 1</th><th>الربع 2</th><th>الربع 3</th><th>الربع 4</th></tr></thead><tbody>
        ${assocs().map(a => `<tr data-a="${esc(a.id)}"><td><b>${esc(a.name)}</b></td>${[0, 1, 2, 3, 4].map(q => `<td><input class="input" inputmode="decimal" data-q="${q}" value="${esc(val(a.id, q))}" aria-label="${esc(a.name)} ${q ? "الربع " + q : "السنوي"}"></td>`).join("")}</tr>`).join("") || '<tr><td colspan="6">لا توجد جمعيات مسجلة في «إدارة الجمعيات».</td></tr>'}</tbody></table></div>
        <div class="ui-actions"><button class="btn primary" type="button" data-r="ok">حفظ المستهدفات</button><button class="btn ghost" type="button" data-r="no">إغلاق</button></div>`;
      box.dataset.y = y;
    };
    paint(y0); document.body.append(back, box);
    const close = () => { back.remove(); box.remove(); };
    back.addEventListener("click", close);
    box.addEventListener("change", e => { if (e.target.matches("[data-ty]")) paint(+e.target.value); });
    box.addEventListener("click", async e => { const b = e.target.closest("[data-r]"); if (!b) return; if (b.dataset.r === "no"){ close(); return; }
      const y = +box.dataset.y, ops = [];
      box.querySelectorAll("tr[data-a]").forEach(tr => tr.querySelectorAll("[data-q]").forEach(inp => {
        const a = tr.dataset.a, q = +inp.dataset.q, id = `${a}_${y}_${q}`, ex = S.targets.find(x => x.id === id), v = num(inp.value);
        if (String(inp.value).trim() && v > 0){ if (!ex || num(ex.amount) !== v) ops.push(S.db.collection("fundTargets").doc(id).set({ assocId: a, assocName: (Assocs.byId(a) || {}).name || "", year: y, quarter: q, amount: v, by: S.me, at: now() })); }
        else if (ex) ops.push(S.db.collection("fundTargets").doc(id).delete());
      }));
      b.disabled = true;
      try { await Promise.all(ops); UI.toast(ops.length ? "حُفظت المستهدفات" : "لا تغييرات"); close(); } catch (er){ console.error(er); UI.toast("تعذّر الحفظ", "err"); b.disabled = false; }
    });
  }

  /* ---------- the section's pages ---------- */
  const PAGES = {
    dashboard: ["لوحة التحكم", "مؤشرات تنمية الموارد المالية من البيانات المسجلة مباشرة: الطلبات والمبالغ المطلوبة والمعتمدة والمستلمة فعلياً."],
    donors: ["الجهات المانحة", "قاعدة بيانات الجهات المانحة، مع سجل كل المشاريع المرفوعة لكل جهة وإجمالي ما طُلب منها واعتُمد واستُلم."],
    requests: ["طلبات الدعم", "كل طلبات دعم المشاريع المقدمة من الجمعيات: الحالة والمبالغ والدفعات والمرفقات والمتابعات."],
    opportunities: ["الفرص التمويلية", "الفرص قبل رفع المشاريع: مواعيد التقديم والمتبقي على الإغلاق، وتحويل الفرصة إلى طلب دعم."],
    followups: ["المتابعة والتذكيرات", "الطلبات التي حان موعد متابعتها أو تأخرت، مع سجل التواصل لكل طلب."],
    archive: ["أرشيف المشاريع", "الطلبات المغلقة والمستلمة بالكامل والمرفوضة، والطلبات المنقولة إلى الأرشيف."],
    reports: ["التقارير والإحصائيات", "تقارير جاهزة تُصدَّر إلى Excel أو PDF، لجميع البيانات أو للبيانات بعد التصفية."],
  };
  const PG = {}; // other files add their pages here: PG.requests = box => …
  const cur = () => { const r = location.hash.replace(/^#\/?/, "").split("?")[0]; return r.startsWith("funds/") ? r.slice(6) : ""; };
  const qs = () => new URLSearchParams(location.hash.split("?")[1] || "");
  function draw(){
    const p = cur(); if (!p || !PAGES[p]) return;
    const box = $("frView"); if (!box) return;
    $("frTitle").textContent = T(PAGES[p][0]); $("frSubh").textContent = T(PAGES[p][1]);
    const acts = $("frActs"); acts.innerHTML = "";
    if (!S.db){ box.innerHTML = '<p class="muted-text">سجّل الدخول لعرض هذا القسم</p>'; return; }
    if (!S.access){ box.innerHTML = '<p class="ig-empty">لا تملك صلاحية قسم تنمية الموارد المالية. يمنحها مدير النظام من «صلاحيات المستخدمين».</p>'; return; }
    if (!S.ready.grants || !S.ready.donors){ box.innerHTML = '<div class="fr-load" role="status"><span class="ui-spin"></span> جارٍ تحميل البيانات…</div>'; return; }
    if (p === "dashboard") drawDash(box); else if (PG[p]) PG[p](box, acts); else box.innerHTML = "";
  }
  onFilter.push(() => draw());
  // a click on a figure or a chart opens the requests with that filter
  document.addEventListener("click", e => {
    const fa = e.target.closest("#frView [data-fa]"); if (fa){ if (fa.dataset.fa === "charts") customize(); if (fa.dataset.fa === "targets") editTargets(); return; }
    const go = e.target.closest("#frView [data-go]"); if (!go) return;
    let o = {}; try { o = JSON.parse(go.dataset.go || "{}"); } catch {}
    if (o.page){ location.hash = "#/funds/" + o.page; return; }
    Object.assign(F, o); if (!("q" in o)) F.q = ""; saveF();
    if (cur() !== "requests") location.hash = "#/funds/requests"; else draw();
  });
  document.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches && e.target.matches("#frView circle[data-go]")){ e.preventDefault(); e.target.dispatchEvent(new MouseEvent("click", { bubbles: true })); } });

  /* ---------- connection ---------- */
  let redrawT = 0;
  const changed = () => { clearTimeout(redrawT); redrawT = setTimeout(() => { draw(); window.dispatchEvent(new CustomEvent("app:funds")); }, 60); };
  function stop(){ S.unsubs.forEach(u => u()); S.unsubs = []; S.donors = []; S.grants = []; S.opps = []; S.targets = []; Object.keys(S.ready).forEach(k => { S.ready[k] = false; }); }
  function subscribe(){
    stop(); if (!S.db || !S.access) { changed(); return; }
    const sub = (col, key, map) => S.unsubs.push(S.db.collection(col).onSnapshot(s => { S[key] = s.docs.map(d => map({ id: d.id, ...d.data() })); S.ready[key] = true; changed(); }, e => { console.warn(col, e.code || e); S.ready[key] = true; changed(); }));
    sub("fundDonors", "donors", x => ({ ...x, name: String(x.name || "") }));
    sub("fundGrants", "grants", x => ({ ...x, status: STATUS[x.status] ? x.status : "draft" }));
    sub("fundOpps", "opps", x => x);
    sub("fundTargets", "targets", x => ({ ...x, year: +x.year, quarter: +x.quarter || 0 }));
  }
  function setAccess(my){
    const a = !!my && (my.role === "admin" || (Array.isArray(my.sections) && my.sections.includes("funds")));
    S.admin = !!my && my.role === "admin";
    if (a !== S.access){ S.access = a; subscribe(); } else changed();
  }
  function connect(d){
    S.db = d.db || null; S.me = d.user ? d.user.email : "";
    if (!S.db){ S.access = false; stop(); changed(); return; }
    S.db.collection("allowed").doc(S.me).get().then(s => setAccess(s.exists ? s.data() : null)).catch(() => setAccess(null));
  }
  window.addEventListener("app:db", e => connect(e.detail || {}));
  window.addEventListener("app:me", e => setAccess(e.detail));
  if (window.appDb) connect({ db: window.appDb, user: window.appUser });
  window.addEventListener("app:view", e => { if (String(e.detail).startsWith("funds/")) setTimeout(draw, 10); });
  window.addEventListener("hashchange", () => { if (cur()) setTimeout(draw, 10); });
  ["app:assocs", "app:tasks"].forEach(ev => window.addEventListener(ev, () => { if (cur()) changed(); }));

  window.FR = {
    S, F: () => F, setF: o => { Object.assign(F, o); saveF(); }, saveF, FDEF, range, inR, filtered, filterBar, onFilter, figures, monthly, GROUPS, statusMatch,
    STATUS, ORDER, PRE, STUDY, WON, pill, received, remaining, isWon, isLost, isOpen, isSubmitted, needsFollow, followLate, approvedDay, subDay, lastPayDay,
    donorBy, grantBy, assocName, donorName, findDonor, norm, live, assocs, people, personName, saveGrant, saveDonor, audit, nextNo, autoStatus,
    storeFile, openFile, dropFile, fileErr, OK_TYPES, PG, draw, cur, qs, PAGES, targetRows,
    esc, num, nf, money, short, CUR, fmtD, dateCell, hijriOf, isDay, today, days, addDays, monthLabel, MONTHS, uid, now, T,
  };
  window.Funds = { events, get access(){ return S.access; } };
})();
