/* الاجتماعات والقرارات › تسجيل حضور الأعضاء (window.MeetAtt), used by js/orgs.js.
   The eligible members come from the association record (no second members database):
   - اجتماع مجلس الإدارة: associations.board of the term that covers the meeting date (the current term, or a past one kept
     in associations.boardHistory when a new term was saved); without board rows, the chairman and vice fields.
   - الجمعية العمومية: the record keeps only the number of members (generalAssembly): it is the eligible count, names are added here.
   - لجنة / اجتماع إداري / آخر: the record has no committees or staff, so the participants are added here.
   Each meeting keeps its own copy in meetings.attendance: { source, cycle, members[{ key, memberId, name, role, status, note }],
   guests[...], eligibleCount, committee, out{...}, result{...} } — names and roles as they were on the day, never rewritten
   when the association record changes. status: present | excused | absent | "" (not set yet; nobody is assumed present).
   Quorum: only from a rule recorded for the meeting type in associations.quorumRules (from the association's bylaws);
   without one the page shows the attendance rate and «يحتاج إلى مراجعة». Guests never count. */
(() => {
  const T = s => (window.I18n && I18n.t ? I18n.t(s) : s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = s => String(s ?? "").replace(/\s+/g, " ").trim();
  // names compared safely: hamza forms, ta marbuta, alef maqsura, diacritics and tatweel are evened out; lkey also drops the spaces («عبد الله» = «عبدالله»)
  const nkey = s => norm(s).replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/[ً-ْٰـ]/g, "").toLowerCase();
  const lkey = s => nkey(s).replace(/ /g, "");
  const sameName = (a, b) => !!lkey(a) && lkey(a) === lkey(b);
  // name parts, with «عبد»/«ابو» joined to the next part and «بن/ابن/بنت» left out
  const parts = s => { const t = nkey(s).split(" ").filter(Boolean), out = []; for (let i = 0; i < t.length; i++){ if ((t[i] === "عبد" || t[i] === "ابو") && t[i + 1]){ out.push(t[i] + t[i + 1]); i++; } else if (!["بن", "ابن", "بنت"].includes(t[i])) out.push(t[i]); } return out; };
  // not the same spelling, but first and last names agree and one name holds all parts of the other (a middle name left out): the person decides
  const maybeSame = (a, b) => { if (sameName(a, b)) return false; const x = parts(a), y = parts(b); if (x.length < 2 || y.length < 2 || x[0] !== y[0] || x[x.length - 1] !== y[y.length - 1]) return false; const [s, l] = x.length <= y.length ? [x, y] : [y, x]; return s.every(p => l.includes(p)); };
  // the same person for sure: the same member id; without ids on both, the same name
  const certain = (x, y) => x.memberId && y.memberId ? x.memberId === y.memberId : sameName(x.name, y.name);
  const unsure = (x, y) => !certain(x, y) && ((x.memberId && y.memberId && sameName(x.name, y.name)) || maybeSame(x.name, y.name));
  const pairKey = (x, y) => [x.key, y.key].sort().join("|");
  const uid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ""));
  const digits = s => String(s ?? "").replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632);
  const fmtG = d => isDay(d) ? new Intl.DateTimeFormat((document.documentElement.lang === "en" ? "en-GB" : "ar-SA") + "-u-ca-gregory-nu-latn", { day: "numeric", month: "short", year: "numeric" }).format(new Date(d + "T12:00:00")) : "";

  const SRC = t => /مجلس الإدارة/.test(t) ? "board" : /جمعية عمومية/.test(t) ? "ga" : /لجنة/.test(t) ? "committee" : /إداري/.test(t) ? "staff" : "manual";
  const SRC_L = { board: "أعضاء مجلس الإدارة", ga: "أعضاء الجمعية العمومية المؤهلون", committee: "أعضاء اللجنة", staff: "المشاركون في الاجتماع الإداري", manual: "المشاركون في الاجتماع" };
  const ST = { present: "حاضر", excused: "معتذر", absent: "غائب" };
  const KINDS = ["المدير التنفيذي", "أمين الاجتماع", "موظف", "مستشار", "ضيف", "ممثل جهة خارجية", "عضو لجنة"];
  const OUT = { summary: true, present: true, excused: true, absent: true, guests: true, sign: true, style: "table" };

  /* ---------- members from the association record ---------- */
  function cycles(a){
    if (!a) return [];
    const cur = { start: a.boardStart || "", end: a.boardEnd || "", board: a.board || [], current: true };
    return [cur, ...(Array.isArray(a.boardHistory) ? a.boardHistory : []).map(h => ({ start: h.start || "", end: h.end || "", board: h.board || [], current: false }))];
  }
  const inCycle = (c, d) => (!c.start || c.start <= d) && (!c.end || c.end >= d);
  const sameCycle = (c, x) => !!c && !!x && c.start === x.start && c.end === x.end;
  function cycleFor(a, d){
    const cs = cycles(a); if (!cs.length) return { c: null, outside: false };
    if (!isDay(d)) return { c: cs[0], outside: false };
    const c = cs.find(x => inCycle(x, d));
    return c ? { c, outside: false } : { c: cs[0], outside: !!(cs[0].start || cs[0].end) };
  }
  const cycLabel = c => c && (c.start || c.end) ? `${fmtG(c.start) || "…"} – ${fmtG(c.end) || "…"}` : T("الدورة الحالية");
  // chairman, vice, the other posts as recorded, then members; the record's order inside each rank
  const rank = r => { r = norm(r); if (!r) return 4; if (/نائب/.test(r)) return 1; if (/رئيس/.test(r)) return 0; if (/^عضو/.test(r)) return 3; return 2; };
  const memberKey = r => r.id || "n:" + lkey(r.name);
  // the board table of the term; for the current term, the chairman and vice from their own fields join it when the table doesn't list them
  function boardRows(a, c){
    const rows = [];
    // the same row twice in the table (same id, or the same name without ids) is one member
    (c && c.board || []).filter(r => r && norm(r.name)).forEach(r => { const x = { ...r, memberId: r.id || null }; if (!rows.some(y => certain({ memberId: y.id || null, name: y.name }, x))) rows.push(r); });
    if (a && c && c.current){
      const L = a.leaders || {}, lead = [];
      [["chairman", "رئيس مجلس الإدارة"], ["viceChairman", "نائب رئيس مجلس الإدارة"]].forEach(([k, role]) => {
        const name = norm(a[k]); if (!name) return;
        const i = rows.findIndex(r => (L[k] && r.id === L[k]) || sameName(r.name, name));
        if (i >= 0){ if (!norm(rows[i].role)) rows[i] = { ...rows[i], role }; return; } // already in the table: no second record
        lead.push({ name, role, fromField: k });
      });
      return [...lead, ...rows];
    }
    return rows;
  }
  function boardMembers(a, c){
    const rows = boardRows(a, c), out = [];
    rows.forEach((r, i) => { out.push({ key: memberKey(r), memberId: r.id || null, name: norm(r.name), role: norm(r.role), photo: typeof r.photo === "string" ? r.photo : (r.photo && r.photo.url) || "", i }); });
    return out.sort((x, y) => rank(x.role) - rank(y.role) || x.i - y.i).map(({ i, ...x }) => ({ ...x, status: "", note: "" }));
  }
  function build(a, m, cyc){
    const src = SRC(m.type || ""), old = m.attendance || {};
    const att = { v: 1, source: src, members: [], guests: old.guests || [], out: { ...OUT, ...(old.out || {}) }, committee: old.committee || "", eligibleCount: 0, cycle: null, builtAt: new Date().toISOString() };
    if (src === "board" && a){ const f = cyc ? { c: cyc } : cycleFor(a, m.date); att.cycle = f.c ? { start: f.c.start, end: f.c.end, current: !!f.c.current } : null; att.members = boardMembers(a, f.c); }
    if (src === "ga" && a){ const n = parseInt(digits(a.generalAssembly).replace(/\D/g, ""), 10); att.eligibleCount = n > 0 ? n : 0; }
    return att;
  }

  /* ---------- counts and quorum ---------- */
  function groups(ms){
    const used = new Set(), out = [];
    ms.forEach((x, i) => { if (used.has(i)) return; const g = [i]; used.add(i); ms.forEach((y, j) => { if (!used.has(j) && certain(x, y)) { g.push(j); used.add(j); } }); out.push(g); });
    return out;
  }
  function stats(att){
    const ms = att && att.members || [], c = { present: 0, excused: 0, absent: 0 }, gs = groups(ms);
    gs.forEach(g => { const st = [...new Set(g.map(i => ms[i].status).filter(Boolean))]; if (st.length === 1 && st[0] in c) c[st[0]]++; });
    const total = Math.max(gs.length, +(att && att.eligibleCount) || 0);
    return { total, ...c, none: Math.max(0, total - c.present - c.excused - c.absent), pct: total ? Math.round(c.present / total * 1000) / 10 : 0 };
  }
  function parseRule(s){
    s = digits(s).trim(); if (!s) return null;
    if (/أكثر من النصف|النصف\s*\+\s*1|50\s*%\s*\+|\+\s*50\s*%/.test(s)) return { pct: 50, strict: true };
    if (/ثلثي|ثلثا|2\s*\/\s*3/.test(s)) return { pct: 200 / 3, strict: false };
    if (/ثلاثة أرباع|3\s*\/\s*4/.test(s)) return { pct: 75, strict: false };
    if (/النصف|1\s*\/\s*2/.test(s)) return { pct: 50, strict: false };
    let m = /(\d+(?:\.\d+)?)\s*%\s*(\+)?/.exec(s); if (m) return { pct: +m[1], strict: !!m[2] };
    m = /^(\d+)$/.exec(s); if (m) return { count: +m[1] };
    return null;
  }
  function quorum(att, a, type){
    const s = stats(att), r = (a && Array.isArray(a.quorumRules) ? a.quorumRules : []).find(x => norm(x.type) === norm(type)), p = r && parseRule(r.rule);
    if (!p || !s.total) return { state: "review", s, rule: r || null, hasRule: !!p };
    const need = p.count ? p.count : p.strict ? Math.floor(s.total * p.pct / 100) + 1 : Math.ceil(s.total * p.pct / 100 - 1e-9);
    return { state: s.present >= need ? "met" : "notmet", need, s, rule: r, hasRule: true };
  }
  const Q_L = { met: "النصاب مكتمل", notmet: "النصاب غير مكتمل", review: "النصاب يحتاج إلى مراجعة" };
  function quorumText(q){
    if (q.state === "review") return q.rule && !q.hasRule ? T("قاعدة النصاب المسجلة غير مفهومة؛ راجعها في ملف الجمعية") : T("لم تُسجَّل قاعدة نصاب معتمدة لهذا النوع من الاجتماعات في ملف الجمعية، ولا يُحكم على صحة الانعقاد تلقائياً.");
    return `${T("الحد الأدنى")} ${q.need} ${document.documentElement.lang === "en" ? "of" : "من"} ${q.s.total}${q.rule.ref ? " · " + esc(q.rule.ref) : ""}${q.state === "notmet" && q.s.none ? ` · ${T("لم تُحدَّد حالة")} ${q.s.none}` : ""}`;
  }
  // stored with the meeting so the minutes keep what was true when saved
  function result(att, a, type){ const q = quorum(att, a, type); return { ...q.s, quorum: q.state, need: q.need || null, rule: q.rule ? { type: q.rule.type || "", rule: q.rule.rule || "", ref: q.rule.ref || "" } : null }; }
  function clean(att){
    if (!att) return null;
    const s = v => norm(v).slice(0, 300), st = v => (v in ST ? v : "");
    return { v: 1, source: att.source, cycle: att.cycle || null, committee: s(att.committee), eligibleCount: Math.max(0, parseInt(att.eligibleCount, 10) || 0), builtAt: att.builtAt || "",
      out: { ...OUT, ...(att.out || {}) },
      distinct: (att.distinct || []).filter(x => typeof x === "string").slice(0, 200),
      members: (att.members || []).filter(x => norm(x.name)).slice(0, 500).map(x => ({ key: String(x.key || uid("x")), memberId: x.memberId || null, name: s(x.name), role: s(x.role), photo: x.photo || "", status: st(x.status), note: s(x.note), ...(x.manual ? { manual: true } : {}) })),
      guests: (att.guests || []).filter(x => norm(x.name)).slice(0, 200).map(x => ({ id: String(x.id || uid("g")), name: s(x.name), role: s(x.role), org: s(x.org), kind: s(x.kind), status: st(x.status), note: s(x.note) })) };
  }

  /* ---------- the page ---------- */
  let ctxFn = null, markFn = () => {}, ui = { mid: null, q: "", f: "", sel: new Set() };
  const C = () => {
    const c = ctxFn && ctxFn();
    if (c && ui.mid !== (c.m.id || c.m)){ ui = { mid: c.m.id || c.m, q: "", f: "", sel: new Set() }; if (c.m.attendance && !c.approved && c.can){ const n = autoMerge(c.m.attendance); if (n){ markFn(); setTimeout(() => UI.toast(`${T("دُمجت سجلات مكررة")}: ${n}`), 50); } } }
    return c;
  };
  // merge the rows idx into one: the row linked to the record keeps its place; its role, else another's; the one status given (or the chosen one); every note
  function merge(att, idx, status){
    const ms = att.members, rows = idx.map(i => ms[i]);
    const keep = rows.find(x => x.memberId) || rows.find(x => !x.manual) || rows[0];
    const sts = [...new Set(rows.map(x => x.status).filter(Boolean))];
    const out = { ...keep, role: norm(keep.role) || (rows.find(x => norm(x.role)) || {}).role || "", status: status !== undefined ? status : sts.length === 1 ? sts[0] : keep.status, note: [...new Set(rows.map(x => norm(x.note)).filter(Boolean))].join(" · ") };
    if (rows.some(x => !x.manual)) delete out.manual;
    const at = Math.min(...idx); idx.slice().sort((a, b) => b - a).forEach(i => ms.splice(i, 1)); ms.splice(Math.min(at, ms.length), 0, out);
    return out;
  }
  // sure duplicates whose statuses agree (or only one is set) are merged; the others wait for the person
  function autoMerge(att){
    let n = 0, again = true;
    while (again){ again = false; for (const g of groups(att.members)){ if (g.length < 2) continue; const st = new Set(g.map(i => att.members[i].status).filter(Boolean)); if (st.size <= 1){ n += g.length - 1; merge(att, g); again = true; break; } } }
    return n;
  }
  function dupHtml(c){
    const att = c.m.attendance, ms = att.members || [], ro = !c.can, out = [], dist = new Set(att.distinct || []);
    const lbl = x => `«${esc(x.name)}»${x.role ? " (" + esc(x.role) + ")" : ""}`, stl = s => T(ST[s] || "لم تُحدَّد");
    groups(ms).filter(g => g.length > 1).forEach(g => {
      const x = ms[g[0]];
      out.push(`<div class="ma-dup" data-dupg="${g.map(i => esc(ms[i].key)).join(",")}"><span><b>${esc(x.name)}</b> ${g.length === 2 ? T("مسجّل مرتين بحالتين مختلفتين") : `${T("مسجّل")} ${g.length} ${T("مرات بحالات مختلفة")}`}: ${g.map(i => stl(ms[i].status)).join(" / ")}. ${T("اختر الحالة الصحيحة")}:</span>${ro ? "" : Object.entries(ST).map(([k, l]) => `<button type="button" class="btn small" data-dupst="${k}">${T(l)}</button>`).join("")}</div>`);
    });
    ms.forEach((x, i) => ms.forEach((y, j) => { if (j <= i || !unsure(x, y) || dist.has(pairKey(x, y))) return;
      const clash = x.status && y.status && x.status !== y.status;
      out.push(`<div class="ma-dup ma-dup-q" data-pair="${esc(x.key)}|${esc(y.key)}"><span>${T("قد يكون")} ${lbl(x)} ${T("و")} ${lbl(y)} ${T("الشخص نفسه، ولم يُدمجا تلقائياً لأن التطابق غير مؤكد.")}</span>${ro ? "" : (clash ? Object.entries(ST).map(([k, l]) => `<button type="button" class="btn small" data-pairst="${k}">${T("دمج بحالة")} ${T(l)}</button>`).join("") : `<button type="button" class="btn small" data-pairm>${T("دمجهما")}</button>`) + `<button type="button" class="btn small ghost" data-pairno>${T("شخصان مختلفان")}</button>`}</div>`); }));
    return out.length ? `<div class="ma-dups" role="alert">${out.join("")}<p class="muted-text">${T("لتجنّب ذلك في الاجتماعات القادمة وحّد كتابة الاسم بين خانات القيادة وجدول أعضاء المجلس في ملف الجمعية.")}</p></div>` : "";
  }
  const $ = id => document.getElementById(id);

  function seg(cur, attr, label, ro){
    return `<div class="ma-seg" role="radiogroup" aria-label="${esc(label)}">${Object.entries(ST).map(([k, l]) => `<button type="button" role="radio" class="ma-s-${k}" ${attr}="${k}" aria-checked="${cur === k}"${ro ? " disabled" : ""}>${T(l)}</button>`).join("")}</div>`;
  }
  const avatar = x => `<span class="ma-av" aria-hidden="true">${x.photo ? `<img src="${esc(x.photo)}" alt="">` : esc((norm(x.name) || "؟")[0])}</span>`;
  function rowHtml(x, i, n, ro){
    const nm = x.manual && !ro ? `<input class="input ma-nm" value="${esc(x.name)}" placeholder="${esc(T("اسم العضو"))}" aria-label="${esc(T("اسم العضو"))}"><input class="input ma-rl" value="${esc(x.role)}" placeholder="${esc(T("الصفة"))}" aria-label="${esc(T("الصفة"))}">`
      : `<b>${esc(x.name)}</b><small>${esc(x.role || T("بدون صفة مسجلة"))}${x.manual ? " · " + T("أُضيف في هذا الاجتماع") : ""}</small>`;
    return `<div class="ma-row ma-st-${x.status || "none"}" role="listitem" data-key="${esc(x.key)}">
      ${ro ? "" : `<input type="checkbox" class="ma-ck" aria-label="${esc(T("تحديد") + " " + (x.name || ""))}"${ui.sel.has(x.key) ? " checked" : ""}>`}${avatar(x)}
      <span class="ma-n${x.manual && !ro ? " ma-n-ed" : ""}">${nm}</span>
      ${seg(x.status, "data-st", T("حالة حضور") + " " + x.name, ro)}
      <input class="input ma-note" value="${esc(x.note)}" placeholder="${esc(T(x.status === "excused" ? "سبب الاعتذار" : "ملاحظة"))}" aria-label="${esc(T("ملاحظة"))}"${ro ? " disabled" : ""}>
      ${ro ? "" : `<span class="ma-mv"><button type="button" data-mv="-1" aria-label="${esc(T("أعلى"))}"${i ? "" : " disabled"}>↑</button><button type="button" data-mv="1" aria-label="${esc(T("أسفل"))}"${i < n - 1 ? "" : " disabled"}>↓</button>${x.manual ? `<button type="button" class="danger-text" data-rm aria-label="${esc(T("حذف"))}">✕</button>` : ""}</span>`}
    </div>`;
  }
  function listHtml(c){
    const att = c.m.attendance, ro = !c.can, all = att.members || [];
    const q = nkey(ui.q), shown = all.map((x, i) => [x, i]).filter(([x]) => (!q || nkey(x.name).includes(q) || nkey(x.role).includes(q)) && (!ui.f || (ui.f === "none" ? !x.status : x.status === ui.f)));
    if (!all.length) return `<p class="ma-empty-l">${T("لا يوجد أعضاء في القائمة بعد.")}</p>`;
    if (!shown.length) return `<p class="ma-empty-l">${T("لا يوجد أعضاء يطابقون البحث أو التصفية.")}</p>`;
    return shown.map(([x, i]) => rowHtml(x, i, all.length, ro)).join("");
  }
  function kpiHtml(c){
    const att = c.m.attendance, q = quorum(att, c.a, c.m.type), s = q.s;
    const k = [["المؤهلون", s.total, "t"], ["حاضر", s.present, "p"], ["معتذر", s.excused, "e"], ["غائب", s.absent, "a"], ["لم تُحدَّد", s.none, "n"], ["نسبة الحضور", s.pct + "%", "r"]];
    return `<div class="ma-kpis">${k.map(([l, v, cls]) => `<div class="ma-k ma-k-${cls}"><b>${v}</b><span>${T(l)}</span></div>`).join("")}</div>
      <div class="ma-quo ma-quo-${q.state}" role="status"><b>${T(Q_L[q.state])}</b><span>${quorumText(q)}</span></div>`;
  }
  function legacy(m){
    if (!norm(m.attendees) && !norm(m.absent)) return "";
    return `<details class="ma-legacy"${m.attendance ? "" : " open"}><summary>${T("قوائم الحضور النصية المسجلة سابقاً")}</summary><div class="as-grid og-g2">
      <label class="ig-f"><span>${T("الحضور")}</span><textarea class="input" rows="3" data-k="attendees">${esc(m.attendees || "")}</textarea></label>
      <label class="ig-f"><span>${T("المعتذرون أو الغائبون")}</span><textarea class="input" rows="3" data-k="absent">${esc(m.absent || "")}</textarea></label></div>
      <p class="muted-text">${T("تبقى كما هي في المحاضر السابقة، وتُطبع إذا لم يُسجَّل الحضور التفاعلي.")}</p></details>`;
  }
  function attInner(c){
    const { m, a } = c, att = m.attendance, ro = !c.can;
    if (!m.assocId) return `<p class="muted-text">${T("اختر الجمعية أولاً لاستدعاء أعضائها.")}</p>`;
    if (!att) return `<div class="ma-start"><p>${T("لم يُسجَّل حضور الأعضاء في هذا الاجتماع بعد.")}</p>${ro ? "" : `<button type="button" class="btn small primary" data-att="load">${T("استدعاء")} ${T(SRC_L[SRC(m.type || "")])}</button>`}</div>${legacy(m)}`;
    const src = att.source, cs = src === "board" ? cycles(a) : [], f = src === "board" && a ? cycleFor(a, m.date) : null;
    const notes = [];
    if (src !== SRC(m.type || "")) notes.push(`${T("تغيّر نوع الاجتماع بعد إعداد القائمة.")} ${ro ? "" : `<button type="button" class="linkbtn" data-att="rebuild">${T("إعادة استدعاء الأعضاء")}</button>`}`);
    if (src === "board" && f && f.outside) notes.push(T("تاريخ الاجتماع خارج دورة المجلس المسجلة في ملف الجمعية؛ تحقّق من الأعضاء قبل اعتماد المحضر."));
    if (src === "board" && f && !f.outside && att.cycle && f.c && !sameCycle(att.cycle, f.c) && !c.approved) notes.push(`${T("القائمة من دورة غير الدورة التي يقع فيها تاريخ الاجتماع.")} ${ro ? "" : `<button type="button" class="linkbtn" data-att="rebuild">${T("استدعاء أعضاء الدورة الصحيحة")}</button>`}`);
    if (src === "board" && !(att.members || []).length) notes.push(T("لا يوجد أعضاء مجلس إدارة مسجلون في ملف الجمعية لهذه الدورة. أضفهم من «الحوكمة والقيادة» في بيانات الجمعية، أو أضف الأعضاء هنا."));
    const head = `<div class="ma-head"><span class="ma-src"><b>${T(SRC_L[src])}</b>${src === "board" && att.cycle ? ` · ${T("دورة المجلس")}: ${cycLabel(att.cycle)}` : ""}</span>
      ${src === "board" && cs.length > 1 && !ro ? `<select class="select ma-cyc" data-att-cyc aria-label="${esc(T("دورة المجلس"))}">${cs.map((x, i) => `<option value="${i}"${sameCycle(att.cycle, x) ? " selected" : ""}>${esc(cycLabel(x))}${x.current ? " · " + T("الحالية") : ""}</option>`).join("")}</select>` : ""}
      ${src === "board" && a && !ro ? `<button type="button" class="btn small ghost" data-att="sync"${c.approved ? ` disabled title="${esc(T("المحضر معتمد، ولا تتغير قائمته تلقائياً"))}"` : ""}>${T("تحديث من ملف الجمعية")}</button>` : ""}</div>`;
    const extra = src === "ga" ? `<div class="ma-extra"><label class="ig-f"><span>${T("عدد الأعضاء المؤهلين")}</span><input class="input" type="number" min="0" inputmode="numeric" data-att-n value="${att.eligibleCount || ""}"${ro ? " disabled" : ""}></label><p class="muted-text">${a && norm(a.generalAssembly) ? `${T("المسجل في ملف الجمعية")}: ${esc(a.generalAssembly)}. ` : ""}${T("ملف الجمعية لا يحوي أسماء أعضاء الجمعية العمومية؛ أضف أسماء الأعضاء هنا، وتُحتسب النسبة من عدد المؤهلين.")}</p></div>`
      : src === "committee" ? `<div class="ma-extra"><label class="ig-f"><span>${T("اسم اللجنة")}</span><input class="input" data-att-com value="${esc(att.committee || "")}"${ro ? " disabled" : ""}></label><p class="muted-text">${T("لا توجد بيانات لجان في ملف الجمعية؛ أضف أعضاء اللجنة هنا.")}</p></div>`
      : src === "staff" || src === "manual" ? `<p class="muted-text">${T("لا توجد قائمة مسجلة لهذا النوع في ملف الجمعية؛ أضف المشاركين المؤهلين هنا، وأضف الضيوف في «المدعوون والمشاركون».")}</p>` : "";
    const tools = `<div class="ma-tools"><input class="input ma-q" id="maQ" type="search" placeholder="${esc(T("ابحث عن عضو بالاسم"))}" aria-label="${esc(T("ابحث عن عضو بالاسم"))}" value="${esc(ui.q)}">
      <select class="select" id="maF" aria-label="${esc(T("التصفية بحسب الحالة"))}"><option value="">${T("كل الحالات")}</option>${Object.entries(ST).map(([k, l]) => `<option value="${k}"${ui.f === k ? " selected" : ""}>${T(l)}</option>`).join("")}<option value="none"${ui.f === "none" ? " selected" : ""}>${T("لم تُحدَّد")}</option></select>
      ${ro ? "" : `<select class="select" id="maS" aria-label="${esc(T("ترتيب الأعضاء"))}"><option value="">${T("ترتيب…")}</option><option value="role">${T("حسب المنصب")}</option><option value="name">${T("حسب الاسم")}</option></select>`}</div>
      ${ro ? "" : `<div class="ma-bulk"><label class="s-check"><input type="checkbox" id="maAll"> ${T("تحديد الكل")}</label>
        <button type="button" class="btn small" data-att="allp">${T("تحديد الجميع حاضراً")}</button>
        <span class="ma-selb">${T("المحددون")} <b id="maSelN">${ui.sel.size}</b>: <button type="button" class="btn small" data-att="sel:present">${T("حاضر")}</button><button type="button" class="btn small" data-att="sel:excused">${T("معتذر")}</button><button type="button" class="btn small" data-att="sel:absent">${T("غائب")}</button></span>
        <button type="button" class="btn small ghost" data-att="reset">${T("إعادة ضبط الحالات")}</button></div>`}`;
    return `${head}${notes.map(n => `<p class="ma-note-w">${n}</p>`).join("")}${extra}<div id="maDups">${dupHtml(c)}</div><div id="maKpi">${kpiHtml(c)}</div>${tools}
      <div class="ma-list" id="maList" role="list">${listHtml(c)}</div>${ro ? "" : `<button type="button" class="ini-add" data-att="addm">+ ${T("إضافة عضو مؤهل")}</button>`}${legacy(m)}`;
  }
  function guestsInner(c){
    const att = c.m.attendance, ro = !c.can, gs = att ? att.guests || [] : [];
    if (!att) return `<p class="muted-text">${T("سجّل حضور الأعضاء أولاً، ثم أضف المدعوين.")}</p>`;
    const ceo = c.a && norm(c.a.ceo), hasCeo = ceo && gs.some(g => nkey(g.name) === nkey(ceo));
    return `<p class="muted-text">${T("المدعوون لا يُحتسبون في النصاب ولا في نسبة حضور الأعضاء.")}</p>
      <div class="ma-glist">${gs.map(g => `<div class="ma-g ma-st-${g.status || "none"}" data-gid="${esc(g.id)}">
        <input class="input" data-g="name" value="${esc(g.name)}" placeholder="${esc(T("الاسم"))}" aria-label="${esc(T("الاسم"))}"${ro ? " disabled" : ""}>
        <input class="input" data-g="role" value="${esc(g.role)}" placeholder="${esc(T("الصفة"))}" aria-label="${esc(T("الصفة"))}"${ro ? " disabled" : ""}>
        <input class="input" data-g="org" value="${esc(g.org)}" placeholder="${esc(T("الجهة"))}" aria-label="${esc(T("الجهة"))}"${ro ? " disabled" : ""}>
        <select class="select" data-g="kind" aria-label="${esc(T("نوع المشارك"))}"${ro ? " disabled" : ""}>${KINDS.map(k => `<option${k === g.kind ? " selected" : ""}>${esc(k)}</option>`).join("")}</select>
        ${seg(g.status, "data-gst", T("حالة حضور") + " " + g.name, ro)}
        <input class="input" data-g="note" value="${esc(g.note)}" placeholder="${esc(T("ملاحظة"))}" aria-label="${esc(T("ملاحظة"))}"${ro ? " disabled" : ""}>
        ${ro ? "" : `<button type="button" class="as-rm" data-grm aria-label="${esc(T("حذف"))}">✕</button>`}</div>`).join("") || `<p class="ma-empty-l">${T("لا يوجد مدعوون.")}</p>`}</div>
      ${ro ? "" : `<div class="ma-gadd"><button type="button" class="ini-add" data-att="addg">+ ${T("إضافة مشارك")}</button>${ceo && !hasCeo ? `<button type="button" class="btn small ghost" data-att="addceo">+ ${T("المدير التنفيذي")}: ${esc(ceo)}</button>` : ""}</div>`}`;
  }
  function outInner(c){
    const att = c.m.attendance; if (!att) return "";
    const o = { ...OUT, ...(att.out || {}) }, ro = !c.can;
    const box = (k, l) => `<label class="s-check"><input type="checkbox" data-out="${k}"${o[k] ? " checked" : ""}${ro ? " disabled" : ""}> ${T(l)}</label>`;
    return `<div class="ma-out"><span class="lbl">${T("ما يُدرج في المحضر المطبوع")}</span><div class="ma-outc">${box("summary", "ملخص الحضور")}${box("present", "الأعضاء الحاضرون")}${box("excused", "الأعضاء المعتذرون")}${box("absent", "الأعضاء الغائبون")}${box("guests", "المدعوون والمشاركون")}${box("sign", "خانة التوقيع للحاضرين")}</div>
      <label class="ma-style">${T("طريقة العرض")} <select class="select" data-out-style${ro ? " disabled" : ""}><option value="table"${o.style === "table" ? " selected" : ""}>${T("جدول")}</option><option value="list"${o.style === "list" ? " selected" : ""}>${T("قائمة أسماء")}</option></select></label>
      <p class="muted-text">${T("تظهر الأقسام التي فيها بيانات فقط.")}</p></div>`;
  }
  function summary(c){ const att = c.m.attendance; if (!att) return ""; const s = stats(att); return `${s.present}/${s.total} ${T("حاضر")}`; }
  // the two sections of the meeting form (called by orgs.js; a new meeting gets its list right away)
  function sections(c, isOpen){
    const { m, a } = c;
    if (!m.attendance && !m.id && m.assocId && a && c.can) m.attendance = build(a, m);
    const sec = (k, title, body, sum) => `<details class="og-acc card" data-sec="${k}"${isOpen(k) ? " open" : ""}><summary><span>${T(title)}</span>${sum ? `<small class="og-accs" id="maSum-${k}">${sum}</small>` : ""}</summary><div class="og-accb" id="maBody-${k}">${body}</div></details>`;
    return sec("att", "تسجيل حضور الأعضاء", attInner(C() || c), summary(c)) + sec("guests", "المدعوون والمشاركون الآخرون", guestsInner(c), m.attendance && (m.attendance.guests || []).length ? String(m.attendance.guests.length) : "");
  }
  const draw = (k) => { const c = C(); if (!c) return; const b = $("maBody-" + k); if (b) b.innerHTML = k === "att" ? attInner(c) : guestsInner(c); refreshSum(c); };
  const drawList = () => { const c = C(); if (!c) return; const l = $("maList"); if (l) l.innerHTML = listHtml(c); refreshCounts(c); };
  function refreshCounts(c){ const k = $("maKpi"); if (k) k.innerHTML = kpiHtml(c); const d = $("maDups"); if (d && c.m.attendance) d.innerHTML = dupHtml(c); const n = $("maSelN"); if (n) n.textContent = ui.sel.size; refreshSum(c); }
  function refreshSum(c){ const s = $("maSum-att"); if (s) s.textContent = summary(c); const g = $("maSum-guests"); if (g) g.textContent = c.m.attendance && (c.m.attendance.guests || []).length ? String(c.m.attendance.guests.length) : ""; }
  const member = (c, key) => (c.m.attendance.members || []).find(x => x.key === key);
  const dupe = (c, name, self) => !!lkey(name) && (c.m.attendance.members || []).some(x => x !== self && sameName(x.name, name));

  document.addEventListener("click", async e => {
    const c = C(); if (!c || !e.target.closest("#mtView")) return;
    const att = c.m.attendance, t = e.target;
    const b = t.closest("[data-att]");
    if (b && c.can){
      const k = b.dataset.att;
      if (k === "load" || k === "rebuild"){
        if (k === "rebuild" && att && att.members.some(x => x.status) && !(await UI.confirm(T("ستُستبدل قائمة الأعضاء بأعضاء ملف الجمعية، وتُفقد الحالات المسجلة. متابعة؟"), { ok: T("إعادة الاستدعاء") }))) return;
        c.m.attendance = build(c.a, c.m); markFn(); draw("att"); draw("guests"); return;
      }
      if (!att) return;
      if (k === "sync"){
        const f = cycleFor(c.a, c.m.date), fresh = boardMembers(c.a, att.cycle ? (cycles(c.a).find(x => sameCycle(x, att.cycle)) || f.c) : f.c);
        let upd = 0;
        const add = fresh.filter(x => { const y = att.members.find(y => y.key === x.key || certain(y, x) || (!y.memberId && x.memberId && sameName(y.name, x.name))); if (!y) return true;
          if (x.memberId && !y.memberId){ y.memberId = x.memberId; upd++; } if (norm(x.role) && norm(x.role) !== norm(y.role)){ y.role = x.role; upd++; } return false; });
        const merged = autoMerge(att); if (upd || merged){ markFn(); drawList(); }
        add.forEach(x => { const at = att.members.findIndex(y => rank(y.role) > rank(x.role)); at < 0 ? att.members.push(x) : att.members.splice(at, 0, x); }); if (add.length){ markFn(); drawList(); } UI.toast(add.length || upd || merged ? [add.length ? `${T("أُضيف")} ${add.length}` : "", upd ? `${T("حُدّثت بيانات")} ${upd}` : "", merged ? `${T("دُمجت سجلات مكررة")}: ${merged}` : ""].filter(Boolean).join(" · ") : T("القائمة مطابقة لملف الجمعية")); return;
      }
      if (k === "allp"){ att.members.forEach(x => { x.status = "present"; }); markFn(); drawList(); return; }
      if (k.startsWith("sel:")){ if (!ui.sel.size){ UI.toast(T("حدّد الأعضاء أولاً"), "err"); return; } const st = k.slice(4); att.members.forEach(x => { if (ui.sel.has(x.key)) x.status = st; }); ui.sel.clear(); const al = $("maAll"); if (al) al.checked = false; markFn(); drawList(); return; }
      if (k === "reset"){ if (att.members.some(x => x.status) && !(await UI.confirm(T("إعادة جميع الأعضاء إلى «لم تُحدَّد حالته»؟"), { ok: T("إعادة الضبط") }))) return; att.members.forEach(x => { x.status = ""; }); markFn(); drawList(); return; }
      if (k === "addm"){ const x = { key: uid("x"), memberId: null, name: "", role: "", status: "", note: "", manual: true }; att.members.push(x); ui.q = ""; ui.f = ""; markFn(); draw("att"); setTimeout(() => { const r = document.querySelector(`.ma-row[data-key="${x.key}"] .ma-nm`); r && r.focus(); }, 20); return; }
      if (k === "addg" || k === "addceo"){
        const g = k === "addceo" ? { id: uid("g"), name: norm(c.a.ceo), role: "المدير التنفيذي", org: c.a.name || "", kind: "المدير التنفيذي", status: "", note: "" } : { id: uid("g"), name: "", role: "", org: "", kind: "ضيف", status: "", note: "" };
        (att.guests ||= []).push(g); markFn(); draw("guests"); if (k === "addg") setTimeout(() => { const r = document.querySelector(`.ma-g[data-gid="${g.id}"] [data-g="name"]`); r && r.focus(); }, 20); return;
      }
    }
    const dg = t.closest(".ma-dup");
    if (dg && att && c.can){
      const byKey = k => att.members.findIndex(x => x.key === k);
      const ds = t.closest("[data-dupst]"); if (ds){ merge(att, dg.dataset.dupg.split(",").map(byKey).filter(i => i >= 0), ds.dataset.dupst); markFn(); drawList(); return; }
      if (dg.dataset.pair){ const [ka, kb] = dg.dataset.pair.split("|"), idx = [byKey(ka), byKey(kb)].filter(i => i >= 0);
        if (t.closest("[data-pairno]")){ (att.distinct ||= []).push([ka, kb].sort().join("|")); markFn(); refreshCounts(c); return; }
        const ps = t.closest("[data-pairst]"); if ((ps || t.closest("[data-pairm]")) && idx.length === 2){ merge(att, idx, ps ? ps.dataset.pairst : undefined); markFn(); drawList(); return; } }
    }
    const row = t.closest(".ma-row");
    if (row && att && c.can){
      const x = member(c, row.dataset.key); if (!x) return;
      const sb = t.closest("[data-st]");
      if (sb){ x.status = x.status === sb.dataset.st ? "" : sb.dataset.st; markFn();
        row.className = `ma-row ma-st-${x.status || "none"}`; row.querySelectorAll("[data-st]").forEach(q => q.setAttribute("aria-checked", q.dataset.st === x.status));
        const n = row.querySelector(".ma-note"); if (n) n.placeholder = T(x.status === "excused" ? "سبب الاعتذار" : "ملاحظة");
        refreshCounts(c); if (ui.f) drawList(); return; }
      const mv = t.closest("[data-mv]");
      if (mv){ const i = att.members.indexOf(x), j = i + +mv.dataset.mv; if (j < 0 || j >= att.members.length) return; [att.members[i], att.members[j]] = [att.members[j], att.members[i]]; markFn(); drawList();
        setTimeout(() => { const r = document.querySelector(`.ma-row[data-key="${x.key}"] [data-mv="${mv.dataset.mv}"]`); r && !r.disabled && r.focus(); }, 10); return; }
      if (t.closest("[data-rm]")){ att.members.splice(att.members.indexOf(x), 1); ui.sel.delete(x.key); markFn(); drawList(); return; }
    }
    const g = t.closest(".ma-g");
    if (g && att && c.can){
      const x = (att.guests || []).find(y => y.id === g.dataset.gid); if (!x) return;
      const sb = t.closest("[data-gst]");
      if (sb){ x.status = x.status === sb.dataset.gst ? "" : sb.dataset.gst; markFn(); g.className = `ma-g ma-st-${x.status || "none"}`; g.querySelectorAll("[data-gst]").forEach(q => q.setAttribute("aria-checked", q.dataset.gst === x.status)); return; }
      if (t.closest("[data-grm]")){ att.guests.splice(att.guests.indexOf(x), 1); markFn(); draw("guests"); return; }
    }
  });
  document.addEventListener("input", e => {
    const c = C(); if (!c || !e.target.closest("#mtView")) return;
    const t = e.target, att = c.m.attendance;
    if (t.id === "maQ"){ ui.q = t.value; drawList(); return; }
    if (!att || !c.can) return;
    const row = t.closest(".ma-row"), x = row && member(c, row.dataset.key);
    if (x && t.classList.contains("ma-note")){ x.note = t.value; markFn(); return; }
    if (x && t.classList.contains("ma-nm")){ x.name = t.value; markFn(); refreshCounts(c); return; }
    if (x && t.classList.contains("ma-rl")){ x.role = t.value; markFn(); return; }
    const g = t.closest(".ma-g"), gx = g && (att.guests || []).find(y => y.id === g.dataset.gid);
    if (gx && t.dataset.g){ gx[t.dataset.g] = t.value; markFn(); return; }
    if (t.hasAttribute("data-att-n")){ att.eligibleCount = Math.max(0, parseInt(t.value, 10) || 0); markFn(); refreshCounts(c); return; }
    if (t.hasAttribute("data-att-com")){ att.committee = t.value; markFn(); return; }
  });
  document.addEventListener("change", async e => {
    const c = C(); if (!c || !e.target.closest("#mtView")) return;
    const t = e.target, att = c.m.attendance;
    if (t.id === "maF"){ ui.f = t.value; drawList(); return; }
    if (!att) { if (t.dataset.k === "assocId" || t.dataset.k === "type") afterBasics(c, t.dataset.k); return; }
    if (t.classList.contains("ma-ck")){ const key = t.closest(".ma-row").dataset.key; t.checked ? ui.sel.add(key) : ui.sel.delete(key); const n = $("maSelN"); if (n) n.textContent = ui.sel.size; return; }
    if (t.id === "maAll"){ ui.sel = new Set(t.checked ? [...document.querySelectorAll("#maList .ma-row")].map(r => r.dataset.key) : []); document.querySelectorAll("#maList .ma-ck").forEach(k => { k.checked = t.checked; }); const n = $("maSelN"); if (n) n.textContent = ui.sel.size; return; }
    if (!c.can) return;
    if (t.id === "maS" && t.value){ const by = t.value; att.members.sort((x, y) => by === "name" ? x.name.localeCompare(y.name, "ar") : rank(x.role) - rank(y.role)); t.value = ""; markFn(); drawList(); return; }
    if (t.classList.contains("ma-nm") && dupe(c, t.value, member(c, t.closest(".ma-row").dataset.key))){ UI.toast(T("هذا العضو موجود في القائمة"), "err"); const x = member(c, t.closest(".ma-row").dataset.key); x.name = ""; t.value = ""; markFn(); return; }
    if (t.hasAttribute("data-att-cyc")){ const cy = cycles(c.a)[+t.value]; if (!cy) return;
      if (att.members.some(x => x.status) && !(await UI.confirm(T("تغيير الدورة يستبدل قائمة الأعضاء وتُفقد الحالات المسجلة. متابعة؟"), { ok: T("تغيير الدورة") }))){ draw("att"); return; }
      c.m.attendance = build(c.a, c.m, cy); markFn(); draw("att"); return; }
    if (t.dataset.out){ att.out = { ...OUT, ...(att.out || {}), [t.dataset.out]: t.checked }; markFn(); return; }
    if (t.hasAttribute("data-out-style")){ att.out = { ...OUT, ...(att.out || {}), style: t.value }; markFn(); return; }
    if (t.dataset.k === "assocId" || t.dataset.k === "type" || t.dataset.k === "date") afterBasics(c, t.dataset.k);
  });
  // a new association, type or date: a list nobody has touched follows it; a list with entries stays and says so
  function afterBasics(c, k){
    const att = c.m.attendance, untouched = !att || (!att.members.some(x => x.status || x.manual || x.note) && !(att.guests || []).length);
    if (!c.m.assocId || !c.a){ if (untouched){ c.m.attendance = null; } draw("att"); draw("guests"); return; }
    if (untouched && (k !== "date" || (att && att.source === "board")) && !c.approved && (!c.m.id || att)){ c.m.attendance = build(c.a, c.m); }
    draw("att"); draw("guests");
  }

  /* ---------- the printed minutes ---------- */
  function printHtml(m, a){
    const att = m.attendance; if (!att) return null;
    const o = { ...OUT, ...(att.out || {}) }, ms = att.members || [], list = st => ms.filter(x => x.status === st);
    const tbl = (head, rows, cls) => `<table class="${cls || ""}"><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
    const ol = items => `<ol>${items.join("")}</ol>`;
    const who = src => ({ board: "أعضاء مجلس الإدارة", ga: "أعضاء الجمعية العمومية", committee: "أعضاء اللجنة", staff: "المشاركون", manual: "المشاركون" }[src] || "الأعضاء");
    let h = "";
    if (o.summary){
      const r = att.result || result(att, a, m.type), q = r.quorum && r.quorum !== "review" ? r.quorum : null;
      h += `<h2>ملخص الحضور</h2>${tbl(["المؤهلون", "الحاضرون", "المعتذرون", "الغائبون", "نسبة الحضور"].concat(q ? ["النصاب"] : []), [`<tr><td>${r.total}</td><td>${r.present}</td><td>${r.excused}</td><td>${r.absent}</td><td>${r.pct}%</td>${q ? `<td>${q === "met" ? "مكتمل" : "غير مكتمل"}${r.rule && r.rule.ref ? ` (${esc(r.rule.ref)})` : ""}</td>` : ""}</tr>`], "nd-sum")}`;
    }
    const P = list("present"), E = list("excused"), X = list("absent");
    if (o.present && P.length) h += `<h2>${who(att.source)} الحاضرون</h2>` + (o.style === "list" ? ol(P.map(x => `<li>${esc(x.name)}${x.role ? " — " + esc(x.role) : ""}</li>`))
      : tbl(["م", "الاسم", "الصفة", "الحالة"].concat(o.sign ? ["التوقيع"] : []), P.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.name)}</td><td>${esc(x.role)}</td><td>حاضر</td>${o.sign ? '<td class="sigc"></td>' : ""}</tr>`), "nd-att"));
    if (o.excused && E.length) h += `<h2>${who(att.source)} المعتذرون</h2>` + (o.style === "list" ? ol(E.map(x => `<li>${esc(x.name)}${x.role ? " — " + esc(x.role) : ""}${x.note ? ` (${esc(x.note)})` : ""}</li>`))
      : tbl(["م", "الاسم", "الصفة", "سبب الاعتذار"], E.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.name)}</td><td>${esc(x.role)}</td><td>${esc(x.note || "—")}</td></tr>`), "nd-exc"));
    if (o.absent && X.length) h += `<h2>${who(att.source)} الغائبون</h2>` + (o.style === "list" ? ol(X.map(x => `<li>${esc(x.name)}${x.role ? " — " + esc(x.role) : ""}</li>`))
      : tbl(["م", "الاسم", "الصفة"], X.map((x, i) => `<tr><td>${i + 1}</td><td>${esc(x.name)}</td><td>${esc(x.role)}</td></tr>`), "nd-abs"));
    const G = (att.guests || []).filter(g => g.status !== "absent" && g.status !== "excused");
    if (o.guests && G.length) h += `<h2>المدعوون والمشاركون الآخرون</h2>` + (o.style === "list" ? ol(G.map(g => `<li>${esc(g.name)}${g.role ? " — " + esc(g.role) : ""}${g.org ? "، " + esc(g.org) : ""}</li>`))
      : tbl(["م", "الاسم", "الصفة", "الجهة"].concat(o.sign ? ["التوقيع"] : []), G.map((g, i) => `<tr><td>${i + 1}</td><td>${esc(g.name)}</td><td>${esc(g.role)}</td><td>${esc(g.org)}</td>${o.sign ? '<td class="sigc"></td>' : ""}</tr>`), "nd-gst"));
    return h;
  }

  /* ---------- a member's record (from the association profile) ---------- */
  function memberRecord(a, meets, row){
    const key = memberKey(row), k = nkey(row.name), out = [];
    meets.filter(m => m.assocId === a.id && m.attendance).forEach(m => {
      const x = (m.attendance.members || []).find(y => y.key === key || (row.id && y.memberId === row.id) || (!(row.id && y.memberId) && sameName(y.name, row.name)));
      if (x) out.push({ m, status: x.status, role: x.role, note: x.note });
    });
    out.sort((x, y) => String(y.m.date || "").localeCompare(String(x.m.date || "")));
    const c = { present: 0, excused: 0, absent: 0 }; out.forEach(r => { if (r.status in c) c[r.status]++; });
    return { rows: out, eligible: out.length, ...c, none: out.length - c.present - c.excused - c.absent, pct: out.length ? Math.round(c.present / out.length * 1000) / 10 : 0 };
  }
  function showRecord(a, meets, row, openMeeting){
    const r = memberRecord(a, meets, row), d = document.createElement("dialog"); d.className = "ma-dlg";
    d.innerHTML = `<div class="ma-dlg-h"><div><h2>${esc(row.name)}</h2><p class="muted-text">${esc(row.role || "")} · ${esc(a.name)}</p></div><button type="button" class="as-x" data-x aria-label="${esc(T("إغلاق"))}">×</button></div>
      <div class="ma-kpis">${[["اجتماعات مؤهل لها", r.eligible, "t"], ["حضر", r.present, "p"], ["اعتذر", r.excused, "e"], ["غاب", r.absent, "a"], ["نسبة الحضور", r.pct + "%", "r"]].map(([l, v, c]) => `<div class="ma-k ma-k-${c}"><b>${v}</b><span>${T(l)}</span></div>`).join("")}</div>
      ${r.rows.length ? `<div class="og-tw"><table class="og-t"><thead><tr><th>${T("الاجتماع")}</th><th>${T("التاريخ")}</th><th>${T("الحالة")}</th><th></th></tr></thead><tbody>${r.rows.map(x => `<tr><td>${esc(x.m.type || "")}${x.m.number ? " " + esc(x.m.number) : ""}</td><td>${fmtG(x.m.date) || "—"}</td><td><span class="ma-pill ma-st-${x.status || "none"}">${T(ST[x.status] || "لم تُحدَّد")}</span>${x.note ? `<small>${esc(x.note)}</small>` : ""}</td><td><button type="button" class="linkbtn" data-open="${esc(x.m.id)}">${T("المحضر")}</button></td></tr>`).join("")}</tbody></table></div>`
        : `<p class="muted-text">${T("لا توجد اجتماعات مسجّل فيها حضور هذا العضو بعد.")}</p>`}
      <p class="muted-text">${T("تُحتسب الاجتماعات التي كان العضو ضمن قائمتها فقط، فلا يُعدّ غائباً عن اجتماعات قبل عضويته أو بعدها.")}</p>`;
    document.body.append(d); d.showModal();
    d.addEventListener("click", e => { if (e.target === d || e.target.closest("[data-x]")){ d.close(); } const o = e.target.closest("[data-open]"); if (o){ d.close(); openMeeting(o.dataset.open); } });
    d.addEventListener("close", () => d.remove());
  }

  window.MeetAtt = {
    attach(o){ ctxFn = o.ctx; markFn = o.mark || (() => {}); },
    sections, outInner, build, sameName, autoMerge, boardList: a => boardRows(a, cycles(a)[0]), stats, quorum, result, clean, printHtml, memberRecord, showRecord, memberKey, cycles, cycleFor, parseRule, source: SRC,
  };
})();
