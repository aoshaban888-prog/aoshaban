/* تنمية الموارد المالية: the pages — طلبات الدعم (list in five views, the request page, the form, payments, follow-ups and
   files), الجهات المانحة, الفرص التمويلية, المتابعة والتذكيرات, أرشيف المشاريع. Shares window.FR (js/funds.js). */
(() => {
  const R = window.FR; if (!R) return;
  const { S, esc, num, nf, money, short, fmtD, dateCell, isDay, today, days, STATUS, ORDER, pill } = R;
  const $ = id => document.getElementById(id);
  const P = (k, fb) => (window.UserPrefs && UserPrefs.get(k, fb)) ?? fb;
  const setP = (k, v) => window.UserPrefs && UserPrefs.set(k, v);
  const ico = d => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const I = { plus: ico('<path d="M12 5v14M5 12h14"/>'), up: ico('<path d="M12 16V4m0 0-4 4m4-4 4 4"/><path d="M4 20h16"/>'), down: ico('<path d="M12 4v12m0 0-4-4m4 4 4-4"/><path d="M4 20h16"/>'),
    back: ico('<path d="m9 18 6-6-6-6"/>'), file: ico('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'), clip: ico('<path d="m21 12-8.5 8.5a5 5 0 0 1-7-7L14 5a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 8"/>') };
  const canDel = x => S.admin || (x && x.createdBy === S.me);
  const ownerName = g => g.ownerName || (g.owner ? R.personName(g.owner) : "");

  /* ---------- a dialog ---------- */
  function dlg(title, html, o = {}){
    const back = document.createElement("div"); back.className = "ui-scrim";
    const box = document.createElement("div"); box.className = "ui-dialog og-dlg fr-dlg" + (o.wide ? " wide" : ""); box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", title);
    box.innerHTML = `<h2>${esc(title)}</h2>${html}`;
    document.body.append(back, box);
    let dirty = false; box.addEventListener("input", () => { dirty = true; });
    const close = async force => { if (!force && dirty && o.guard !== false && !(await UI.confirm("إغلاق النموذج دون حفظ التغييرات؟", { ok: "إغلاق دون حفظ", danger: true }))) return; back.remove(); box.remove(); o.onClose && o.onClose(); };
    back.addEventListener("click", () => close());
    box.addEventListener("keydown", e => { if (e.key === "Escape"){ e.stopPropagation(); close(); } });
    box.addEventListener("click", e => { if (e.target.closest("[data-x]")) close(); });
    setTimeout(() => { const f = box.querySelector("input:not([type=hidden]):not([disabled]), select, textarea"); f && f.focus(); }, 40);
    return { box, close };
  }
  const val = (box, n) => { const el = box.querySelector(`[name="${n}"]`); return el ? String(el.value || "").trim() : ""; };
  const opt = (v, l, cur) => `<option value="${esc(v)}"${String(v) === String(cur ?? "") ? " selected" : ""}>${esc(l)}</option>`;
  const fld = (label, inner, o = {}) => `<label class="ig-f${o.cls ? " " + o.cls : ""}"${o.attr || ""}><span>${esc(label)}${o.req ? ' <b class="req">*</b>' : ""}</span>${inner}</label>`;
  const inp = (n, v, o = {}) => `<input class="input" name="${n}" value="${esc(v ?? "")}"${o.type ? ` type="${o.type}"` : ""}${o.dir ? ` dir="${o.dir}"` : ""}${o.ph ? ` placeholder="${esc(o.ph)}"` : ""}${o.num ? ' inputmode="decimal"' : ""}${o.max ? ` maxlength="${o.max}"` : ""}${o.list ? ` list="${o.list}"` : ""}${o.ro ? " readonly" : ""}>`;
  const VIA = ["اتصال هاتفي", "البريد الإلكتروني", "واتساب", "زيارة", "اجتماع", "منصة الجهة المانحة", "خطاب رسمي", "أخرى"];
  const REASONS = ["عدم توافق المشروع مع أولويات الجهة", "انتهاء الميزانية المخصصة", "نقص في المتطلبات أو المرفقات", "عدم استيفاء الشروط", "النطاق الجغرافي خارج نطاق الجهة", "تكلفة المشروع مرتفعة", "عدم وضوح المخرجات والأثر", "تقديم بعد الموعد", "سبق دعم الجمعية في نفس الدورة"];
  const FILE_CATS = ["ملف المشروع", "الميزانية التقديرية", "خطاب طلب الدعم", "خطاب الموافقة", "خطاب الاعتذار أو الرفض", "شهادة الآيبان", "مستندات مطلوبة من الجهة المانحة", "تقرير مرحلي", "تقرير ختامي", "مرفقات أخرى"];
  const DONOR_KINDS = ["مؤسسة مانحة", "وقف", "شركة (مسؤولية اجتماعية)", "جهة حكومية", "صندوق", "بنك", "فرد", "أخرى"];
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;

  /* ================= طلبات الدعم ================= */
  const COLS = {
    no: ["رقم الطلب", g => `<b dir="ltr">${esc(g.no || "—")}</b>`, g => g.no || ""],
    assoc: ["الجمعية", g => esc(R.assocName(g) || "—"), g => R.assocName(g)],
    donor: ["الجهة المانحة", g => esc(R.donorName(g) || "—"), g => R.donorName(g)],
    project: ["المشروع", g => `<b>${esc(g.project || "—")}</b>${g.field ? `<small>${esc(g.field)}</small>` : ""}`, g => g.project || ""],
    submitted: ["تاريخ الرفع", g => dateCell(g.submittedAt), g => g.submittedAt || ""],
    requested: ["المطلوب", g => num(g.requested) ? money(g.requested, g.currency) : "—", g => num(g.requested)],
    approved: ["المعتمد", g => R.isWon(g) ? money(g.approved, g.currency) : "—", g => R.isWon(g) ? num(g.approved) : -1],
    received: ["المستلم", g => R.received(g) ? money(R.received(g), g.currency) : "—", g => R.received(g)],
    remaining: ["المتبقي", g => R.remaining(g) ? money(R.remaining(g), g.currency) : "—", g => R.remaining(g)],
    status: ["الحالة", g => pill(g.status), g => ORDER.indexOf(g.status)],
    reason: ["سبب الرفض", g => g.status === "rejected" ? esc(g.rejectReason || "—") : "—", g => g.rejectReason || ""],
    last: ["آخر متابعة", g => dateCell(g.lastFollow), g => g.lastFollow || ""],
    next: ["المتابعة القادمة", g => `<span class="${R.followLate(g) ? "fr-late" : ""}">${dateCell(g.nextFollow)}</span>`, g => g.nextFollow || "9"],
    files: ["المرفقات", g => (g.files || []).length ? `<span class="fr-nfiles">${I.clip}${(g.files || []).length}</span>` : "—", g => (g.files || []).length],
    owner: ["المسؤول", g => esc(ownerName(g) || "—"), g => ownerName(g)],
    field: ["المجال التمويلي", g => esc(g.field || "—"), g => g.field || ""],
    share: ["نسبة التمويل", g => num(g.cost) ? pct(R.isWon(g) ? num(g.approved) : num(g.requested), num(g.cost)) + "%" : "—", g => num(g.cost) ? (R.isWon(g) ? num(g.approved) : num(g.requested)) / num(g.cost) : -1],
    expected: ["الرد المتوقع", g => dateCell(g.expectedReply), g => g.expectedReply || "9"],
    actions: ["الإجراءات", g => `<span class="fr-acts"><button type="button" class="btn small ghost" data-ga="follow" data-id="${esc(g.id)}" title="تسجيل متابعة">متابعة</button><button type="button" class="btn small ghost" data-ga="edit" data-id="${esc(g.id)}">تعديل</button></span>`, null],
  };
  const WRAP = new Set(["assoc", "donor", "project", "reason", "field", "owner"]); // the other columns stay on one line
  const CDEF = ["no", "assoc", "donor", "project", "submitted", "requested", "approved", "received", "status", "reason", "last", "next", "files", "actions"];
  const vp = () => { const p = { view: "table", cols: CDEF, sort: { k: "submitted", d: -1 }, per: 20, group: false, ...P("fundsView", {}) }; p.cols = p.cols.filter(k => COLS[k]); if (!p.cols.length) p.cols = CDEF; return p; };
  const vset = o => setP("fundsView", { ...vp(), ...o });
  let page = 1;
  R.onFilter.push(() => { page = 1; });

  function sorted(list){
    const { sort } = vp(), c = COLS[sort.k]; if (!c || !c[2]) return list;
    return list.slice().sort((a, b) => { const x = c[2](a), y = c[2](b); return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "ar")) * sort.d; });
  }
  function drawRequests(box, acts){
    const id = R.qs().get("g"); if (id){ const g = R.grantBy(id); if (g){ grantPage(box, acts, g); return; } }
    acts.innerHTML = `<button class="btn" type="button" data-fx="import">${I.up}استيراد من Excel</button><button class="btn" type="button" data-fx="export">${I.down}تصدير</button><button class="btn primary" type="button" data-ga="new">${I.plus}إضافة طلب دعم</button>`;
    const v = vp(), list = sorted(R.filtered()), all = R.live().length;
    const VIEWS = [["table", "جدول"], ["cards", "بطاقات"], ["kanban", "أعمدة الحالة"], ["timeline", "زمني"], ["calendar", "تقويم"]];
    const tot = list.reduce((s, g) => ({ r: s.r + (R.isSubmitted(g) ? num(g.requested) : 0), a: s.a + (R.isWon(g) ? num(g.approved) : 0), c: s.c + R.received(g) }), { r: 0, a: 0, c: 0 });
    box.innerHTML = `${R.filterBar("frReqF")}
      <div class="fr-vbar"><div class="fu-tabs fr-views" role="tablist" aria-label="طريقة العرض">${VIEWS.map(([k, l]) => `<button type="button" role="tab" data-fv="${k}" aria-pressed="${v.view === k}">${l}</button>`).join("")}</div>
        <span class="fr-sum">${nf(list.length)} من ${nf(all)} طلباً · المطلوب ${short(tot.r)} · المعتمد ${short(tot.a)} · المستلم ${short(tot.c)}</span>
        ${v.view === "table" || v.view === "cards" ? `<label class="s-check fr-grp"><input type="checkbox" data-fg${v.group ? " checked" : ""}> تجميع حسب شهر الرفع</label>` : ""}
        ${v.view === "table" ? '<button type="button" class="btn small" data-fcols>الأعمدة</button>' : ""}</div>
      <div id="frList">${list.length ? listBody(v, list) : `<p class="ig-empty">${all ? "لا توجد طلبات تطابق التصفية." : "لا توجد طلبات دعم بعد. أضف أول طلب بزر «إضافة طلب دعم»، أو استورد ملف الإكسل الحالي."}</p>`}</div>`;
    if (v.view === "calendar" && list.length) calView(list);
  }
  function listBody(v, list){
    if (v.view === "kanban") return kanban(list);
    if (v.view === "timeline") return timeline(list);
    if (v.view === "calendar") return '<div id="frCal" class="fr-cal"></div>';
    if (v.group){
      const by = new Map(); list.forEach(g => { const k = isDay(R.subDay(g)) ? R.subDay(g).slice(0, 7) : "—"; if (!by.has(k)) by.set(k, []); by.get(k).push(g); });
      const ms = R.monthly(list, null);
      return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([k, gs]) => { const m = ms.find(x => x.ym === k) || {};
        return `<section class="fr-month"><header><h3>${k === "—" ? "بلا تاريخ رفع" : R.monthLabel(k)}</h3><span>${nf(m.n || 0)} مرفوعاً · المطلوب ${money(m.requested || 0)} · المعتمد ${money(m.approved || 0)} · المستلم ${money(m.received || 0)} · ${nf(m.won || 0)} مقبول · ${nf(m.lost || 0)} مرفوض · ${nf(m.follow || 0)} تحتاج متابعة</span></header>
          ${v.view === "cards" ? cards(gs) : table(v, gs)}</section>`; }).join("");
    }
    const n = list.length, per = v.per, pages = Math.max(1, Math.ceil(n / per)); page = Math.min(page, pages);
    const slice = v.view === "cards" || v.view === "table" ? list.slice((page - 1) * per, page * per) : list;
    return (v.view === "cards" ? cards(slice) : table(v, slice)) + (pages > 1 ? `<nav class="fr-pager" aria-label="الصفحات"><button type="button" class="btn small" data-fp="${page - 1}"${page <= 1 ? " disabled" : ""}>السابق</button><span>صفحة ${page} من ${pages}</span><button type="button" class="btn small" data-fp="${page + 1}"${page >= pages ? " disabled" : ""}>التالي</button>
      <select class="select" data-fper aria-label="عدد الطلبات في الصفحة">${[10, 20, 50, 100].map(x => opt(x, x + " في الصفحة", per)).join("")}</select></nav>` : "");
  }
  function table(v, list){
    return `<div class="og-tw"><table class="og-t fr-t"><thead><tr>${v.cols.map(k => `<th${COLS[k][2] ? ` data-fs="${k}" tabindex="0" aria-sort="${v.sort.k === k ? (v.sort.d > 0 ? "ascending" : "descending") : "none"}"` : ""}>${esc(COLS[k][0])}${v.sort.k === k ? (v.sort.d > 0 ? " ▲" : " ▼") : ""}</th>`).join("")}</tr></thead>
      <tbody>${list.map(g => `<tr data-g="${esc(g.id)}" tabindex="0" class="${R.followLate(g) ? "fr-rlate" : ""}">${v.cols.map(k => `<td${WRAP.has(k) ? " class=\"fr-w\"" : ""}>${COLS[k][1](g)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
  }
  function cards(list){
    return `<div class="fr-cards">${list.map(g => { const rec = R.received(g), ap = num(g.approved);
      return `<article class="card fr-card" data-g="${esc(g.id)}" tabindex="0"><header><span dir="ltr" class="fr-no">${esc(g.no || "")}</span>${pill(g.status)}</header>
        <h3>${esc(g.project || "—")}</h3><p class="fr-cm">${esc(R.assocName(g) || "—")} · ${esc(R.donorName(g) || "—")}</p>
        <dl><div><dt>المطلوب</dt><dd>${num(g.requested) ? money(g.requested, g.currency) : "—"}</dd></div><div><dt>المعتمد</dt><dd>${R.isWon(g) ? money(ap, g.currency) : "—"}</dd></div><div><dt>المستلم</dt><dd>${rec ? money(rec, g.currency) : "—"}</dd></div></dl>
        ${R.isWon(g) && ap ? `<div class="fr-prog sm"><i class="r" style="width:${Math.min(100, pct(rec, ap))}%"></i></div>` : ""}
        <footer><span>رُفع ${fmtD(g.submittedAt)}</span>${isDay(g.nextFollow) && R.isOpen(g) ? `<span class="${R.followLate(g) ? "fr-late" : ""}">المتابعة ${fmtD(g.nextFollow)}</span>` : ""}${(g.files || []).length ? `<span class="fr-nfiles">${I.clip}${g.files.length}</span>` : ""}</footer></article>`; }).join("")}</div>`;
  }
  function kanban(list){
    return `<p class="muted-text fr-hint">اسحب البطاقة إلى عمود آخر لتغيير حالة الطلب.</p><div class="fr-kanban">${ORDER.map(s => { const gs = list.filter(g => g.status === s);
      return `<section class="fr-kcol" data-ks="${s}" style="--c:${STATUS[s][1]}"><header><b>${esc(STATUS[s][0])}</b><span>${gs.length}</span></header><div class="fr-kbody">${gs.map(g => `<article class="fr-kcard" draggable="true" data-g="${esc(g.id)}" tabindex="0"><b>${esc(g.project || "—")}</b><small>${esc(R.assocName(g) || "—")} · ${esc(R.donorName(g) || "—")}</small><span>${num(g.requested) ? money(g.requested, g.currency) : ""}${R.followLate(g) ? ' <i class="fr-late">متابعة متأخرة</i>' : ""}</span></article>`).join("")}</div></section>`; }).join("")}</div>`;
  }
  function timeline(list){
    const ev = [];
    list.forEach(g => {
      const nm = `${g.project || "طلب"} · ${R.donorName(g) || ""}`;
      if (isDay(g.submittedAt)) ev.push({ d: g.submittedAt, g, t: "رُفع الطلب", c: STATUS.submitted[1], m: num(g.requested) ? "المطلوب " + money(g.requested, g.currency) : "", nm });
      (g.history || []).forEach(h => { if (h.to && h.to !== "submitted" && h.at) ev.push({ d: String(h.at).slice(0, 10), g, t: "الحالة: " + (STATUS[h.to] ? STATUS[h.to][0] : h.to), c: (STATUS[h.to] || STATUS.draft)[1], m: h.note || "", nm }); });
      (g.payments || []).forEach(p => { if (isDay(p.date)) ev.push({ d: p.date, g, t: "استلام دفعة", c: "#0d9488", m: money(p.amount, g.currency), nm }); });
      (g.followups || []).forEach(f => { if (isDay(f.date)) ev.push({ d: f.date, g, t: "متابعة · " + (f.via || ""), c: "#64748b", m: f.summary || "", nm }); });
    });
    ev.sort((a, b) => b.d.localeCompare(a.d));
    if (!ev.length) return '<p class="ig-empty">لا توجد أحداث مؤرخة لهذه الطلبات.</p>';
    const by = new Map(); ev.slice(0, 600).forEach(e => { const k = e.d.slice(0, 7); if (!by.has(k)) by.set(k, []); by.get(k).push(e); });
    return `<div class="fr-tl">${[...by.entries()].map(([k, es]) => `<section><h3>${R.monthLabel(k)}</h3><ol>${es.map(e => `<li style="--c:${e.c}" data-g="${esc(e.g.id)}" tabindex="0"><time>${fmtD(e.d)}</time><b>${esc(e.t)}</b><span>${esc(e.nm)}</span>${e.m ? `<small>${esc(String(e.m).slice(0, 160))}</small>` : ""}</li>`).join("")}</ol></section>`).join("")}</div>`;
  }
  function calView(list){
    const el = $("frCal"); if (!el || !window.Calendar) return;
    const evs = [];
    list.forEach(g => {
      const t = g.project || "طلب دعم";
      [["submittedAt", "رفع: "], ["expectedReply", "رد متوقع: "], ["nextFollow", "متابعة: "], ["approvedAt", "اعتماد: "], ["endDate", "انتهاء التنفيذ: "]].forEach(([k, l]) => { if (isDay(g[k])) evs.push({ key: k + ":" + g.id, date: g[k], title: l + t, color: k === "nextFollow" ? (R.followLate(g) ? "#dc2626" : "#0d9488") : (STATUS[g.status] || STATUS.draft)[1], g: g.id }); });
      (g.payments || []).forEach((p, i) => { if (isDay(p.date)) evs.push({ key: `p${i}:${g.id}`, date: p.date, title: `دفعة ${short(num(p.amount))}: ${t}`, color: "#15803d", g: g.id }); });
    });
    Calendar.render(el, { events: evs, onOpen: ev => openGrant(ev.g) });
  }
  const openGrant = id => { location.hash = "#/funds/requests?g=" + id; };

  async function chooseCols(){
    const v = vp(); let order = [...v.cols, ...Object.keys(COLS).filter(k => !v.cols.includes(k))]; const on = new Set(v.cols);
    const { box, close } = dlg("أعمدة الجدول", '<p class="muted-text">أظهر الأعمدة أو أخفها، ورتّبها بالسهمين. يُحفظ اختيارك لحسابك.</p><ul class="fr-colist"></ul><div class="ui-actions"><button class="btn primary" type="button" data-r="ok">حفظ</button><button class="btn" type="button" data-r="def">الافتراضي</button><button class="btn ghost" type="button" data-x>إلغاء</button></div>', { guard: false });
    const paint = () => { box.querySelector(".fr-colist").innerHTML = order.map((k, i) => `<li><label class="s-check"><input type="checkbox" data-k="${k}"${on.has(k) ? " checked" : ""}> ${esc(COLS[k][0])}</label><span><button type="button" class="btn small ghost" data-mv="${i}" data-d="-1" aria-label="أعلى"${i ? "" : " disabled"}>▲</button><button type="button" class="btn small ghost" data-mv="${i}" data-d="1" aria-label="أسفل"${i < order.length - 1 ? "" : " disabled"}>▼</button></span></li>`).join(""); };
    paint();
    box.addEventListener("change", e => { const k = e.target.dataset.k; if (k) e.target.checked ? on.add(k) : on.delete(k); });
    box.addEventListener("click", e => {
      const mv = e.target.closest("[data-mv]"); if (mv){ const i = +mv.dataset.mv, j = i + +mv.dataset.d; [order[i], order[j]] = [order[j], order[i]]; paint(); return; }
      const r = e.target.closest("[data-r]"); if (!r) return;
      vset({ cols: r.dataset.r === "def" ? CDEF : order.filter(k => on.has(k)) }); close(true); R.draw();
    });
  }

  /* ---------- the request form ---------- */
  function grantForm(g, preset){
    return new Promise(res => {
      const v = { currency: "SAR", status: "draft", ...(preset || {}), ...(g || {}) }, isNew = !g;
      const donors = S.donors.filter(d => !d.archived || d.id === v.donorId).sort((a, b) => a.name.localeCompare(b.name, "ar"));
      const rec = g ? R.received(g) : 0;
      const ppl = R.people();
      const html = `<form novalidate class="fr-form">
        <fieldset><legend>البيانات الأساسية</legend>
          <div class="lf-row">${fld("رقم الطلب", `<input class="input" value="${esc(v.no || "يُنشأ تلقائياً عند الحفظ")}" readonly dir="${v.no ? "ltr" : "rtl"}">`)}${fld("الحالة", `<select class="select" name="status">${ORDER.map(k => opt(k, STATUS[k][0], v.status)).join("")}</select>`)}</div>
          <div class="lf-row">${fld("الجمعية", `<select class="select" name="assocId"><option value="">— اختر الجمعية —</option>${R.assocs().map(a => opt(a.id, a.name, v.assocId)).join("")}${v.assocId === "" && v.assocName ? opt("", v.assocName + " (غير مسجلة)", "") : ""}</select>`, { req: true })}
            ${fld("الجهة المانحة", `<select class="select" name="donorId"><option value="">— اختر الجهة —</option>${donors.map(d => opt(d.id, d.name, v.donorId)).join("")}<option value="__new">+ جهة مانحة جديدة…</option></select>`, { req: true })}</div>
          <div class="fr-newdonor" hidden>${fld("اسم الجهة المانحة الجديدة", inp("newDonor", "", { max: 200, ph: "تُضاف إلى قاعدة الجهات المانحة" }))}</div>
          <div class="lf-row">${fld("اسم المشروع", inp("project", v.project, { max: 300 }), { req: true })}${fld("المجال التمويلي", inp("field", v.field, { max: 120, list: "frFields" }))}</div>
          ${fld("وصف مختصر للمشروع", `<textarea class="input" name="desc" rows="2" maxlength="3000">${esc(v.desc || "")}</textarea>`)}
          <div class="lf-row">${fld("المسؤول عن المتابعة", `<input class="input" name="ownerName" list="frPeople" value="${esc(ownerName(v))}" maxlength="120" placeholder="اكتب الاسم أو اختر">`)}${fld("رقم الطلب لدى الجهة المانحة", inp("donorRef", v.donorRef, { dir: "ltr", max: 120 }))}</div>
          ${fld("رابط الطلب لدى الجهة المانحة", inp("donorUrl", v.donorUrl, { dir: "ltr", type: "url", ph: "https://" }))}
        </fieldset>
        <fieldset><legend>البيانات المالية</legend>
          <div class="lf-row three">${fld("إجمالي تكلفة المشروع", inp("cost", v.cost || "", { num: true }))}${fld("مبلغ الدعم المطلوب", inp("requested", v.requested || "", { num: true }))}${fld("العملة", `<select class="select" name="currency">${Object.entries(R.CUR).map(([k, l]) => opt(k, `${l} (${k})`, v.currency)).join("")}</select>`)}</div>
          <div class="fr-when-won">
            <div class="lf-row three">${fld("مبلغ الدعم المعتمد", inp("approved", v.approved || "", { num: true }))}${fld("تاريخ اعتماد الدعم", inp("approvedAt", v.approvedAt, { type: "date" }))}${fld("المستلم حتى الآن", `<input class="input" value="${esc(money(rec, v.currency))}" readonly title="يُحسب من الدفعات">`)}</div>
            ${fld("شروط التمويل", `<textarea class="input" name="fundTerms" rows="2" maxlength="3000">${esc(v.fundTerms || "")}</textarea>`)}
            ${isNew ? `<div class="lf-row">${fld("مبلغ مستلم مبدئياً (اختياري)", inp("firstPay", "", { num: true, ph: "يُسجَّل كأول دفعة" }))}${fld("تاريخ الاستلام", inp("firstPayDate", "", { type: "date" }))}</div>` : '<p class="muted-text fr-note">سجّل المبالغ المستلمة من «تسجيل دفعة» في صفحة الطلب؛ يُحسب المستلم والمتبقي تلقائياً.</p>'}
          </div>
          <p class="fr-calc" aria-live="polite"></p>
        </fieldset>
        <fieldset><legend>البيانات الزمنية</legend>
          <div class="lf-row three">${fld("تاريخ رفع المشروع", inp("submittedAt", v.submittedAt, { type: "date" }))}${fld("تاريخ الرد المتوقع", inp("expectedReply", v.expectedReply, { type: "date" }))}${fld("تاريخ المتابعة القادمة", inp("nextFollow", v.nextFollow, { type: "date" }))}</div>
          <div class="lf-row three">${fld("تاريخ آخر متابعة", inp("lastFollow", v.lastFollow, { type: "date" }))}${fld("تاريخ استلام الدعم", `<input class="input" value="${esc(g && R.lastPayDay(g) ? fmtD(R.lastPayDay(g)) : "من تاريخ آخر دفعة")}" readonly>`)}${fld("تاريخ انتهاء تنفيذ المشروع", inp("endDate", v.endDate, { type: "date" }))}</div>
        </fieldset>
        <fieldset class="fr-when-lost"><legend>بيانات الرفض</legend>
          <div class="lf-row">${fld("تاريخ الرفض", inp("rejectedAt", v.rejectedAt, { type: "date" }))}${fld("سبب الرفض", inp("rejectReason", v.rejectReason, { list: "frReasons", max: 200 }))}</div>
          ${fld("تفاصيل وملاحظات الرفض", `<textarea class="input" name="rejectNotes" rows="2" maxlength="3000">${esc(v.rejectNotes || "")}</textarea>`)}
          <div class="lf-row">${fld("إمكانية إعادة التقديم", `<select class="select" name="reapply">${opt("", "—", v.reapply)}${opt("yes", "نعم", v.reapply)}${opt("maybe", "ربما بعد التعديل", v.reapply)}${opt("no", "لا", v.reapply)}</select>`)}${fld("تاريخ إعادة التقديم المتوقع", inp("reapplyDate", v.reapplyDate, { type: "date" }))}</div>
        </fieldset>
        ${!isNew ? fld("ملاحظة على تغيير الحالة (تُحفظ في السجل الزمني)", inp("statusNote", "", { max: 500 }), { cls: "fr-stnote", attr: " hidden" }) : ""}
        <datalist id="frReasons">${REASONS.map(x => `<option value="${esc(x)}">`).join("")}</datalist>
        <datalist id="frFields">${[...new Set([...S.grants.map(x => x.field), ...S.donors.flatMap(d => d.fields || [])].filter(Boolean))].slice(0, 80).map(x => `<option value="${esc(x)}">`).join("")}</datalist>
        <datalist id="frPeople">${ppl.map(p => `<option value="${esc(p.name)}">`).join("")}</datalist>
        <div class="ui-actions"><button class="btn primary" type="submit">${isNew ? "حفظ الطلب" : "حفظ التعديلات"}</button><button class="btn" type="button" data-x>إلغاء</button></div></form>`;
      const { box, close } = dlg(isNew ? "إضافة طلب دعم" : "تعديل طلب الدعم " + (v.no || ""), html, { wide: true, onClose: () => res(null) });
      const f = box.querySelector("form"), st = f.status;
      const sync = () => {
        const s = st.value, won = R.WON.includes(s) || (s === "closed" && num(f.approved.value) > 0);
        box.querySelector(".fr-when-won").hidden = !won && s !== "closed"; box.querySelector(".fr-when-lost").hidden = s !== "rejected";
        const sn = box.querySelector(".fr-stnote"); if (sn) sn.hidden = s === v.status;
        box.querySelector(".fr-newdonor").hidden = f.donorId.value !== "__new";
        const cost = num(f.cost.value), req = num(f.requested.value), ap = num(f.approved.value), msg = [];
        if (cost && req) msg.push(`نسبة الدعم المطلوب من تكلفة المشروع: ${pct(req, cost)}%`);
        if (won && cost && ap) msg.push(`نسبة التمويل المعتمد: ${pct(ap, cost)}%`);
        if (won && ap) msg.push(`المتبقي غير المستلم: ${money(Math.max(0, ap - rec - num(f.firstPay ? f.firstPay.value : 0)), f.currency.value)}`);
        if (req && cost && req > cost) msg.push("⚠ المبلغ المطلوب أكبر من تكلفة المشروع");
        if (ap && req && ap > req) msg.push("⚠ المعتمد أكبر من المطلوب");
        box.querySelector(".fr-calc").textContent = msg.join(" · ");
      };
      sync(); box.addEventListener("input", sync); box.addEventListener("change", sync);
      f.addEventListener("submit", async e => {
        e.preventDefault();
        const o = {}; ["status", "assocId", "project", "field", "desc", "donorRef", "donorUrl", "currency", "fundTerms", "submittedAt", "expectedReply", "nextFollow", "lastFollow", "endDate", "approvedAt", "rejectedAt", "rejectReason", "rejectNotes", "reapply", "reapplyDate"].forEach(k => { o[k] = val(box, k); });
        ["cost", "requested", "approved"].forEach(k => { o[k] = num(val(box, k)); });
        let donorId = f.donorId.value;
        if (!o.project){ UI.toast("اكتب اسم المشروع", "err"); f.project.focus(); return; }
        if (!o.assocId && !(v.assocName && !v.assocId)){ UI.toast("اختر الجمعية", "err"); f.assocId.focus(); return; }
        if (donorId === "__new"){ const n = val(box, "newDonor"); if (!n){ UI.toast("اكتب اسم الجهة المانحة الجديدة", "err"); f.newDonor.focus(); return; } const ex = R.findDonor(n); donorId = ex ? ex.id : await R.saveDonor(null, { name: n.slice(0, 200) }); if (ex) UI.toast("الجهة موجودة مسبقاً، رُبط الطلب بها"); }
        if (!donorId){ UI.toast("اختر الجهة المانحة", "err"); f.donorId.focus(); return; }
        for (const k of ["submittedAt", "expectedReply", "nextFollow", "lastFollow", "endDate", "approvedAt", "rejectedAt", "reapplyDate"]) if (o[k] && !isDay(o[k])){ UI.toast("تاريخ غير صحيح", "err"); return; }
        if (["cost", "requested", "approved"].some(k => o[k] < 0)){ UI.toast("المبالغ لا تكون سالبة", "err"); return; }
        if (!R.PRE.includes(o.status) && !o.submittedAt) o.submittedAt = v.submittedAt || today();
        if ((o.status === "accepted" || o.status === "partial") && !o.approved){ UI.toast("اكتب مبلغ الدعم المعتمد", "err"); f.approved.focus(); return; }
        if (o.status === "rejected" && !o.rejectReason){ UI.toast("اكتب سبب الرفض", "err"); f.rejectReason.focus(); return; }
        if (o.status !== "rejected"){ ["rejectedAt", "rejectReason", "rejectNotes", "reapply", "reapplyDate"].forEach(k => { if (!v[k]) delete o[k]; }); }
        const on = val(box, "ownerName"), pp = ppl.find(p => p.name === on || p.email === on);
        o.ownerName = on; o.owner = pp ? pp.email : ""; o.donorId = donorId; o.donorName = (R.donorBy(donorId) || {}).name || "";
        if (o.assocId) o.assocName = (window.Assocs && Assocs.byId(o.assocId) || {}).name || ""; else delete o.assocId;
        if (preset && preset.opportunityId && isNew) o.opportunityId = preset.opportunityId;
        const fp = f.firstPay ? num(f.firstPay.value) : 0;
        if (fp > 0) o.payments = [{ id: R.uid(), amount: fp, date: isDay(val(box, "firstPayDate")) ? val(box, "firstPayDate") : today(), method: "", note: "مبلغ مبدئي عند إدخال الطلب", by: S.me, at: R.now() }];
        const btn = f.querySelector('[type="submit"]'); btn.disabled = true;
        try { const id = await R.saveGrant(g ? g.id : null, o, val(box, "statusNote")); UI.toast(isNew ? "حُفظ طلب الدعم" : "حُفظت التعديلات"); res(id); close(true); }
        catch (er){ console.error(er); UI.toast("تعذّر الحفظ: " + (er.code === "permission-denied" ? "لا تملك الصلاحية" : "حاول مرة أخرى"), "err"); btn.disabled = false; }
      });
    });
  }
  R.grantForm = grantForm;

  /* ---------- status change (kanban drag, the request page) ---------- */
  async function setStatus(g, s){
    if (g.status === s) return;
    if (s === "rejected" || ((s === "accepted" || s === "partial") && !num(g.approved))){ UI.toast("أكمل بيانات الحالة الجديدة ثم احفظ"); return grantForm({ ...g, status: s }, null); }
    // the form handles the fields some statuses need; a plain move asks only for a note
    const r = await UI.prompt(`نقل «${g.project}» إلى «${STATUS[s][0]}»؟`, { title: "تغيير الحالة", ok: "تغيير الحالة", note: "", placeholder: "ملاحظة (اختياري) تُحفظ في السجل الزمني" });
    if (!r) return;
    const patch = { status: s }; if (!R.PRE.includes(s) && !isDay(g.submittedAt)) patch.submittedAt = today();
    try { await R.saveGrant(g.id, patch, r.note); UI.toast("تغيّرت الحالة"); } catch { UI.toast("تعذّر تغيير الحالة", "err"); }
  }

  /* ---------- the request page ---------- */
  let gtab = "overview";
  function grantPage(box, acts, g){
    const rec = R.received(g), ap = num(g.approved), rem = R.remaining(g), d = R.donorBy(g.donorId);
    acts.innerHTML = "";
    const TABS = [["overview", "البيانات"], ["payments", `الدفعات <i>${(g.payments || []).length}</i>`], ["files", `المرفقات <i>${(g.files || []).length}</i>`], ["follow", `المتابعات <i>${(g.followups || []).length}</i>`], ["history", "السجل الزمني"]];
    box.innerHTML = `<header class="ig-rbar"><button class="btn small ghost" type="button" data-ga="back">${I.back}طلبات الدعم</button></header>
      <section class="card fr-hero" style="--c:${STATUS[g.status][1]}"><div><p class="fr-no" dir="ltr">${esc(g.no || "")}</p><h1>${esc(g.project || "—")}</h1>
        <p>${esc(R.assocName(g) || "—")} · ${d ? `<button type="button" class="linkbtn" data-ga="donor" data-id="${esc(d.id)}">${esc(d.name)}</button>` : esc(g.donorName || "—")}${g.field ? " · " + esc(g.field) : ""}</p>
        <div class="fr-hp">${pill(g.status)}${g.archived ? '<span class="fr-pill" style="--c:#64748b">مؤرشف</span>' : ""}${R.needsFollow(g) ? '<span class="fr-pill" style="--c:#d97706">تحتاج متابعة</span>' : ""}</div></div>
        <div class="actions"><select class="select" data-gst aria-label="تغيير الحالة">${ORDER.map(k => opt(k, "الحالة: " + STATUS[k][0], g.status)).join("")}</select>
          <button class="btn small" type="button" data-ga="edit" data-id="${esc(g.id)}">تعديل</button><button class="btn small" type="button" data-ga="follow" data-id="${esc(g.id)}">تسجيل متابعة</button>
          ${R.isWon(g) ? `<button class="btn small primary" type="button" data-ga="pay" data-id="${esc(g.id)}">تسجيل دفعة</button>` : ""}
          <button class="btn small ghost" type="button" data-ga="${g.archived ? "unarch" : "arch"}" data-id="${esc(g.id)}">${g.archived ? "استعادة من الأرشيف" : "نقل إلى الأرشيف"}</button>
          ${canDel(g) ? `<button class="btn small ghost danger-text" type="button" data-ga="del" data-id="${esc(g.id)}">حذف</button>` : ""}</div></section>
      <div class="fr-kpis sm">
        <div class="fr-kpi"><b>${num(g.requested) ? money(g.requested, g.currency) : "—"}</b><span>المطلوب</span>${num(g.cost) ? `<small>${pct(num(g.requested), num(g.cost))}% من التكلفة ${money(g.cost, g.currency)}</small>` : ""}</div>
        <div class="fr-kpi ok"><b>${R.isWon(g) ? money(ap, g.currency) : "—"}</b><span>المعتمد</span>${R.isWon(g) && num(g.cost) ? `<small>${pct(ap, num(g.cost))}% من التكلفة</small>` : ""}</div>
        <div class="fr-kpi ok"><b>${rec ? money(rec, g.currency) : "—"}</b><span>المستلم فعلياً</span>${ap ? `<small>${pct(rec, ap)}% من المعتمد</small>` : ""}</div>
        <div class="fr-kpi ${rem ? "warn" : ""}"><b>${rem ? money(rem, g.currency) : "—"}</b><span>المتبقي غير المستلم</span></div>
        <div class="fr-kpi ${R.followLate(g) ? "bad" : ""}"><b>${fmtD(g.nextFollow)}</b><span>المتابعة القادمة</span>${isDay(g.nextFollow) ? `<small>${days(g.nextFollow) < 0 ? `متأخرة ${-days(g.nextFollow)} يوماً` : days(g.nextFollow) === 0 ? "اليوم" : `بعد ${days(g.nextFollow)} يوماً`}</small>` : ""}</div>
      </div>
      <div class="fu-tabs og-ptabs">${TABS.map(([k, l]) => `<button type="button" data-gt="${k}" aria-pressed="${gtab === k}">${l}</button>`).join("")}</div>
      <div class="og-pbody">${gtab === "payments" ? payTab(g) : gtab === "files" ? filesTab(g) : gtab === "follow" ? followTab(g) : gtab === "history" ? histTab(g) : overview(g)}</div>`;
  }
  function overview(g){
    const row = (k, v) => v ? `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>` : "";
    return `<div class="og-two"><section class="card"><div class="card-h"><h2>البيانات الأساسية</h2></div><dl class="og-info">
        ${row("رقم الطلب", `<span dir="ltr">${esc(g.no || "")}</span>`)}${row("الجمعية", esc(R.assocName(g)))}${row("الجهة المانحة", esc(R.donorName(g)))}${row("المجال التمويلي", esc(g.field))}${row("المسؤول عن المتابعة", esc(ownerName(g)))}
        ${row("رقم الطلب لدى الجهة", `<span dir="ltr">${esc(g.donorRef || "")}</span>`)}${g.donorUrl ? row("رابط الطلب لدى الجهة", `<a href="${esc(g.donorUrl)}" target="_blank" rel="noopener" dir="ltr" class="link">${esc(g.donorUrl.replace(/^https?:\/\//, "").slice(0, 50))}</a>`) : ""}
        ${row("العملة", esc(R.CUR[g.currency] || g.currency))}</dl>${g.desc ? `<h3 class="og-h3">وصف المشروع</h3><p class="pj-desc">${esc(g.desc)}</p>` : ""}
        ${g.fundTerms ? `<h3 class="og-h3">شروط التمويل</h3><p class="pj-desc">${esc(g.fundTerms)}</p>` : ""}</section>
      <section class="card"><div class="card-h"><h2>التواريخ</h2></div><dl class="og-info">
        ${row("تاريخ رفع المشروع", dateCell(g.submittedAt))}${row("آخر متابعة", dateCell(g.lastFollow))}${row("الرد المتوقع", dateCell(g.expectedReply))}${row("المتابعة القادمة", dateCell(g.nextFollow))}
        ${row("اعتماد الدعم", dateCell(g.approvedAt))}${row("استلام الدعم (آخر دفعة)", dateCell(R.lastPayDay(g)))}${row("انتهاء تنفيذ المشروع", dateCell(g.endDate))}</dl>
        ${g.status === "rejected" ? `<h3 class="og-h3">بيانات الرفض</h3><dl class="og-info">${row("تاريخ الرفض", dateCell(g.rejectedAt))}${row("السبب", esc(g.rejectReason))}${row("التفاصيل", esc(g.rejectNotes))}${row("إعادة التقديم", esc({ yes: "ممكنة", maybe: "ربما بعد التعديل", no: "غير ممكنة" }[g.reapply] || ""))}${row("موعد إعادة التقديم", dateCell(g.reapplyDate))}</dl>` : ""}</section></div>`;
  }
  function payTab(g){
    const ps = (g.payments || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date))), rec = R.received(g);
    return `<section class="card og-sec"><div class="card-h"><h2>الدفعات المستلمة</h2>${R.isWon(g) ? `<button type="button" class="btn small primary" data-ga="pay" data-id="${esc(g.id)}">${I.plus}تسجيل دفعة</button>` : '<span class="muted-text">تُسجَّل الدفعات بعد قبول الطلب.</span>'}</div>
      ${num(g.approved) ? `<div class="fr-prog"><i class="r" style="width:${Math.min(100, pct(rec, num(g.approved)))}%"></i></div><p class="muted-text">المستلم ${money(rec, g.currency)} من المعتمد ${money(g.approved, g.currency)} · المتبقي ${money(R.remaining(g), g.currency)}</p>` : ""}
      ${ps.length ? `<div class="og-tw"><table class="og-t"><thead><tr><th>التاريخ</th><th>المبلغ</th><th>طريقة الاستلام</th><th>ملاحظة</th><th>سجّلها</th><th></th></tr></thead><tbody>${ps.map(p => `<tr><td>${dateCell(p.date)}</td><td><b>${money(p.amount, g.currency)}</b></td><td>${esc(p.method || "—")}</td><td>${esc(p.note || "—")}</td><td>${esc(R.personName(p.by) || "")}</td>
        <td>${S.admin || p.by === S.me ? `<button type="button" class="btn small ghost danger-text" data-ga="unpay" data-id="${esc(g.id)}" data-p="${esc(p.id)}">حذف</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted-text">لا توجد دفعات بعد.</p>'}</section>`;
  }
  function filesTab(g){
    const fs = g.files || [], byCat = FILE_CATS.map(c => [c, fs.filter(f => (f.cat || "مرفقات أخرى") === c)]).filter(([, l]) => l.length);
    return `<section class="card og-sec"><div class="card-h"><h2>المرفقات</h2><button type="button" class="btn small primary" data-ga="upload" data-id="${esc(g.id)}">${I.plus}إرفاق ملفات</button></div>
      <p class="muted-text">PDF وWord وExcel والصور. الملفات حتى 700 ك.ب تُحفظ داخل قاعدة البيانات المحمية ولا يراها إلا من يملك صلاحية القسم؛ الأكبر تُرفع إلى Cloudinary إن كان مفعّلاً.</p>
      ${byCat.length ? byCat.map(([c, l]) => `<h3 class="og-h3">${esc(c)}</h3><ul class="fr-files">${l.map(f => fileRow(f, g)).join("")}</ul>`).join("") : '<p class="ig-empty">لا توجد مرفقات بعد.</p>'}</section>`;
  }
  const fsize = n => n > 1048576 ? (n / 1048576).toFixed(1) + " م.ب" : Math.max(1, Math.round(n / 1024)) + " ك.ب";
  function fileRow(f, g, extra){
    return `<li>${I.file}<button type="button" class="linkbtn" data-fo="${esc(f.id)}" data-gid="${esc(g ? g.id : "")}" data-did="${esc(extra || "")}">${esc(f.name)}</button><small>${f.size ? fsize(f.size) : ""}${f.url ? " · Cloudinary" : ""} · ${esc(R.personName(f.by) || "")} · ${fmtD(String(f.at || "").slice(0, 10))}</small>
      <span class="fr-facts"><button type="button" class="btn small ghost" data-fd="${esc(f.id)}" data-gid="${esc(g ? g.id : "")}" data-did="${esc(extra || "")}">تحميل</button>
      ${S.admin || f.by === S.me ? `<button type="button" class="btn small ghost" data-frp="${esc(f.id)}" data-gid="${esc(g ? g.id : "")}" data-did="${esc(extra || "")}">استبدال</button><button type="button" class="btn small ghost danger-text" data-frm="${esc(f.id)}" data-gid="${esc(g ? g.id : "")}" data-did="${esc(extra || "")}">حذف</button>` : ""}</span></li>`;
  }
  function followTab(g){
    const fs = (g.followups || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)));
    return `<section class="card og-sec"><div class="card-h"><h2>سجل المتابعة</h2><button type="button" class="btn small primary" data-ga="follow" data-id="${esc(g.id)}">${I.plus}تسجيل متابعة</button></div>
      ${fs.length ? `<ol class="fr-flog">${fs.map(f => `<li><header><b>${fmtD(f.date)}</b><span>${esc(f.via || "")}${f.person ? " · مع " + esc(f.person) : ""}</span>${f.result ? `<span class="fr-pill" style="--c:#475569">${esc(f.result)}</span>` : ""}</header>
        ${f.summary ? `<p>${esc(f.summary)}</p>` : ""}${f.next || f.nextDate ? `<p class="fr-next">الإجراء القادم: ${esc(f.next || "—")}${isDay(f.nextDate) ? " · " + fmtD(f.nextDate) : ""}${f.taskId ? ' · <span class="muted-text">مهمة في المهام</span>' : ""}</p>` : ""}<small>${esc(R.personName(f.by) || "")}</small></li>`).join("")}</ol>` : '<p class="muted-text">لا توجد متابعات مسجلة.</p>'}</section>`;
  }
  function histTab(g){
    const hs = (g.history || []).slice().reverse();
    return `<section class="card og-sec"><div class="card-h"><h2>السجل الزمني لتغييرات الحالة</h2></div>${hs.length ? `<ol class="fr-hist">${hs.map(h => `<li style="--c:${(STATUS[h.to] || STATUS.draft)[1]}"><b>${h.from ? `${esc((STATUS[h.from] || [h.from])[0])} ← ` : ""}${esc((STATUS[h.to] || [h.to])[0])}</b><span>${fmtD(String(h.at).slice(0, 10))} · ${esc(R.personName(h.by) || "")}</span>${h.note ? `<p>${esc(h.note)}</p>` : ""}</li>`).join("")}</ol>` : '<p class="muted-text">لا توجد تغييرات بعد.</p>'}
      <p class="muted-text og-note">أُنشئ ${fmtD(String(g.createdAt || "").slice(0, 10))} بواسطة ${esc(R.personName(g.createdBy) || "")}${g.importedAt ? " (مستورد من Excel)" : ""} · آخر تعديل ${fmtD(String(g.updatedAt || "").slice(0, 10))}</p></section>`;
  }

  /* ---------- payments, follow-ups, files ---------- */
  async function addPayment(g){
    const rem = R.remaining(g);
    const { box, close } = dlg("تسجيل دفعة مستلمة", `<form novalidate><div class="lf-row">${fld("المبلغ المستلم", inp("amount", rem || "", { num: true }), { req: true })}${fld("تاريخ الاستلام", inp("date", today(), { type: "date" }), { req: true })}</div>
      ${fld("طريقة الاستلام", `<select class="select" name="method">${["", "تحويل بنكي", "شيك", "نقداً", "عيني", "أخرى"].map(x => opt(x, x || "—", "")).join("")}</select>`)}${fld("ملاحظة", inp("note", "", { max: 300 }))}
      <p class="muted-text">المعتمد ${money(g.approved, g.currency)} · المستلم ${money(R.received(g), g.currency)} · المتبقي ${money(rem, g.currency)}</p>
      <div class="ui-actions"><button class="btn primary" type="submit">حفظ الدفعة</button><button class="btn" type="button" data-x>إلغاء</button></div></form>`);
    box.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault(); const a = num(val(box, "amount")), d = val(box, "date");
      if (!(a > 0)){ UI.toast("اكتب مبلغاً صحيحاً", "err"); return; } if (!isDay(d)){ UI.toast("اختر تاريخ الاستلام", "err"); return; }
      if (a > rem + 0.5 && !(await UI.confirm(`المبلغ أكبر من المتبقي (${money(rem, g.currency)}). تسجيله رغم ذلك؟`, { ok: "تسجيل" }))) return;
      try { await R.saveGrant(g.id, { payments: [...(g.payments || []), { id: R.uid(), amount: a, date: d, method: val(box, "method"), note: val(box, "note"), by: S.me, at: R.now() }] }); R.audit("fund.payment", g.id, g.no, money(a, g.currency)); UI.toast("سُجّلت الدفعة"); close(true); }
      catch { UI.toast("تعذّر الحفظ", "err"); }
    });
  }
  async function removePayment(g, pid){
    const p = (g.payments || []).find(x => x.id === pid); if (!p) return;
    if (!(await UI.confirm(`حذف دفعة ${money(p.amount, g.currency)} بتاريخ ${fmtD(p.date)}؟`, { ok: "حذف", danger: true }))) return;
    const ps = g.payments.filter(x => x.id !== pid), patch = { payments: ps };
    if ((g.status === "recvFull" || g.status === "recvPartial") && !ps.length) patch.status = "awaitPay"; else if (g.status === "recvFull") patch.status = "recvPartial";
    try { await R.saveGrant(g.id, patch, "حذف دفعة"); R.audit("fund.unpay", g.id, g.no, money(p.amount, g.currency)); UI.toast("حُذفت الدفعة"); } catch { UI.toast("تعذّر الحذف", "err"); }
  }
  async function addFollow(g){
    const canTask = !!(window.Tasks && Tasks.db), task = g.taskId && window.Tasks && Tasks.byId && Tasks.byId.get(g.taskId);
    const { box, close } = dlg("تسجيل متابعة: " + (g.project || ""), `<form novalidate><div class="lf-row">${fld("تاريخ المتابعة", inp("date", today(), { type: "date" }), { req: true })}${fld("وسيلة التواصل", `<select class="select" name="via">${VIA.map(x => opt(x, x, "")).join("")}</select>`)}</div>
      <div class="lf-row">${fld("الشخص الذي تم التواصل معه", inp("person", (R.donorBy(g.donorId) || {}).contactName || "", { max: 120 }))}${fld("نتيجة المتابعة", inp("result", "", { max: 120, list: "frResults" }))}</div>
      ${fld("ملخص التواصل", `<textarea class="input" name="summary" rows="3" maxlength="3000"></textarea>`)}
      <div class="lf-row">${fld("الإجراء القادم", inp("next", "", { max: 200 }))}${fld("موعد المتابعة القادمة", inp("nextDate", R.addDays(today(), 7), { type: "date" }))}</div>
      ${fld("تحديث حالة الطلب", `<select class="select" name="status">${ORDER.map(k => opt(k, STATUS[k][0], g.status)).join("")}</select>`)}
      ${canTask ? `<label class="s-check"><input type="checkbox" name="task" checked> ${task && task.status !== "done" ? "تحديث مهمة المتابعة الموجودة في «المهام» (دون إنشاء مهمة مكررة)" : "إنشاء مهمة في «المهام» للإجراء القادم (تظهر في التقويم)"}</label>` : ""}
      <datalist id="frResults">${["تم الرد", "لا يوجد رد", "طلب مستندات إضافية", "قيد الدراسة", "وعد بالرد", "تم القبول", "تم الاعتذار"].map(x => `<option value="${x}">`).join("")}</datalist>
      <div class="ui-actions"><button class="btn primary" type="submit">حفظ المتابعة</button><button class="btn" type="button" data-x>إلغاء</button></div></form>`, { wide: true });
    box.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault(); const d = val(box, "date"), nd = val(box, "nextDate");
      if (!isDay(d)){ UI.toast("اختر تاريخ المتابعة", "err"); return; }
      const fu = { id: R.uid(), date: d, via: val(box, "via"), person: val(box, "person"), result: val(box, "result"), summary: val(box, "summary"), next: val(box, "next"), nextDate: isDay(nd) ? nd : "", by: S.me, at: R.now() };
      const patch = { followups: [...(g.followups || []), fu], lastFollow: [g.lastFollow, d].filter(isDay).sort().pop(), nextFollow: fu.nextDate || "" };
      const s = val(box, "status"); if (s !== g.status) patch.status = s;
      if (s === "rejected" || ((s === "accepted" || s === "partial") && !num(g.approved))){ UI.toast("لهذه الحالة بيانات إضافية: ستُفتح صفحة التعديل بعد الحفظ"); delete patch.status; }
      const btn = box.querySelector('[type="submit"]'); btn.disabled = true;
      try {
        if (canTask && box.querySelector('[name="task"]') && box.querySelector('[name="task"]').checked && (fu.next || fu.nextDate)){
          const title = `متابعة طلب دعم ${g.no || ""}: ${fu.next || g.project}`.slice(0, 300), desc = `المشروع: ${g.project}\nالجمعية: ${R.assocName(g)}\nالجهة المانحة: ${R.donorName(g)}\n${fu.summary ? "آخر تواصل: " + fu.summary : ""}`;
          try {
            if (task && task.status !== "done" && task.status !== "cancelled") await Tasks.update(task.id, { title, due: fu.nextDate || task.due || null, description: desc.slice(0, 20000) });
            else patch.taskId = await Tasks.create({ title, due: fu.nextDate || null, description: desc.slice(0, 20000), scope: "work", status: "waiting", tags: ["تنمية الموارد"] });
            fu.taskId = patch.taskId || g.taskId;
          } catch (er){ console.warn("fund task", er); UI.toast("حُفظت المتابعة، وتعذّر إنشاء المهمة (تحتاج صلاحية قسم المهام)", "err"); }
        }
        await R.saveGrant(g.id, patch, fu.result ? "متابعة: " + fu.result : "");
        UI.toast("سُجّلت المتابعة"); close(true);
        if (s !== g.status && !patch.status) grantForm({ ...g, ...patch, status: s }, null);
      } catch (er){ console.error(er); UI.toast("تعذّر الحفظ", "err"); btn.disabled = false; }
    });
  }
  function pickFiles(multiple){ return new Promise(res => { const i = document.createElement("input"); i.type = "file"; i.multiple = !!multiple; i.accept = ".pdf,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx,.png,.jpg,.jpeg,.gif,.webp,.heic,.txt"; i.onchange = () => res([...i.files]); i.click(); }); }
  async function upload(target, isDonor){
    const { box, close } = dlg("إرفاق ملفات", `<form novalidate>${fld("نوع المرفق", `<select class="select" name="cat">${(isDonor ? ["دليل الجهة أو شروطها", "نموذج التقديم", "اتفاقية أو مذكرة تفاهم", "مرفقات أخرى"] : FILE_CATS).map(x => opt(x, x, "")).join("")}</select>`)}
      <p class="muted-text">يمكنك اختيار أكثر من ملف: PDF وWord وExcel والصور.</p><p class="fr-upst" aria-live="polite"></p>
      <div class="ui-actions"><button class="btn primary" type="submit">اختيار الملفات ورفعها</button><button class="btn" type="button" data-x>إغلاق</button></div></form>`, { guard: false });
    box.querySelector("form").addEventListener("submit", async e => {
      e.preventDefault(); const files = await pickFiles(true); if (!files.length) return;
      const cat = val(box, "cat"), st = box.querySelector(".fr-upst"), added = []; let fail = 0;
      for (const [i, file] of files.entries()){
        st.textContent = `جارٍ رفع ${i + 1} من ${files.length}: ${file.name}`;
        try { const s = await R.storeFile(file, isDonor ? { donorId: target.id } : { grantId: target.id, donorId: target.donorId || "", assocId: target.assocId || "" }); added.push({ id: R.uid(), cat, name: file.name.slice(0, 200), type: file.type || "", size: file.size, ...s, by: S.me, at: R.now() }); }
        catch (er){ fail++; UI.toast(file.name + ": " + R.fileErr(er), "err"); }
      }
      if (added.length){
        const fresh = isDonor ? R.donorBy(target.id) : R.grantBy(target.id), list = [...((fresh || target).files || []), ...added];
        try { if (isDonor) await R.saveDonor(target.id, { files: list }); else await R.saveGrant(target.id, { files: list }); UI.toast(`أُرفق ${added.length} ملف${fail ? ` وتعذّر ${fail}` : ""}`); close(true); }
        catch { UI.toast("تعذّر حفظ المرفقات", "err"); }
      } else st.textContent = "";
    });
  }
  function fileCtx(el){
    const gid = el.dataset.gid, did = el.dataset.did, owner = gid ? R.grantBy(gid) : R.donorBy(did), id = el.dataset.fo || el.dataset.fd || el.dataset.frp || el.dataset.frm;
    return { owner, isDonor: !gid, f: owner && (owner.files || []).find(x => x.id === id) };
  }
  async function replaceFile(c){
    const [file] = await pickFiles(false); if (!file) return;
    try {
      const s = await R.storeFile(file, c.isDonor ? { donorId: c.owner.id } : { grantId: c.owner.id, donorId: c.owner.donorId || "", assocId: c.owner.assocId || "" });
      const list = c.owner.files.map(x => x.id === c.f.id ? { ...x, name: file.name.slice(0, 200), type: file.type || "", size: file.size, fileId: s.fileId || null, url: s.url || null, by: S.me, at: R.now() } : x);
      if (c.isDonor) await R.saveDonor(c.owner.id, { files: list }); else await R.saveGrant(c.owner.id, { files: list });
      await R.dropFile(c.f); UI.toast("استُبدل الملف");
    } catch (er){ UI.toast(R.fileErr(er), "err"); }
  }
  async function removeFile(c){
    if (!(await UI.confirm(`حذف المرفق «${c.f.name}»؟ لا يمكن التراجع.`, { ok: "حذف", danger: true }))) return;
    const list = c.owner.files.filter(x => x.id !== c.f.id);
    try { if (c.isDonor) await R.saveDonor(c.owner.id, { files: list }); else await R.saveGrant(c.owner.id, { files: list }); await R.dropFile(c.f); UI.toast("حُذف المرفق"); } catch { UI.toast("تعذّر الحذف", "err"); }
  }
  async function delGrant(g){
    if (!(await UI.confirm(`حذف طلب الدعم «${g.project}» (${g.no}) نهائياً مع دفعاته ومتابعاته ومرفقاته؟ يمكنك بدلاً من ذلك نقله إلى الأرشيف.`, { ok: "حذف نهائي", danger: true }))) return;
    try { await Promise.all((g.files || []).map(R.dropFile)); await S.db.collection("fundGrants").doc(g.id).delete(); R.audit("fund.delete", g.id, g.no + " · " + g.project, ""); UI.toast("حُذف الطلب"); location.hash = "#/funds/requests"; }
    catch { UI.toast("تعذّر الحذف", "err"); }
  }

  /* ================= الجهات المانحة ================= */
  let dQ = "", dKind = "";
  const donorStats = d => { const gs = S.grants.filter(g => g.donorId === d.id); return { gs, n: gs.filter(R.isSubmitted).length, req: gs.filter(R.isSubmitted).reduce((s, g) => s + num(g.requested), 0), app: gs.filter(R.isWon).reduce((s, g) => s + num(g.approved), 0), rec: gs.reduce((s, g) => s + R.received(g), 0), won: gs.filter(R.isWon).length, lost: gs.filter(R.isLost).length }; };
  function drawDonors(box, acts){
    const id = R.qs().get("d"); if (id){ const d = R.donorBy(id); if (d){ donorPage(box, d); return; } }
    acts.innerHTML = `<button class="btn primary" type="button" data-da="new">${I.plus}إضافة جهة مانحة</button>`;
    const q = R.norm(dQ), list = S.donors.filter(d => !d.archived && (!dKind || d.kind === dKind) && (!q || R.norm([d.name, d.kind, (d.fields || []).join(" "), d.geo, d.contactName].join(" ")).includes(q))).sort((a, b) => a.name.localeCompare(b.name, "ar"));
    const open = d => isDay(d.openDate) && isDay(d.closeDate) && today() >= d.openDate && today() <= d.closeDate;
    box.innerHTML = `<div class="fr-fbar"><div class="rq-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input class="input" id="frDQ" type="search" value="${esc(dQ)}" placeholder="ابحث باسم الجهة أو المجال أو النطاق" aria-label="بحث في الجهات المانحة"></div>
      <select class="select" id="frDK" aria-label="التصنيف"><option value="">كل التصنيفات</option>${DONOR_KINDS.map(k => opt(k, k, dKind)).join("")}</select><span class="fr-sum">${list.length} جهة</span></div>
      ${list.length ? `<div class="og-tw"><table class="og-t fr-t"><thead><tr><th>الجهة المانحة</th><th>التصنيف</th><th>المجالات</th><th>التقديم</th><th>الطلبات</th><th>المطلوب</th><th>المعتمد</th><th>المستلم</th></tr></thead><tbody>${list.map(d => { const s = donorStats(d);
        return `<tr data-d="${esc(d.id)}" tabindex="0"><td><b>${esc(d.name)}</b>${d.contactName ? `<small>${esc(d.contactName)}</small>` : ""}</td><td>${esc(d.kind || "—")}</td><td>${esc((d.fields || []).slice(0, 3).join("، ") || "—")}</td>
          <td>${isDay(d.closeDate) ? `${open(d) ? '<span class="fr-pill" style="--c:#16a34a">مفتوح</span> ' : ""}<small>يغلق ${fmtD(d.closeDate)}</small>` : "—"}</td><td>${s.n}${s.won ? `<small>${s.won} مقبول</small>` : ""}</td><td>${s.req ? short(s.req) : "—"}</td><td>${s.app ? short(s.app) : "—"}</td><td>${s.rec ? short(s.rec) : "—"}</td></tr>`; }).join("")}</tbody></table></div>`
        : `<p class="ig-empty">${S.donors.length ? "لا توجد جهات تطابق البحث." : "لا توجد جهات مانحة بعد. أضف أول جهة، أو استورد ملف الإكسل من صفحة طلبات الدعم فتُضاف جهاته تلقائياً."}</p>`}
      ${S.donors.some(d => d.archived) ? `<p class="muted-text og-note">${S.donors.filter(d => d.archived).length} جهة مؤرشفة تظهر في «أرشيف المشاريع».</p>` : ""}`;
  }
  function donorPage(box, d){
    const s = donorStats(d), row = (k, v) => v ? `<div><dt>${esc(k)}</dt><dd>${v}</dd></div>` : "";
    const link = u => u ? `<a href="${esc(/^https?:/i.test(u) ? u : "https://" + u)}" target="_blank" rel="noopener" dir="ltr" class="link">${esc(u.replace(/^https?:\/\//, "").slice(0, 60))}</a>` : "";
    const gfiles = s.gs.flatMap(g => (g.files || []).map(f => ({ f, g })));
    box.innerHTML = `<header class="ig-rbar"><button class="btn small ghost" type="button" data-da="back">${I.back}الجهات المانحة</button></header>
      <section class="card fr-hero"><div><h1>${esc(d.name)}</h1><p>${esc(d.kind || "")}${d.geo ? " · " + esc(d.geo) : ""}</p>${(d.fields || []).length ? `<div class="fr-hp">${d.fields.map(x => `<span class="fr-tag">${esc(x)}</span>`).join("")}</div>` : ""}</div>
        <div class="actions"><button class="btn small primary" type="button" data-da="grant" data-id="${esc(d.id)}">${I.plus}طلب دعم لهذه الجهة</button><button class="btn small" type="button" data-da="edit" data-id="${esc(d.id)}">تعديل</button>
          <button class="btn small ghost" type="button" data-da="${d.archived ? "unarch" : "arch"}" data-id="${esc(d.id)}">${d.archived ? "استعادة" : "أرشفة"}</button>${canDel(d) && !s.gs.length ? `<button class="btn small ghost danger-text" type="button" data-da="del" data-id="${esc(d.id)}">حذف</button>` : ""}</div></section>
      <div class="fr-kpis sm"><div class="fr-kpi"><b>${s.n}</b><span>طلبات مرفوعة</span><small>${s.won} مقبول · ${s.lost} مرفوض</small></div><div class="fr-kpi"><b>${money(s.req)}</b><span>إجمالي المطلوب</span></div>
        <div class="fr-kpi ok"><b>${money(s.app)}</b><span>إجمالي المعتمد</span></div><div class="fr-kpi ok"><b>${money(s.rec)}</b><span>إجمالي المستلم</span></div><div class="fr-kpi"><b>${s.won + s.lost ? pct(s.won, s.won + s.lost) + "%" : "—"}</b><span>نسبة القبول</span></div></div>
      <div class="og-two"><section class="card"><div class="card-h"><h2>بيانات الجهة</h2></div><dl class="og-info">
        ${row("الموقع الإلكتروني", link(d.website))}${row("رابط التقديم", link(d.applyUrl))}${row("النطاق الجغرافي", esc(d.geo))}${row("مسؤول التواصل", esc(d.contactName))}${row("رقم التواصل", d.phone ? `<a href="tel:${esc(d.phone)}" dir="ltr" class="link">${esc(d.phone)}</a>` : "")}${row("البريد الإلكتروني", d.email ? `<a href="mailto:${esc(d.email)}" dir="ltr" class="link">${esc(d.email)}</a>` : "")}
        ${row("فتح التقديم", dateCell(d.openDate))}${row("إغلاق التقديم", dateCell(d.closeDate))}</dl>
        ${d.terms ? `<h3 class="og-h3">شروط ومتطلبات التقديم</h3><p class="pj-desc">${esc(d.terms)}</p>` : ""}${d.notes ? `<h3 class="og-h3">ملاحظات</h3><p class="pj-desc">${esc(d.notes)}</p>` : ""}</section>
      <section class="card"><div class="card-h"><h2>المرفقات</h2><button type="button" class="btn small" data-da="upload" data-id="${esc(d.id)}">${I.plus}إرفاق</button></div>
        ${(d.files || []).length ? `<ul class="fr-files">${d.files.map(f => fileRow(f, null, d.id)).join("")}</ul>` : '<p class="muted-text">لا توجد مرفقات للجهة.</p>'}
        ${gfiles.length ? `<h3 class="og-h3">مرفقات طلبات الدعم لهذه الجهة</h3><ul class="fr-files">${gfiles.map(({ f, g }) => fileRow(f, g)).join("")}</ul>` : ""}</section></div>
      <section class="card og-sec"><div class="card-h"><h2>سجل المشاريع والطلبات المرفوعة لهذه الجهة</h2></div>
        ${s.gs.length ? `<div class="og-tw"><table class="og-t fr-t"><thead><tr><th>رقم الطلب</th><th>المشروع</th><th>الجمعية</th><th>تاريخ الرفع</th><th>المطلوب</th><th>المعتمد</th><th>المستلم</th><th>الحالة</th></tr></thead><tbody>${s.gs.sort((a, b) => String(b.submittedAt || "").localeCompare(String(a.submittedAt || ""))).map(g => `<tr data-g="${esc(g.id)}" tabindex="0"><td dir="ltr">${esc(g.no || "")}</td><td><b>${esc(g.project)}</b></td><td>${esc(R.assocName(g))}</td><td>${dateCell(g.submittedAt)}</td><td>${money(g.requested, g.currency)}</td><td>${R.isWon(g) ? money(g.approved, g.currency) : "—"}</td><td>${R.received(g) ? money(R.received(g), g.currency) : "—"}</td><td>${pill(g.status)}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted-text">لم يُرفع لهذه الجهة أي طلب بعد.</p>'}</section>`;
  }
  function donorForm(d){
    return new Promise(res => {
      const v = d || {};
      const html = `<form novalidate><div class="lf-row">${fld("اسم الجهة المانحة", inp("name", v.name, { max: 200 }), { req: true })}${fld("تصنيف الجهة", `<select class="select" name="kind">${opt("", "—", v.kind)}${DONOR_KINDS.map(k => opt(k, k, v.kind)).join("")}</select>`)}</div>
        <div class="lf-row">${fld("الموقع الإلكتروني", inp("website", v.website, { dir: "ltr", ph: "https://" }))}${fld("رابط التقديم على الدعم", inp("applyUrl", v.applyUrl, { dir: "ltr", ph: "https://" }))}</div>
        <div class="lf-row">${fld("المجالات التي تدعمها (افصل بفاصلة)", inp("fields", (v.fields || []).join("، "), { max: 500, ph: "تعليم، شباب، تنمية مجتمعية" }))}${fld("النطاق الجغرافي للدعم", inp("geo", v.geo, { max: 200, ph: "مثال: منطقة مكة المكرمة" }))}</div>
        ${fld("شروط ومتطلبات التقديم", `<textarea class="input" name="terms" rows="3" maxlength="5000">${esc(v.terms || "")}</textarea>`)}
        <div class="lf-row three">${fld("اسم مسؤول التواصل", inp("contactName", v.contactName, { max: 120 }))}${fld("رقم التواصل", inp("phone", v.phone, { dir: "ltr", max: 40, type: "tel" }))}${fld("البريد الإلكتروني", inp("email", v.email, { dir: "ltr", max: 160, type: "email" }))}</div>
        <div class="lf-row">${fld("موعد فتح التقديم", inp("openDate", v.openDate, { type: "date" }))}${fld("موعد إغلاق التقديم", inp("closeDate", v.closeDate, { type: "date" }))}</div>
        ${fld("ملاحظات خاصة بالجهة", `<textarea class="input" name="notes" rows="2" maxlength="5000">${esc(v.notes || "")}</textarea>`)}
        <p class="muted-text">المرفقات تُضاف من صفحة الجهة بعد الحفظ.</p>
        <div class="ui-actions"><button class="btn primary" type="submit">حفظ</button><button class="btn" type="button" data-x>إلغاء</button></div></form>`;
      const { box, close } = dlg(d ? "تعديل الجهة المانحة" : "إضافة جهة مانحة", html, { wide: true, onClose: () => res(null) });
      box.querySelector("form").addEventListener("submit", async e => {
        e.preventDefault(); const o = {}; ["name", "kind", "website", "applyUrl", "geo", "terms", "contactName", "phone", "email", "openDate", "closeDate", "notes"].forEach(k => { o[k] = val(box, k); });
        o.fields = val(box, "fields").split(/[,،;\n]/).map(x => x.trim()).filter(Boolean).slice(0, 30);
        if (!o.name){ UI.toast("اكتب اسم الجهة", "err"); return; }
        if (o.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(o.email)){ UI.toast("البريد الإلكتروني غير صحيح", "err"); return; }
        if (o.openDate && o.closeDate && o.closeDate < o.openDate){ UI.toast("موعد الإغلاق قبل موعد الفتح", "err"); return; }
        const dup = R.findDonor(o.name); if (dup && (!d || dup.id !== d.id)){ UI.toast("هذه الجهة مسجلة مسبقاً، فتحت لك صفحتها", "err"); close(true); location.hash = "#/funds/donors?d=" + dup.id; return; }
        try { const id = await R.saveDonor(d ? d.id : null, o); UI.toast("حُفظت الجهة"); res(id); close(true); } catch { UI.toast("تعذّر الحفظ", "err"); }
      });
    });
  }

  /* ================= الفرص التمويلية ================= */
  const OST = { upcoming: ["لم يفتح بعد", "#64748b"], open: ["مفتوحة", "#16a34a"], soon: ["تغلق قريباً", "#d97706"], applied: ["تم التقديم", "#2563eb"], closed: ["مغلقة", "#475569"] };
  const oState = o => o.status === "applied" || o.status === "closed" ? o.status : isDay(o.deadline) && days(o.deadline) < 0 ? "closed" : isDay(o.openDate) && days(o.openDate) > 0 ? "upcoming" : isDay(o.deadline) && days(o.deadline) <= 14 ? "soon" : "open";
  let oF = "";
  function drawOpps(box, acts){
    acts.innerHTML = `<button class="btn primary" type="button" data-oa="new">${I.plus}إضافة فرصة تمويلية</button>`;
    const list = S.opps.filter(o => !o.archived && (!oF || oState(o) === oF)).sort((a, b) => (["closed", "applied"].includes(oState(a)) - ["closed", "applied"].includes(oState(b))) || String(a.deadline || "9").localeCompare(String(b.deadline || "9")));
    box.innerHTML = `<div class="fr-fbar"><div class="fu-tabs">${[["", "الكل"], ...Object.entries(OST).map(([k, [l]]) => [k, l])].map(([k, l]) => `<button type="button" data-of="${k}" aria-pressed="${oF === k}">${l} <i>${S.opps.filter(o => !o.archived && (!k || oState(o) === k)).length}</i></button>`).join("")}</div></div>
      ${list.length ? `<div class="fr-cards">${list.map(o => { const st = oState(o), left = isDay(o.deadline) ? days(o.deadline) : null, d = R.donorBy(o.donorId);
        return `<article class="card fr-card fr-opp"><header><span class="fr-pill" style="--c:${OST[st][1]}">${OST[st][0]}</span>${left !== null && st !== "closed" && st !== "applied" ? `<b class="fr-left ${left <= 7 ? "bad" : left <= 14 ? "warn" : ""}">${left === 0 ? "يغلق اليوم" : `${left} يوماً متبقية`}</b>` : ""}</header>
          <h3>${esc(o.name)}</h3><p class="fr-cm">${esc(d ? d.name : o.donorName || "—")}${o.field ? " · " + esc(o.field) : ""}</p>
          <dl><div><dt>فتح التقديم</dt><dd>${fmtD(o.openDate)}</dd></div><div><dt>الموعد النهائي</dt><dd>${fmtD(o.deadline)}</dd></div><div><dt>قيمة التمويل</dt><dd>${num(o.amount) ? money(o.amount) : "—"}</dd></div></dl>
          ${(o.eligible || []).length ? `<p class="fr-elig">المؤهلة: ${o.eligible.map(id => esc((window.Assocs && Assocs.byId(id) || {}).name || "")).filter(Boolean).join("، ")}</p>` : ""}
          ${o.terms ? `<p class="fr-terms">${esc(o.terms.slice(0, 220))}${o.terms.length > 220 ? "…" : ""}</p>` : ""}${(o.files || []).length ? `<p class="fr-nfiles">${I.clip}${o.files.length} مرفق</p>` : ""}
          <footer>${o.applyUrl ? `<a class="btn small ghost" href="${esc(o.applyUrl)}" target="_blank" rel="noopener">رابط التقديم</a>` : ""}<button type="button" class="btn small primary" data-oa="convert" data-id="${esc(o.id)}">تحويل إلى طلب دعم</button><button type="button" class="btn small ghost" data-oa="edit" data-id="${esc(o.id)}">تعديل</button>${canDel(o) ? `<button type="button" class="btn small ghost danger-text" data-oa="del" data-id="${esc(o.id)}">حذف</button>` : ""}</footer>
          ${(o.grantIds || []).length ? `<p class="muted-text">حُوّلت إلى ${o.grantIds.length} طلب دعم</p>` : ""}</article>`; }).join("")}</div>` : `<p class="ig-empty">${S.opps.length ? "لا توجد فرص بهذه الحالة." : "لا توجد فرص تمويلية بعد. سجّل الفرص المعلنة لمتابعة مواعيدها قبل الإغلاق."}</p>`}`;
  }
  function oppForm(o){
    return new Promise(res => {
      const v = o || { status: "" }, el = new Set(v.eligible || []);
      const html = `<form novalidate><div class="lf-row">${fld("اسم الفرصة", inp("name", v.name, { max: 200 }), { req: true })}${fld("الجهة المانحة", `<select class="select" name="donorId"><option value="">—</option>${S.donors.filter(d => !d.archived).map(d => opt(d.id, d.name, v.donorId)).join("")}</select>`)}</div>
        <div class="lf-row three">${fld("مجال التمويل", inp("field", v.field, { max: 120 }))}${fld("قيمة التمويل المتاحة", inp("amount", v.amount || "", { num: true }))}${fld("الحالة", `<select class="select" name="status">${opt("", "تلقائية حسب المواعيد", v.status)}${opt("applied", "تم التقديم", v.status)}${opt("closed", "مغلقة", v.status)}</select>`)}</div>
        <div class="lf-row">${fld("تاريخ فتح التقديم", inp("openDate", v.openDate, { type: "date" }))}${fld("الموعد النهائي للتقديم", inp("deadline", v.deadline, { type: "date" }))}</div>
        ${fld("رابط التقديم", inp("applyUrl", v.applyUrl, { dir: "ltr", ph: "https://" }))}${fld("شروط التقديم", `<textarea class="input" name="terms" rows="3" maxlength="5000">${esc(v.terms || "")}</textarea>`)}
        <fieldset><legend>الجمعيات المؤهلة للتقديم</legend><div class="fr-chk">${R.assocs().map(a => `<label class="s-check"><input type="checkbox" name="el" value="${esc(a.id)}"${el.has(a.id) ? " checked" : ""}> ${esc(a.name)}</label>`).join("") || '<p class="muted-text">لا توجد جمعيات مسجلة.</p>'}</div></fieldset>
        <div class="ui-actions"><button class="btn primary" type="submit">حفظ</button><button class="btn" type="button" data-x>إلغاء</button></div></form>`;
      const { box, close } = dlg(o ? "تعديل الفرصة التمويلية" : "إضافة فرصة تمويلية", html, { wide: true, onClose: () => res(null) });
      box.querySelector("form").addEventListener("submit", async e => {
        e.preventDefault(); const p = {}; ["name", "donorId", "field", "status", "openDate", "deadline", "applyUrl", "terms"].forEach(k => { p[k] = val(box, k); }); p.amount = num(val(box, "amount"));
        p.eligible = [...box.querySelectorAll('[name="el"]:checked')].map(x => x.value); p.donorName = (R.donorBy(p.donorId) || {}).name || "";
        if (!p.name){ UI.toast("اكتب اسم الفرصة", "err"); return; } if (p.openDate && p.deadline && p.deadline < p.openDate){ UI.toast("الموعد النهائي قبل تاريخ الفتح", "err"); return; }
        try { if (o) await S.db.collection("fundOpps").doc(o.id).set({ ...p, updatedAt: R.now(), updatedBy: S.me }, { merge: true }); else await S.db.collection("fundOpps").add({ ...p, files: [], grantIds: [], archived: false, createdBy: S.me, createdAt: R.now(), updatedAt: R.now() }); UI.toast("حُفظت الفرصة"); res(true); close(true); }
        catch { UI.toast("تعذّر الحفظ", "err"); }
      });
    });
  }
  async function convertOpp(o){
    let assocId = (o.eligible || []).length === 1 ? o.eligible[0] : "";
    const id = await grantForm(null, { donorId: o.donorId || "", field: o.field || "", project: o.name, requested: num(o.amount) || "", status: "draft", desc: o.terms ? "شروط الفرصة: " + o.terms.slice(0, 2000) : "", assocId, opportunityId: o.id });
    if (!id) return;
    try { await S.db.collection("fundOpps").doc(o.id).set({ status: "applied", grantIds: [...(o.grantIds || []), id], updatedAt: R.now(), updatedBy: S.me }, { merge: true }); } catch {}
    openGrant(id);
  }

  /* ================= المتابعة والتذكيرات ================= */
  function drawFollow(box, acts){
    acts.innerHTML = "";
    const td = today(), open = R.live().filter(g => R.isOpen(g) && !R.PRE.includes(g.status));
    const bucket = g => !isDay(g.nextFollow) ? "none" : g.nextFollow < td ? "late" : g.nextFollow === td ? "today" : days(g.nextFollow) <= 7 ? "week" : "later";
    const B = [["late", "متأخرة عن موعد المتابعة", "bad"], ["today", "متابعات اليوم", "warn"], ["week", "خلال 7 أيام", ""], ["later", "لاحقاً", ""], ["none", "بلا موعد متابعة", ""]];
    const rows = gs => `<div class="og-tw"><table class="og-t fr-t"><thead><tr><th>المشروع</th><th>الجمعية</th><th>الجهة المانحة</th><th>الحالة</th><th>آخر متابعة</th><th>المتابعة القادمة</th><th>آخر تواصل</th><th></th></tr></thead><tbody>${gs.map(g => { const lf = (g.followups || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
      return `<tr data-g="${esc(g.id)}" tabindex="0"><td><b>${esc(g.project)}</b><small dir="ltr">${esc(g.no || "")}</small></td><td>${esc(R.assocName(g))}</td><td>${esc(R.donorName(g))}</td><td>${pill(g.status)}</td><td>${dateCell(g.lastFollow)}</td>
        <td class="${R.followLate(g) ? "fr-late" : ""}">${dateCell(g.nextFollow)}${isDay(g.nextFollow) && g.nextFollow < td ? `<small>متأخرة ${-days(g.nextFollow)} يوماً</small>` : ""}</td><td>${lf ? esc((lf.summary || lf.result || lf.via || "").slice(0, 80)) : '<span class="muted-text">لا يوجد</span>'}</td>
        <td><button type="button" class="btn small" data-ga="follow" data-id="${esc(g.id)}">تسجيل متابعة</button></td></tr>`; }).join("")}</tbody></table></div>`;
    const recent = R.live().flatMap(g => (g.followups || []).map(f => ({ f, g }))).sort((a, b) => String(b.f.date).localeCompare(String(a.f.date))).slice(0, 25);
    const reply = open.filter(g => R.STUDY.includes(g.status) && isDay(g.expectedReply) && g.expectedReply < td);
    box.innerHTML = `<div class="fr-kpis sm">${B.map(([k, l, c]) => `<div class="fr-kpi ${open.some(g => bucket(g) === k) ? c : ""}"><b>${open.filter(g => bucket(g) === k).length}</b><span>${l}</span></div>`).join("")}<div class="fr-kpi ${reply.length ? "warn" : ""}"><b>${reply.length}</b><span>تجاوزت موعد الرد المتوقع</span></div></div>
      <p class="muted-text og-note">مواعيد المتابعة تظهر في «التقويم الموحد»، وتُرسل إلى Google Calendar ضمن «الاستحقاقات والمواعيد» إن كان الربط مفعّلاً. ويمكن عند تسجيل المتابعة إنشاء مهمة واحدة للطلب في «المهام» تُحدَّث في كل متابعة دون تكرار.</p>
      ${B.map(([k, l]) => { const gs = open.filter(g => bucket(g) === k).sort((a, b) => String(a.nextFollow || "9").localeCompare(String(b.nextFollow || "9"))); return gs.length ? `<section class="card og-sec fr-fsec ${k}"><div class="card-h"><h2>${l} <i>${gs.length}</i></h2></div>${rows(gs)}</section>` : ""; }).join("") || '<p class="ig-empty">لا توجد طلبات مرفوعة مفتوحة تحتاج متابعة.</p>'}
      ${reply.length ? `<section class="card og-sec"><div class="card-h"><h2>تجاوزت موعد الرد المتوقع</h2></div>${rows(reply)}</section>` : ""}
      <section class="card og-sec"><div class="card-h"><h2>آخر المتابعات المسجلة</h2></div>${recent.length ? `<ol class="fr-flog">${recent.map(({ f, g }) => `<li data-g="${esc(g.id)}" tabindex="0"><header><b>${fmtD(f.date)}</b><span>${esc(g.project)} · ${esc(R.donorName(g))}</span><span>${esc(f.via || "")}${f.person ? " · " + esc(f.person) : ""}</span></header>${f.summary ? `<p>${esc(f.summary.slice(0, 240))}</p>` : ""}</li>`).join("")}</ol>` : '<p class="muted-text">لا توجد متابعات بعد.</p>'}</section>`;
  }

  /* ================= أرشيف المشاريع ================= */
  function drawArchive(box, acts){
    acts.innerHTML = "";
    const list = R.filtered({ all: true }).filter(g => g.archived || ["closed", "recvFull", "rejected"].includes(g.status)).sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || "")));
    const ad = S.donors.filter(d => d.archived), ao = S.opps.filter(o => o.archived);
    box.innerHTML = `${R.filterBar("frArcF")}
      ${list.length ? `<div class="og-tw"><table class="og-t fr-t"><thead><tr><th>رقم الطلب</th><th>المشروع</th><th>الجمعية</th><th>الجهة المانحة</th><th>الحالة</th><th>المعتمد</th><th>المستلم</th><th>آخر تحديث</th><th></th></tr></thead><tbody>${list.map(g => `<tr data-g="${esc(g.id)}" tabindex="0"><td dir="ltr">${esc(g.no || "")}</td><td><b>${esc(g.project)}</b></td><td>${esc(R.assocName(g))}</td><td>${esc(R.donorName(g))}</td><td>${pill(g.status)}${g.archived ? ' <span class="fr-pill" style="--c:#64748b">مؤرشف</span>' : ""}</td><td>${R.isWon(g) ? money(g.approved, g.currency) : "—"}</td><td>${R.received(g) ? money(R.received(g), g.currency) : "—"}</td><td>${dateCell(String(g.updatedAt || "").slice(0, 10))}</td>
        <td>${g.archived ? `<button type="button" class="btn small" data-ga="unarch" data-id="${esc(g.id)}">استعادة</button>` : ""}</td></tr>`).join("")}</tbody></table></div>` : '<p class="ig-empty">لا توجد طلبات منتهية أو مؤرشفة في هذه التصفية.</p>'}
      ${ad.length ? `<section class="card og-sec"><div class="card-h"><h2>جهات مانحة مؤرشفة</h2></div><ul class="fr-alist">${ad.map(d => `<li><button type="button" class="linkbtn" data-d="${esc(d.id)}">${esc(d.name)}</button><button type="button" class="btn small" data-da="unarch" data-id="${esc(d.id)}">استعادة</button></li>`).join("")}</ul></section>` : ""}
      ${ao.length ? `<section class="card og-sec"><div class="card-h"><h2>فرص مؤرشفة</h2></div><ul class="fr-alist">${ao.map(o => `<li><span>${esc(o.name)}</span><button type="button" class="btn small" data-oa="unarch" data-id="${esc(o.id)}">استعادة</button></li>`).join("")}</ul></section>` : ""}`;
  }

  R.PG.requests = drawRequests; R.PG.donors = drawDonors; R.PG.opportunities = drawOpps; R.PG.followups = drawFollow; R.PG.archive = drawArchive;

  /* ---------- events ---------- */
  const inV = e => e.target.closest && e.target.closest("#frView, #frActs");
  document.addEventListener("click", async e => {
    if (!inV(e)) return;
    const t = e.target;
    const fo = t.closest("[data-fo]"); if (fo){ const c = fileCtx(fo); if (c.f) R.openFile(c.f); return; }
    const fd = t.closest("[data-fd]"); if (fd){ const c = fileCtx(fd); if (c.f) R.openFile(c.f, true); return; }
    const frp = t.closest("[data-frp]"); if (frp){ const c = fileCtx(frp); if (c.f) replaceFile(c); return; }
    const frm = t.closest("[data-frm]"); if (frm){ const c = fileCtx(frm); if (c.f) removeFile(c); return; }
    const ga = t.closest("[data-ga]");
    if (ga){ const k = ga.dataset.ga, g = R.grantBy(ga.dataset.id || R.qs().get("g"));
      if (k === "new") grantForm(null).then(id => { if (id) openGrant(id); });
      if (k === "back") location.hash = "#/funds/requests";
      if (k === "edit" && g) grantForm(g);
      if (k === "follow" && g) addFollow(g);
      if (k === "pay" && g) addPayment(g);
      if (k === "unpay" && g) removePayment(g, ga.dataset.p);
      if (k === "upload" && g) upload(g, false);
      if (k === "del" && g) delGrant(g);
      if (k === "donor") location.hash = "#/funds/donors?d=" + ga.dataset.id;
      if ((k === "arch" || k === "unarch") && g){ try { await R.saveGrant(g.id, { archived: k === "arch" }); R.audit(k === "arch" ? "fund.archive" : "fund.restore", g.id, g.no, ""); UI.toast(k === "arch" ? "نُقل إلى الأرشيف" : "استُعيد"); } catch { UI.toast("تعذّر الحفظ", "err"); } }
      return; }
    const da = t.closest("[data-da]");
    if (da){ const k = da.dataset.da, d = R.donorBy(da.dataset.id);
      if (k === "new") donorForm(null).then(id => { if (id) location.hash = "#/funds/donors?d=" + id; });
      if (k === "back") location.hash = "#/funds/donors";
      if (k === "edit" && d) donorForm(d);
      if (k === "upload" && d) upload(d, true);
      if (k === "grant" && d) grantForm(null, { donorId: d.id }).then(id => { if (id) openGrant(id); });
      if ((k === "arch" || k === "unarch") && d){ try { await R.saveDonor(d.id, { archived: k === "arch" }); UI.toast(k === "arch" ? "أُرشفت الجهة" : "استُعيدت الجهة"); if (k === "arch") location.hash = "#/funds/donors"; } catch { UI.toast("تعذّر الحفظ", "err"); } }
      if (k === "del" && d && (await UI.confirm(`حذف الجهة «${d.name}» نهائياً؟`, { ok: "حذف", danger: true }))){ try { await Promise.all((d.files || []).map(R.dropFile)); await S.db.collection("fundDonors").doc(d.id).delete(); R.audit("fund.donorDelete", d.id, d.name, ""); location.hash = "#/funds/donors"; UI.toast("حُذفت الجهة"); } catch { UI.toast("تعذّر الحذف", "err"); } }
      return; }
    const oa = t.closest("[data-oa]");
    if (oa){ const k = oa.dataset.oa, o = S.opps.find(x => x.id === oa.dataset.id);
      if (k === "new") oppForm(null); if (k === "edit" && o) oppForm(o); if (k === "convert" && o) convertOpp(o);
      if (k === "unarch" && o) S.db.collection("fundOpps").doc(o.id).set({ archived: false }, { merge: true });
      if (k === "del" && o && (await UI.confirm(`حذف الفرصة «${o.name}»؟`, { ok: "حذف", danger: true }))){ try { await S.db.collection("fundOpps").doc(o.id).delete(); UI.toast("حُذفت الفرصة"); } catch { UI.toast("تعذّر الحذف", "err"); } }
      return; }
    const of = t.closest("[data-of]"); if (of){ oF = of.dataset.of; R.draw(); return; }
    const fv = t.closest("[data-fv]"); if (fv){ vset({ view: fv.dataset.fv }); page = 1; R.draw(); return; }
    if (t.closest("[data-fcols]")){ chooseCols(); return; }
    const fs = t.closest("th[data-fs]"); if (fs){ const v = vp(); vset({ sort: { k: fs.dataset.fs, d: v.sort.k === fs.dataset.fs ? -v.sort.d : 1 } }); R.draw(); return; }
    const fp = t.closest("[data-fp]"); if (fp && !fp.disabled){ page = +fp.dataset.fp; R.draw(); $("frView").scrollIntoView({ block: "start" }); return; }
    const gt = t.closest("[data-gt]"); if (gt){ gtab = gt.dataset.gt; R.draw(); return; }
    if (t.closest("button, a, input, select, label")) return;
    const row = t.closest("[data-g]"); if (row){ openGrant(row.dataset.g); return; }
    const dr = t.closest("[data-d]"); if (dr){ location.hash = "#/funds/donors?d=" + dr.dataset.d; }
  });
  document.addEventListener("keydown", e => {
    if (e.key !== "Enter" || !e.target.closest || !e.target.closest("#frView")) return;
    if (e.target.matches("th[data-fs]")){ e.target.click(); return; }
    const row = e.target.matches("[data-g], [data-d]") ? e.target : null; if (row) row.click();
  });
  document.addEventListener("change", e => {
    if (!inV(e)) return; const t = e.target;
    if (t.matches("[data-fg]")){ vset({ group: t.checked }); R.draw(); }
    if (t.matches("[data-fper]")){ vset({ per: +t.value }); page = 1; R.draw(); }
    if (t.matches("[data-gst]")){ const g = R.grantBy(R.qs().get("g")); const s = t.value; t.value = g.status; if (g) setStatus(g, s); }
    if (t.id === "frDK"){ dKind = t.value; R.draw(); }
  });
  document.addEventListener("input", e => { if (e.target.id === "frDQ"){ dQ = e.target.value; clearTimeout(drawDonors._t); drawDonors._t = setTimeout(() => { R.draw(); const q = $("frDQ"); if (q){ q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }, 200); } });
  // kanban drag and drop
  let dragId = null;
  document.addEventListener("dragstart", e => { const c = e.target.closest && e.target.closest(".fr-kcard"); if (!c) return; dragId = c.dataset.g; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragId); c.classList.add("drag"); });
  document.addEventListener("dragend", e => { const c = e.target.closest && e.target.closest(".fr-kcard"); if (c) c.classList.remove("drag"); document.querySelectorAll(".fr-kcol.over").forEach(x => x.classList.remove("over")); });
  document.addEventListener("dragover", e => { const col = dragId && e.target.closest && e.target.closest(".fr-kcol"); if (!col) return; e.preventDefault(); document.querySelectorAll(".fr-kcol.over").forEach(x => x !== col && x.classList.remove("over")); col.classList.add("over"); });
  document.addEventListener("drop", e => { const col = dragId && e.target.closest && e.target.closest(".fr-kcol"); if (!col) return; e.preventDefault(); col.classList.remove("over"); const g = R.grantBy(dragId); dragId = null; if (g) setStatus(g, col.dataset.ks); });
  R.openGrant = openGrant; R.grantFormOpen = grantForm;
})();
