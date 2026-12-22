/* تنمية الموارد المالية: التقارير والإحصائيات، التصدير (Excel و PDF/طباعة)، والاستيراد من Excel مع مطابقة الأعمدة والمعاينة.
   The import only adds: it never changes or removes a record that is already there. Shares window.FR (js/funds.js). */
(() => {
  const R = window.FR; if (!R) return;
  const { S, esc, num, nf, money, fmtD, isDay, today, days, STATUS } = R;
  const $ = id => document.getElementById(id);
  const stName = s => (STATUS[s] || [s])[0];
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const d10 = s => String(s || "").slice(0, 10);

  /* ================= reports ================= */
  const REPORTS = [
    ["monthly", "التقرير الشهري لتنمية الموارد المالية"], ["annual", "التقرير السنوي الشامل"], ["assocs", "طلبات الدعم لكل جمعية"], ["donors", "التعاملات مع كل جهة مانحة"],
    ["rejected", "الطلبات المرفوضة وأسباب الرفض"], ["paid", "الدعم المعتمد والمستلم"], ["opps", "الفرص التمويلية القادمة"], ["follow", "الطلبات التي تحتاج إلى متابعة"], ["targets", "تحقيق المستهدفات المالية"],
  ];
  let rep = "monthly";
  const reqRow = g => [g.no || "", g.project || "", R.assocName(g), R.donorName(g), g.field || "", stName(g.status), d10(g.submittedAt), num(g.cost), num(g.requested), R.isWon(g) ? num(g.approved) : 0, R.received(g), R.remaining(g), d10(g.approvedAt), R.lastPayDay(g), d10(g.lastFollow), d10(g.nextFollow), g.status === "rejected" ? g.rejectReason || "" : "", g.ownerName || "", (g.files || []).length];
  const REQ_COLS = ["رقم الطلب", "المشروع", "الجمعية", "الجهة المانحة", "المجال", "الحالة", "تاريخ الرفع", "تكلفة المشروع", "المطلوب", "المعتمد", "المستلم", "المتبقي", "تاريخ الاعتماد", "تاريخ آخر استلام", "آخر متابعة", "المتابعة القادمة", "سبب الرفض", "المسؤول", "عدد المرفقات"];
  const totalRow = (rows, label, numericFrom) => rows.length ? [label, ...rows[0].slice(1).map((_, i) => i + 1 >= numericFrom && rows.every(r => typeof r[i + 1] === "number") ? rows.reduce((s, r) => s + r[i + 1], 0) : "")] : null;
  function groupRows(base, r, keyOf, nameOf){
    const m = new Map();
    base.forEach(g => { const k = keyOf(g) || "—"; const o = m.get(k) || { name: nameOf(g) || "—", n: 0, req: 0, app: 0, rec: 0, rem: 0, won: 0, lost: 0, study: 0 };
      if (R.isSubmitted(g) && R.inR(R.subDay(g), r)){ o.n++; o.req += num(g.requested); if (R.STUDY.includes(g.status)) o.study++; }
      if (R.isWon(g) && R.inR(R.approvedDay(g), r)){ o.won++; o.app += num(g.approved); o.rem += R.remaining(g); }
      if (R.isLost(g) && R.inR(isDay(g.rejectedAt) ? g.rejectedAt : R.subDay(g), r)) o.lost++;
      (g.payments || []).forEach(p => { if (R.inR(p.date, r)) o.rec += num(p.amount); }); m.set(k, o); });
    return [...m.values()].filter(o => o.n || o.won || o.lost || o.rec).sort((a, b) => b.app - a.app || b.req - a.req)
      .map(o => [o.name, o.n, o.req, o.won, o.app, o.rec, o.rem, o.lost, o.study, o.won + o.lost ? pct(o.won, o.won + o.lost) + "%" : "—"]);
  }
  const G_COLS = ["الجهة", "الطلبات المرفوعة", "المطلوب", "المقبولة", "المعتمد", "المستلم", "المتبقي", "المرفوضة", "قيد الدراسة", "نسبة القبول"];
  function report(k, scope){
    const f = R.F(), base = scope === "all" ? R.live() : R.filtered({ noPeriod: true, q: "" }), r = scope === "all" ? null : R.range();
    const pl = r ? `${fmtD(r[0])} – ${fmtD(r[1].replace(/-31$/, "-" + new Date(+r[1].slice(0, 4), +r[1].slice(5, 7), 0).getDate()))}` : "جميع الفترات";
    const fx = R.figures(base, r);
    const tiles = [["الطلبات المرفوعة", nf(fx.submitted)], ["المطلوب", money(fx.requested)], ["المعتمد", money(fx.approved)], ["المستلم فعلياً", money(fx.received)], ["المتبقي", money(fx.remaining)], ["نسبة القبول", fx.rate == null ? "—" : fx.rate + "%"]];
    if (k === "monthly" || k === "annual"){
      let rr = r; if (k === "annual" && !r){ const y = +today().slice(0, 4); rr = [`${y}-01-01`, `${y}-12-31`]; }
      if (k === "annual" && r && f.period !== "year"){ rr = [`${r[0].slice(0, 4)}-01-01`, `${r[0].slice(0, 4)}-12-31`]; }
      const ms = R.monthly(base, rr).reverse();
      const rows = ms.map(m => [R.monthLabel(m.ym), m.n, m.requested, m.won, m.approved, m.received, m.lost, m.follow]);
      const t = totalRow(rows, "الإجمالي", 1); if (t) rows.push(t);
      const title = k === "annual" ? `التقرير السنوي الشامل ${rr[0].slice(0, 4)}` : "التقرير الشهري لتنمية الموارد المالية";
      const extra = k === "annual" ? [{ name: "حسب الجمعيات", cols: G_COLS.map((c, i) => i ? c : "الجمعية"), rows: groupRows(base, rr, g => g.assocId || g.assocName, R.assocName) },
        { name: "حسب الجهات المانحة", cols: G_COLS.map((c, i) => i ? c : "الجهة المانحة"), rows: groupRows(base, rr, g => g.donorId, R.donorName) },
        { name: "الطلبات", cols: REQ_COLS, rows: base.filter(g => R.inR(R.subDay(g), rr) || R.inR(R.approvedDay(g), rr)).map(reqRow) }] : [{ name: "الطلبات", cols: REQ_COLS, rows: base.filter(g => R.inR(R.subDay(g), rr)).map(reqRow) }];
      return { title, period: k === "annual" ? "عام " + rr[0].slice(0, 4) : pl, tiles: k === "annual" ? (() => { const a = R.figures(base, rr); return [["الطلبات المرفوعة", nf(a.submitted)], ["المطلوب", money(a.requested)], ["المعتمد", money(a.approved)], ["المستلم فعلياً", money(a.received)], ["الجمعيات المستفيدة", nf(a.assocs)], ["نسبة القبول", a.rate == null ? "—" : a.rate + "%"]]; })() : tiles,
        note: "الرفع حسب تاريخ الرفع، والاعتماد حسب تاريخ الاعتماد، والاستلام حسب تاريخ كل دفعة.", cols: ["الشهر", "الطلبات المرفوعة", "المطلوب", "المقبولة", "المعتمد", "المستلم", "المرفوضة", "تحتاج متابعة"], rows, extra };
    }
    if (k === "assocs" || k === "donors"){
      const rows = k === "assocs" ? groupRows(base, r, g => g.assocId || g.assocName, R.assocName) : groupRows(base, r, g => g.donorId, R.donorName), t = totalRow(rows.map(x => x.slice(0, 9)), "الإجمالي", 1);
      if (t) rows.push([...t, fx.rate == null ? "—" : fx.rate + "%"]);
      const cols = G_COLS.map((c, i) => i ? c : k === "assocs" ? "الجمعية" : "الجهة المانحة");
      return { title: k === "assocs" ? "تقرير طلبات الدعم لكل جمعية" : "تقرير التعاملات مع كل جهة مانحة", period: pl, tiles, cols, rows, extra: [{ name: "الطلبات", cols: REQ_COLS, rows: base.filter(g => R.inR(R.subDay(g), r)).map(reqRow) }] };
    }
    if (k === "rejected"){
      const gs = base.filter(g => R.isLost(g) && R.inR(isDay(g.rejectedAt) ? g.rejectedAt : R.subDay(g), r)), by = new Map();
      gs.forEach(g => { const x = (g.rejectReason || "غير محدد").trim(); by.set(x, (by.get(x) || 0) + 1); });
      return { title: "تقرير الطلبات المرفوضة وأسباب الرفض", period: pl, tiles: [["المرفوضة", nf(gs.length)], ["المطلوب فيها", money(gs.reduce((s, g) => s + num(g.requested), 0))], ["نسبة الرفض من المحسومة", fx.won + fx.lost ? pct(fx.lost, fx.won + fx.lost) + "%" : "—"]],
        cols: ["رقم الطلب", "المشروع", "الجمعية", "الجهة المانحة", "المطلوب", "تاريخ الرفض", "سبب الرفض", "التفاصيل", "إعادة التقديم", "موعد إعادة التقديم"],
        rows: gs.map(g => [g.no || "", g.project || "", R.assocName(g), R.donorName(g), num(g.requested), d10(g.rejectedAt), g.rejectReason || "", g.rejectNotes || "", { yes: "ممكنة", maybe: "ربما", no: "غير ممكنة" }[g.reapply] || "", d10(g.reapplyDate)]),
        extra: [{ name: "الأسباب", cols: ["سبب الرفض", "عدد الطلبات"], rows: [...by.entries()].sort((a, b) => b[1] - a[1]) }] };
    }
    if (k === "paid"){
      const gs = base.filter(g => R.isWon(g) && (R.inR(R.approvedDay(g), r) || (g.payments || []).some(p => R.inR(p.date, r))));
      const rows = gs.map(g => [g.no || "", g.project || "", R.assocName(g), R.donorName(g), num(g.approved), d10(g.approvedAt), R.received(g), R.remaining(g), pct(R.received(g), num(g.approved)) + "%", (g.payments || []).length, R.lastPayDay(g), stName(g.status)]);
      const t = totalRow(rows.map(x => x.slice(0, 8)), "الإجمالي", 4); if (t){ t[5] = ""; rows.push([...t, "", "", "", ""]); }
      return { title: "تقرير الدعم المعتمد والمستلم", period: pl, tiles: [["المعتمد", money(fx.approved)], ["المستلم فعلياً في الفترة", money(fx.received)], ["المتبقي غير المستلم", money(fx.remaining)]],
        cols: ["رقم الطلب", "المشروع", "الجمعية", "الجهة المانحة", "المعتمد", "تاريخ الاعتماد", "المستلم", "المتبقي", "نسبة الاستلام", "عدد الدفعات", "آخر استلام", "الحالة"], rows,
        extra: [{ name: "الدفعات", cols: ["رقم الطلب", "المشروع", "الجمعية", "الجهة المانحة", "تاريخ الاستلام", "المبلغ", "طريقة الاستلام", "ملاحظة"], rows: fx.pays.map(p => [p.g.no || "", p.g.project || "", R.assocName(p.g), R.donorName(p.g), p.date, p.amount, ((p.g.payments || []).find(x => x.date === p.date && num(x.amount) === p.amount) || {}).method || "", ""]) }] };
    }
    if (k === "opps"){
      const os = S.opps.filter(o => !o.archived && o.status !== "closed" && o.status !== "applied" && (!isDay(o.deadline) || days(o.deadline) >= 0)).sort((a, b) => String(a.deadline || "9").localeCompare(String(b.deadline || "9")));
      return { title: "تقرير الفرص التمويلية القادمة", period: "حتى " + fmtD(today()), tiles: [["فرص مفتوحة أو قادمة", nf(os.length)], ["تغلق خلال 14 يوماً", nf(os.filter(o => isDay(o.deadline) && days(o.deadline) <= 14).length)], ["قيمة التمويل المعلنة", money(os.reduce((s, o) => s + num(o.amount), 0))]],
        cols: ["الفرصة", "الجهة المانحة", "المجال", "فتح التقديم", "الموعد النهائي", "الأيام المتبقية", "قيمة التمويل", "الجمعيات المؤهلة", "رابط التقديم"],
        rows: os.map(o => [o.name, (R.donorBy(o.donorId) || {}).name || o.donorName || "", o.field || "", d10(o.openDate), d10(o.deadline), isDay(o.deadline) ? days(o.deadline) : "", num(o.amount), (o.eligible || []).map(id => (window.Assocs && Assocs.byId(id) || {}).name || "").filter(Boolean).join("، "), o.applyUrl || ""]) };
    }
    if (k === "follow"){
      const gs = base.filter(R.needsFollow).sort((a, b) => String(a.nextFollow || "0").localeCompare(String(b.nextFollow || "0")));
      return { title: "تقرير الطلبات التي تحتاج إلى متابعة", period: "حتى " + fmtD(today()), tiles: [["تحتاج متابعة", nf(gs.length)], ["متأخرة عن موعدها", nf(gs.filter(R.followLate).length)]],
        cols: ["رقم الطلب", "المشروع", "الجمعية", "الجهة المانحة", "الحالة", "تاريخ الرفع", "آخر متابعة", "المتابعة القادمة", "أيام التأخير", "الرد المتوقع", "المسؤول", "آخر تواصل"],
        rows: gs.map(g => { const lf = (g.followups || []).slice().sort((a, b) => String(b.date).localeCompare(String(a.date)))[0]; return [g.no || "", g.project || "", R.assocName(g), R.donorName(g), stName(g.status), d10(g.submittedAt), d10(g.lastFollow), d10(g.nextFollow), isDay(g.nextFollow) && days(g.nextFollow) < 0 ? -days(g.nextFollow) : "", d10(g.expectedReply), g.ownerName || "", lf ? (lf.summary || lf.result || "") : ""]; }) };
    }
    const { y, q, rows } = R.targetRows();
    const out = rows.map(x => [x.name, x.amount, x.app, x.pctA + "%", x.rec, x.pctR + "%", x.left]);
    const tA = rows.reduce((s, x) => s + x.amount, 0), tP = rows.reduce((s, x) => s + x.app, 0), tR = rows.reduce((s, x) => s + x.rec, 0);
    if (out.length) out.push(["الإجمالي", tA, tP, pct(tP, tA) + "%", tR, pct(tR, tA) + "%", Math.max(0, tA - tR)]);
    return { title: "تقرير تحقيق المستهدفات المالية", period: `عام ${y}${q ? " · الربع " + q : ""}`, tiles: [["المستهدف", money(tA)], ["المعتمد", `${money(tP)} (${pct(tP, tA)}%)`], ["المستلم فعلياً", `${money(tR)} (${pct(tR, tA)}%)`]],
      note: "يُفرَّق بين التمويل المعتمد والتمويل المستلم فعلياً؛ نسبة التحقيق الفعلية من المستلم.", cols: ["الجمعية", "المستهدف", "المعتمد", "نسبة المعتمد", "المستلم فعلياً", "نسبة التحقيق", "المتبقي لتحقيق المستهدف"], rows: out };
  }
  const cell = v => typeof v === "number" ? nf(v) : v === "" || v == null ? "—" : /^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtD(v) : esc(v);
  function drawReports(box, acts){
    acts.innerHTML = '<button class="btn" type="button" data-fx="xlsx">تصدير Excel</button><button class="btn" type="button" data-fx="pdf">PDF / طباعة</button>';
    const d = report(rep, "filtered");
    box.innerHTML = `${R.filterBar("frRepF", { search: false })}
      <div class="fr-reps" role="tablist" aria-label="التقارير">${REPORTS.map(([k, l]) => `<button type="button" role="tab" data-rep="${k}" aria-pressed="${rep === k}">${esc(l)}</button>`).join("")}</div>
      <section class="card fr-rep"><header><h2>${esc(d.title)}</h2><span class="muted-text">${esc(d.period)}</span></header>${d.note ? `<p class="muted-text">${esc(d.note)}</p>` : ""}
        ${d.tiles ? `<div class="fr-kpis sm">${d.tiles.map(([l, v]) => `<div class="fr-kpi"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join("")}</div>` : ""}
        ${d.rows.length ? `<div class="og-tw"><table class="og-t fr-t"><thead><tr>${d.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${d.rows.map(r => `<tr${r[0] === "الإجمالي" ? ' class="fr-total"' : ""}>${r.map((c, i) => `<td>${i === 0 ? `<b>${cell(c)}</b>` : cell(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>` : '<p class="ig-empty">لا توجد بيانات لهذا التقرير في التصفية الحالية.</p>'}
        ${(d.extra || []).filter(x => x.rows.length && x.name !== "الطلبات").map(x => `<h3 class="og-h3">${esc(x.name)}</h3><div class="og-tw"><table class="og-t fr-t"><thead><tr>${x.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${x.rows.slice(0, 200).map(r => `<tr>${r.map(c => `<td>${cell(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`).join("")}
        <p class="muted-text og-note">أُنشئ ${new Intl.DateTimeFormat("ar-SA-u-nu-latn", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Riyadh" }).format(new Date())} · الأرقام محسوبة من البيانات المسجلة مباشرة.</p></section>`;
  }
  R.PG.reports = drawReports;

  /* ---------- export ---------- */
  const fileStamp = () => today();
  function toXlsx(d){
    const sheets = [{ name: d.title.slice(0, 31), rows: [d.cols, ...d.rows] }, ...(d.extra || []).map(x => ({ name: x.name, rows: [x.cols, ...x.rows] }))];
    if (d.tiles) sheets.push({ name: "ملخص", rows: [["المؤشر", "القيمة"], ["الفترة", d.period], ...d.tiles] });
    XLSX.write(sheets, `${d.title} ${fileStamp()}`);
  }
  function toPrint(d){
    const w = window.open("", "_blank"); if (!w){ UI.alert("اسمح بالنوافذ المنبثقة للطباعة وحفظ PDF."); return; }
    const cs = getComputedStyle(document.documentElement), a1 = cs.getPropertyValue("--a1").trim() || "#9333EA", a2 = cs.getPropertyValue("--a2").trim() || "#542580";
    const site = (window.siteSettings && window.siteSettings.siteName) || "نَسَق";
    const tbl = (cols, rows) => `<table><thead><tr>${cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map(r => `<tr${r[0] === "الإجمالي" ? ' class="t"' : ""}>${r.map(c => `<td>${cell(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(d.title)}</title><style>
      body{font-family:"IBM Plex Sans Arabic","Segoe UI",Tahoma,sans-serif;margin:24px;color:#111;font-size:12px}header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:3px solid ${a1};padding-bottom:8px;margin-bottom:12px}
      h1{font-size:19px;margin:0;color:${a2}}h2{font-size:14px;color:${a2};margin:18px 0 6px}.m{color:#555}.tiles{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0 14px}.tiles div{border:1px solid #ddd;border-radius:8px;padding:6px 12px;min-width:120px}.tiles b{display:block;font-size:15px;color:${a2}}
      table{width:100%;border-collapse:collapse;font-size:11px;page-break-inside:auto}th,td{border:1px solid #c9c9d1;padding:4px 6px;text-align:right;vertical-align:top}th{background:${a2};color:#fff}tr:nth-child(even) td{background:#faf8fd}tr.t td{font-weight:700;background:#f1ecf9}
      @page{size:A4 landscape;margin:12mm}</style></head><body><header><div><h1>${esc(d.title)}</h1><div class="m">${esc(d.period)}${d.note ? " · " + esc(d.note) : ""}</div></div><div class="m">${esc(site)} · ${new Intl.DateTimeFormat("ar-SA-u-nu-latn", { dateStyle: "long", timeZone: "Asia/Riyadh" }).format(new Date())}</div></header>
      ${d.tiles ? `<div class="tiles">${d.tiles.map(([l, v]) => `<div><b>${esc(v)}</b>${esc(l)}</div>`).join("")}</div>` : ""}${d.rows.length ? tbl(d.cols, d.rows) : "<p>لا توجد بيانات.</p>"}
      ${(d.extra || []).filter(x => x.rows.length).map(x => `<h2>${esc(x.name)}</h2>${tbl(x.cols, x.rows)}`).join("")}
      <script>setTimeout(()=>print(),350)<\/script></body></html>`);
    w.document.close();
  }
  async function exportDlg(kind){
    const onRep = R.cur() === "reports";
    const back = document.createElement("div"); back.className = "ui-scrim";
    const box = document.createElement("div"); box.className = "ui-dialog og-dlg"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
    const n = R.filtered().length, all = R.live().length;
    box.innerHTML = `<h2>${onRep ? "تصدير التقرير" : "تصدير طلبات الدعم"}</h2>
      <fieldset class="fr-chk"><legend>البيانات</legend><label class="s-check"><input type="radio" name="sc" value="filtered" checked> البيانات بعد التصفية الحالية${onRep ? "" : ` (${n} طلباً)`}</label><label class="s-check"><input type="radio" name="sc" value="all"> جميع البيانات${onRep ? "" : ` (${all} طلباً)`}</label></fieldset>
      <fieldset class="fr-chk"><legend>الصيغة</legend><label class="s-check"><input type="radio" name="fm" value="xlsx"${kind !== "pdf" ? " checked" : ""}> Excel (.xlsx)</label><label class="s-check"><input type="radio" name="fm" value="pdf"${kind === "pdf" ? " checked" : ""}> PDF / طباعة</label></fieldset>
      <div class="ui-actions"><button class="btn primary" type="button" data-r="ok">تصدير</button><button class="btn ghost" type="button" data-r="no">إلغاء</button></div>`;
    document.body.append(back, box);
    const close = () => { back.remove(); box.remove(); }; back.addEventListener("click", close);
    box.addEventListener("click", e => { const b = e.target.closest("[data-r]"); if (!b) return; if (b.dataset.r === "no"){ close(); return; }
      const sc = box.querySelector('[name="sc"]:checked').value, fm = box.querySelector('[name="fm"]:checked').value; close();
      let d;
      if (onRep) d = report(rep, sc);
      else { const gs = sc === "all" ? R.live() : R.filtered();
        d = { title: "طلبات الدعم", period: sc === "all" ? "جميع البيانات" : "حسب التصفية", cols: REQ_COLS, rows: gs.map(reqRow),
          extra: [{ name: "الدفعات", cols: ["رقم الطلب", "المشروع", "التاريخ", "المبلغ", "طريقة الاستلام", "ملاحظة"], rows: gs.flatMap(g => (g.payments || []).map(p => [g.no || "", g.project || "", p.date || "", num(p.amount), p.method || "", p.note || ""])) },
            { name: "المتابعات", cols: ["رقم الطلب", "المشروع", "التاريخ", "الوسيلة", "الشخص", "الملخص", "النتيجة", "الإجراء القادم", "موعد المتابعة القادمة"], rows: gs.flatMap(g => (g.followups || []).map(f => [g.no || "", g.project || "", f.date || "", f.via || "", f.person || "", f.summary || "", f.result || "", f.next || "", f.nextDate || ""])) },
            { name: "سجل الحالات", cols: ["رقم الطلب", "المشروع", "من", "إلى", "التاريخ", "بواسطة", "ملاحظة"], rows: gs.flatMap(g => (g.history || []).map(h => [g.no || "", g.project || "", h.from ? stName(h.from) : "", stName(h.to), d10(h.at), R.personName(h.by) || "", h.note || ""])) }] };
        if (fm === "pdf") d.extra = []; }
      R.audit("fund.export", "", d.title, `${fm} · ${sc}`);
      fm === "xlsx" ? toXlsx(d) : toPrint(d);
    });
  }

  /* ================= import from Excel =================
     Three kinds of sheet: «grants» one row per support request (the usual case, also a sheet split into monthly tables with a title above each),
     «years» a yearly comparison («هل دعمنا 2024 / البرنامج / مبلغ الدعم» for each year) that becomes supported grants per year,
     and «donors» a list of donors (contacts, dates, notes). Donor names are matched across spellings («الحبيب» = «مؤسسة الحبيب الخيرية»). */
  const FIELDS = [
    ["assoc", "اسم الجمعية", /جمعي|الجهة الخيري|المستفيد/], ["donor", "الجهة المانحة", /مانح|الجهة المقدم|الداعم|الممول|جهة الدعم|^الجهة$/, true], ["project", "اسم المشروع", /مشروع|البرنامج|المبادر/, true],
    ["field", "المجال التمويلي", /مجال/], ["desc", "وصف المشروع", /وصف|نبذ/], ["owner", "المسؤول عن المتابعة", /مدير|مسؤول|المتابع$/], ["donorRef", "رقم الطلب لدى الجهة", /رقم الطلب|المرجع/], ["donorUrl", "رابط الطلب", /رابط/],
    ["method", "طريقة التقديم", /طريقة التقديم|آلية التقديم/], ["cost", "إجمالي تكلفة المشروع", /تكلف|الميزاني/], ["requested", "مبلغ الدعم المطلوب", /المطلوب|المرصود|المبلغ المقدم|قيمة الطلب/], ["approved", "مبلغ الدعم المعتمد", /المعتمد|مبلغ الدعم|المبلغ الممنوح|قيمة الدعم/],
    ["received", "مبلغ الدعم المستلم", /المستلم|المحصل|المصروف/], ["payMethod", "طريقة تسليم الدعم", /تسليم|صرف/], ["status", "حالة الطلب", /حال/], ["rejectReason", "سبب الرفض", /رفض|اعتذار/],
    ["submittedAt", "تاريخ رفع المشروع", /تاريخ (الرفع|التقديم|الإرسال)|تاريخ رفع/], ["approvedAt", "تاريخ الاعتماد", /تاريخ (الاعتماد|الموافقة|القبول)/], ["receivedAt", "تاريخ استلام الدعم", /تاريخ (الاستلام|الصرف|التحويل)/],
    ["expectedReply", "تاريخ الرد المتوقع", /الرد المتوقع/], ["nextFollow", "تاريخ المتابعة القادمة", /المتابعة القادمة|المتابعة التالية/], ["endDate", "تاريخ انتهاء التنفيذ", /انتهاء|نهاية/],
    ["notes", "ملاحظات", /ملاحظ|ما بعد الدعم|إغلاق المشروع/],
    ["f1via", "المتابعة الأولى: الوسيلة", /الأولى.*(آلي|وسيل|طريق)/], ["f1date", "المتابعة الأولى: التاريخ", /الأولى.*تاريخ/], ["f2via", "المتابعة الثانية: الوسيلة", /الثاني.*(آلي|وسيل|طريق)/], ["f2date", "المتابعة الثانية: التاريخ", /الثاني.*تاريخ/],
    ["f3via", "المتابعة الثالثة: الوسيلة", /الثالث.*(آلي|وسيل|طريق)/], ["f3date", "المتابعة الثالثة: التاريخ", /الثالث.*تاريخ/],
  ];
  const DFIELDS = [
    ["name", "اسم الجهة المانحة", /مانح|^الجهة$|اسم الجهة|الداعم|الممول/, true], ["kind", "تصنيف الجهة", /تصنيف|نوع الجهة/], ["geo", "المدينة / النطاق الجغرافي", /مدين|منطق|نطاق/],
    ["contactName", "اسم مسؤول التواصل", /مسؤول|المتواصل|اسم التواصل/], ["phone", "رقم التواصل", /جوال|هاتف|رقم التواصل/], ["email", "البريد الإلكتروني", /بريد|ايميل|إيميل|email/i],
    ["website", "الموقع الإلكتروني", /الموقع|website/i], ["applyUrl", "رابط التقديم على الدعم", /رابط/], ["fields", "المجالات التي تدعمها", /مجال/],
    ["openDate", "موعد فتح التقديم", /بد[أا]ء? التقدم|فتح/], ["closeDate", "موعد إغلاق التقديم", /غلق|إغلاق|اغلاق/], ["notes", "ملاحظات خاصة بالجهة", /ملاحظ/],
  ];
  const MODES = { grants: "طلبات دعم (صف لكل طلب)", years: "مقارنة الدعم بالسنوات (البرامج المدعومة في كل سنة)", donors: "قائمة جهات مانحة (بيانات وتواصل ومواعيد)" };
  const FILL = new Set(["donor", "assoc", "field", "owner", "method"]); // merged cells: these take the value of the merged block
  const STAT_MAP = [[/جزئي.*(استلام|استلم|صرف)|(استلام|استلم|صرف).*جزئي/, "recvPartial"], [/(تم )?(استلام|استلم|صرف|تحويل).*(كامل|بالكامل)|تم الاستلام|تم الصرف|تم التحويل|مستلم/, "recvFull"], [/جزئي/, "partial"], [/رفض|مرفوض|اعتذار|معتذر|لم يقبل|عدم/, "rejected"],
    [/استكمال|نواقص|متطلبات/, "missing"], [/بانتظار (الصرف|صرف)|بانتظار التحويل/, "awaitPay"], [/قبول|مقبول|موافق|تمت الموافقة|تم الدعم|معتمد|اعتماد|اعتمد|داعم/, "accepted"], [/دراسة|قيد|تحت الإجراء|تحت الاجراء|انتظار|لم يتم الرد/, "review"],
    [/رفع|مرفوع|قدم|مقدم|أرسل/, "submitted"], [/جاهز/, "ready"], [/مسود/, "draft"], [/مغلق|منتهي|أغلق/, "closed"]];
  const statusOf = s => { const t = String(s || "").trim(); if (!t) return ""; const hit = STAT_MAP.find(([re]) => re.test(t)); return hit ? hit[1] : ""; };
  const AR = "٠١٢٣٤٥٦٧٨٩", deAr = s => String(s ?? "").replace(/[٠-٩]/g, d => AR.indexOf(d));
  const pad2 = n => String(n).padStart(2, "0");
  const thousands = s => /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, "") : s; // «200.000» is two hundred thousand
  const L = "ء-ي";
  const MONTHS = ["يناير", "فبراير", "مارس", "[اأإ]بريل", "مايو", "يونيو", "يوليو", "[اأ]غسطس", "سي?بتمبر", "[اأ]كتوبر", "نوفمبر", "ديسمبر"].map(m => new RegExp(`(?:^|[^${L}])${m}(?![${L}])`));
  const monthOf = s => { const t = String(s || ""); const i = MONTHS.findIndex(re => re.test(t)); return i + 1; };
  const amountsIn = t => [...deAr(t).matchAll(/(\d[\d,.]*\d|\d)\s*(مليون|[اأ]لف)?/g)].map(m => { let n = parseFloat(thousands(m[1].replace(/,/g, ""))); if (m[2]) n *= /مليون/.test(m[2]) ? 1e6 : 1e3; return n; }).filter(n => Number.isFinite(n) && n >= 100);
  const reasonOf = t => { const m = /سبب\s*(?:الرفض|الاعتذار)\s*[:：\-–]?\s*([\s\S]+)/.exec(t); return m ? m[1].trim() : /اعتذار|اعتذر|معتذر/.test(t) ? "اعتذار من الجهة" : ""; };
  const DSTOP = new Set(["مؤسسه", "خيريه", "خيري", "اهليه", "وقفيه", "وقف", "اوقاف", "شركه", "جمعيه", "شيخ", "واولاده", "اولاده"]);
  const core = s => R.norm(String(s || "").replace(/\([^)]*\)/g, " ").replace(/\s[-–]\s.*$/, "")).split(/[\s\-–_]+/).map(w => w.replace(/^ال(?=..)/, "")).filter(w => w && !DSTOP.has(w)).join(" ");
  function matchDonor(name){
    const ex = R.findDonor(name); if (ex) return ex;
    const c = core(name); if (c.length < 3) return null;
    const hits = S.donors.filter(d => [d.name, ...(d.aliases || [])].some(a => core(a) === c));
    return hits.length === 1 ? hits[0] : null;
  }
  function reg(map, name){ // one entry per donor, whatever the spelling
    const nm = String(name).trim().slice(0, 200), ex = matchDonor(nm), key = ex ? "id:" + ex.id : "new:" + (core(nm) || R.norm(nm));
    if (!map.has(key)) map.set(key, { key, ex, names: [], fields: [], notes: [] });
    const e = map.get(key); if (!e.names.some(n => R.norm(n) === R.norm(nm))) e.names.push(nm); return e;
  }
  const bestName = e => e.ex ? e.ex.name : e.names.slice().sort((a, b) => b.length - a.length)[0];
  function fillPatch(d, e){ // adds what is missing; never replaces what is there
    const p = {};
    ["kind", "geo", "contactName", "phone", "email", "website", "applyUrl", "openDate", "closeDate"].forEach(k => { if (e[k] && !d[k]) p[k] = e[k]; });
    if (e.fields.length && !(d.fields || []).length) p.fields = e.fields.slice(0, 30);
    const lines = e.notes.filter(l => !String(d.notes || "").includes(l)); if (lines.length) p.notes = [d.notes, ...lines].filter(Boolean).join("\n").slice(0, 5000);
    const al = e.names.filter(a => R.norm(a) !== R.norm(d.name || "") && !(d.aliases || []).some(x => R.norm(x) === R.norm(a)));
    if (d.name && al.length) p.aliases = [...(d.aliases || []), ...al].slice(0, 20);
    return p;
  }
  function parseDate(v){
    if (v === "" || v == null) return { v: "" };
    if (typeof v === "number"){ if (v > 20000 && v < 80000){ const d = new Date(Math.round((v - 25569) * 864e5)); return { v: d.toISOString().slice(0, 10) }; } return { err: true }; }
    const s = deAr(v).trim().replace(/[هـ]+$|\s*هـ$/, "").trim(); let m;
    if ((m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s))) return mk(+m[1], +m[2], +m[3]);
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s))) return mk(+m[3], +m[2], +m[1]);
    if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})$/.exec(s))) return mk(2000 + +m[3], +m[2], +m[1]);
    return { err: true };
  }
  function mk(y, mo, d){
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return { err: true };
    if (y >= 1350 && y <= 1500){ // Hijri (Umm al-Qura)
      if (!window.NasaqDatePicker || !NasaqDatePicker.fromHijri) return { err: true };
      try { const g = NasaqDatePicker.fromHijri(y, mo, d); return isDay(g) ? { v: g, hijri: true } : { err: true }; } catch { return { err: true }; }
    }
    if (y < 1990 || y > 2100) return { err: true };
    const iso = `${y}-${pad2(mo)}-${pad2(d)}`; return isNaN(Date.parse(iso)) ? { err: true } : { v: iso };
  }
  function parseAmount(v){
    if (v === "" || v == null) return { v: 0, empty: true };
    if (typeof v === "number") return v >= 0 ? { v } : { err: true };
    let s = deAr(v).replace(/[٬,\s]|ريال|ر\.?س|SAR/gi, "").replace("٫", ".");
    if (!s || /^[-–—.]+$/.test(s)) return { v: 0, empty: true };
    let k = 1; if (/[اأ]لف$/.test(s)){ k = 1e3; s = s.replace(/[اأ]لف$/, ""); } else if (/مليون$/.test(s)){ k = 1e6; s = s.replace(/مليون$/, ""); }
    const n = Number(thousands(s)) * k; return Number.isFinite(n) && n >= 0 ? { v: n } : { err: true };
  }
  function headerRow(rows){
    let best = 0, bi = 0;
    rows.slice(0, 15).forEach((r, i) => { const n = (r || []).filter(c => typeof c === "string" && c.trim() && !/^\d+$/.test(c.trim())).length; if (n > best){ best = n; bi = i; } });
    return bi;
  }
  function buildHeaders(rows, hi, sub){
    const h = rows[hi] || [], s = sub ? rows[hi + 1] || [] : [], n = Math.max(h.length, s.length, ...rows.slice(hi, hi + 30).map(r => (r || []).length));
    const out = []; let carry = "";
    for (let i = 0; i < n; i++){
      const a = String(h[i] ?? "").trim().replace(/\s+/g, " "), b = String(s[i] ?? "").trim();
      if (a) carry = a;
      out.push(b ? `${a || carry} - ${b}` : a || (b ? carry : ""));
    }
    return out.map((x, i) => x || `عمود ${i + 1}`);
  }
  function guess(headers, list = FIELDS){
    const used = new Set(), map = {};
    list.forEach(([k, , re]) => { const i = headers.findIndex((h, j) => !used.has(j) && re.test(h)); if (i >= 0){ map[k] = i; used.add(i); } });
    if (list === FIELDS && map.requested == null && map.cost != null){ map.requested = map.cost; delete map.cost; } // «التكلفة التقديرية» of a submitted programme is what was asked for
    return map;
  }
  const yearCols = headers => headers.map((h, i) => { const m = /هل\s*(?:تم\s*)?دعم\S*\s*(?:عام\s*|في\s*)?(20\d\d)/.exec(h); return m ? { i, y: +m[1] } : null; }).filter(Boolean);
  function yearBlocks(headers){
    const yc = yearCols(headers);
    return yc.map((b, k) => { const end = k + 1 < yc.length ? yc[k + 1].i : headers.length; let prog = -1, amt = -1;
      for (let j = b.i + 1; j < end && (prog < 0 || amt < 0); j++){ if (prog < 0 && /برنامج|مشروع/.test(headers[j])) prog = j; else if (amt < 0 && /مبلغ|قيمة/.test(headers[j])) amt = j; }
      return { ...b, prog, amt }; });
  }
  const donorCol = headers => headers.findIndex(h => DFIELDS[0][2].test(h));
  function detectMode(headers){
    if (yearBlocks(headers).some(b => b.amt >= 0 || b.prog >= 0) && donorCol(headers) >= 0) return "years";
    const g = guess(headers); if (g.project != null && g.donor != null) return "grants";
    return guess(headers, DFIELDS).name != null ? "donors" : "grants";
  }
  function mergeMap(sh){
    const m = new Map();
    (sh.merges || []).forEach(g => { const v = (sh.rows[g.r0] || [])[g.c0]; if (v === "" || v == null) return; for (let r = g.r0; r <= Math.min(g.r1, g.r0 + 500); r++) for (let c = g.c0; c <= Math.min(g.c1, g.c0 + 50); c++) if (r !== g.r0 || c !== g.c0) m.set(r * 1e4 + c, v); });
    return m;
  }
  const blank = c => c === "" || c == null || !String(c).trim();
  const numbering = c => typeof c === "number" || /^\d+(\.\d+)?$/.test(String(c).trim());

  async function importDlg(){
    if (!window.XLSX){ UI.toast("تعذّر تحميل أداة Excel", "err"); return; }
    const back = document.createElement("div"); back.className = "ui-scrim";
    const box = document.createElement("div"); box.className = "ui-dialog og-dlg wide fr-imp"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "استيراد من Excel");
    document.body.append(back, box);
    let st = { step: 1 }, busy = false;
    const close = async () => { if (busy) return; if (st.step > 1 && st.step < 4 && !(await UI.confirm("إلغاء الاستيراد؟ لن يُحفظ شيء.", { ok: "إلغاء الاستيراد", danger: true }))) return; back.remove(); box.remove(); };
    back.addEventListener("click", close);
    box.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    const steps = ["رفع الملف", "مطابقة الأعمدة", "المعاينة والتحقق", "النتيجة"];
    const head = () => `<h2>استيراد من Excel</h2><ol class="fr-steps">${steps.map((s, i) => `<li class="${i + 1 === st.step ? "on" : i + 1 < st.step ? "done" : ""}">${i + 1}. ${s}</li>`).join("")}</ol>`;
    const listOf = () => st.mode === "donors" ? DFIELDS : FIELDS;
    const assocSel = () => `<label class="ig-f"><span>الجمعية لكل الصفوف (إن لم يكن في الملف عمود للجمعية، أو كانت الخانة فارغة)</span><select class="select" data-imassoc><option value="">— بدون —</option>${R.assocs().map(a => `<option value="${esc(a.id)}"${a.id === st.assoc ? " selected" : ""}>${esc(a.name)}</option>`).join("")}</select></label>`;
    const donorCell = x => { const e = st.dmap.get(x.dkey); if (!e) return esc(x.donorName || "—"); const nm = bestName(e);
      return `${esc(nm)}${e.ex ? "" : ' <small class="muted-text">(جديدة)</small>'}${x.donorName && R.norm(x.donorName) !== R.norm(nm) ? `<br><small class="muted-text">في الملف: ${esc(x.donorName)}</small>` : ""}`; };
    function paint(){
      if (st.step === 1){
        box.innerHTML = `${head()}<p>اختر ملف Excel (‎.xlsx) أو CSV. يُقرأ الملف داخل المتصفح، ولا يُحفظ شيء قبل أن تؤكد في الخطوة الأخيرة. الاستيراد يضيف فقط، ولا يغيّر أو يحذف أي بيانات موجودة.</p>
          <label class="fr-drop"><input type="file" accept=".xlsx,.csv" data-imf hidden><b>اختيار الملف</b><span>أو اسحبه وأفلته هنا</span></label><p class="fr-imerr" aria-live="polite"></p>
          <div class="ui-actions"><button class="btn ghost" type="button" data-im="close">إغلاق</button></div>`;
        const dz = box.querySelector(".fr-drop");
        dz.addEventListener("dragover", e => { e.preventDefault(); dz.classList.add("over"); }); dz.addEventListener("dragleave", () => dz.classList.remove("over"));
        dz.addEventListener("drop", e => { e.preventDefault(); dz.classList.remove("over"); if (e.dataTransfer.files[0]) load(e.dataTransfer.files[0]); });
        return;
      }
      if (st.step === 2){
        const sh = st.sheets[st.si], rows = sh.rows, headers = st.headers, list = listOf();
        const sample = i => rows.slice(st.hi + (st.sub ? 2 : 1)).map(r => r && r[i]).find(v => v !== "" && v != null && String(v).trim() !== headers[i]);
        let body = "";
        if (st.mode === "years"){
          const bl = yearBlocks(headers), dc = donorCol(headers), last = Math.max(...bl.map(b => Math.max(b.i, b.prog, b.amt)));
          const info = headers.map((h, j) => j).filter(j => j > last && !/نسب|^عمود \d+$/.test(headers[j]));
          body = `${assocSel()}<div class="fr-note"><p><b>عمود الجهة المانحة:</b> ${dc >= 0 ? esc(headers[dc]) : "غير موجود"}</p>
            ${bl.map(b => `<p><b>سنة ${b.y}:</b> البرنامج من «${b.prog >= 0 ? esc(headers[b.prog]) : "—"}»، والمبلغ من «${b.amt >= 0 ? esc(headers[b.amt]) : "—"}»</p>`).join("")}
            ${info.length ? `<p><b>تُضاف إلى ملف كل جهة (في الخانات الفارغة فقط):</b> ${info.map(j => "«" + esc(headers[j]) + "»").join("، ")}</p>` : ""}
            <p class="muted-text">كل برنامج مدعوم في سنة يصبح طلب دعم «تم الاستلام بالكامل» بمبلغه. الملف يذكر السنة فقط، فيُسجَّل التاريخ ${"31 ديسمبر"} من تلك السنة ويُكتب في الطلب أنه تقديري.</p></div>`;
        } else {
          body = `${st.mode === "grants" ? assocSel() : ""}
            <p class="muted-text">طابِق كل حقل في النظام بعمود من الملف. اقترحتُ المطابقة من أسماء الأعمدة؛ راجعها. الحقول المعلَّمة <b class="req">*</b> مطلوبة.${st.mode === "donors" ? " الأعمدة غير المطابَقة تُضاف إلى ملاحظات الجهة." : ""}</p>
            <div class="og-tw fr-map"><table class="og-t"><thead><tr><th>حقل النظام</th><th>عمود الملف</th><th>مثال من الملف</th></tr></thead><tbody>${list.map(([k, l, , req]) => `<tr><td>${esc(l)}${req ? ' <b class="req">*</b>' : ""}</td>
              <td><select class="select" data-imm="${k}"><option value="">— لا يوجد —</option>${headers.map((h, i) => `<option value="${i}"${st.map[k] === i ? " selected" : ""}>${esc(h)}</option>`).join("")}</select></td><td class="muted-text">${st.map[k] != null ? esc(String(sample(st.map[k]) ?? "").slice(0, 60)) : ""}</td></tr>`).join("")}</tbody></table></div>`;
        }
        box.innerHTML = `${head()}<div class="lf-row three">
          <label class="ig-f"><span>الورقة</span><select class="select" data-ims>${st.sheets.map((s, i) => `<option value="${i}"${i === st.si ? " selected" : ""}>${esc(s.name)} (${s.rows.length} صفاً)${s.hidden ? " — مخفية" : ""}</option>`).join("")}</select></label>
          <label class="ig-f"><span>نوع البيانات في الورقة</span><select class="select" data-immode>${Object.entries(MODES).map(([k, l]) => `<option value="${k}"${k === st.mode ? " selected" : ""}>${l}</option>`).join("")}</select></label>
          <label class="ig-f"><span>صف العناوين</span><input class="input" type="number" min="1" max="${rows.length}" value="${st.hi + 1}" data-imh></label></div>
          <div class="lf-row">${st.mode === "grants" ? `<label class="ig-f"><span>سنة البيانات (حين تذكر الورقة الشهر دون السنة، مثل «الجهات المانحة لشهر يناير»)</span><input class="input" type="number" min="2000" max="2100" value="${st.year}" data-imy></label>` : ""}
          <label class="s-check fr-imsub"><input type="checkbox" data-imsub${st.sub ? " checked" : ""}> الصف التالي عناوين فرعية (مثل: الآلية / التاريخ)</label></div>
          ${body}
          <div class="ui-actions"><button class="btn primary" type="button" data-im="check">التحقق والمعاينة</button><button class="btn" type="button" data-im="back">رجوع</button><button class="btn ghost" type="button" data-im="close">إلغاء</button></div>`;
        return;
      }
      if (st.step === 3 && st.mode === "donors"){
        const v = st.items, bad = v.filter(x => x.errors.length), ents = [...new Set(v.filter(x => !x.errors.length).map(x => x.dkey))].map(k => st.dmap.get(k));
        const nNew = ents.filter(e => !e.ex).length, nUpd = ents.filter(e => e.ex && Object.keys(fillPatch(R.donorBy(e.ex.id) || e.ex, e)).length).length;
        box.innerHTML = `${head()}<div class="fr-kpis sm"><div class="fr-kpi ok"><b>${nNew}</b><span>جهات جديدة ستُضاف</span></div><div class="fr-kpi"><b>${nUpd}</b><span>جهات موجودة تُكمَّل بياناتها</span></div>
            <div class="fr-kpi"><b>${ents.length - nNew - nUpd}</b><span>موجودة ولا جديد فيها</span></div><div class="fr-kpi ${bad.length ? "bad" : ""}"><b>${bad.length}</b><span>بها أخطاء (لن تُستورد)</span></div></div>
          <p class="muted-text">الجهات الموجودة لا يُستبدل فيها شيء: تُملأ الخانات الفارغة فقط، وتُضاف الملاحظات الجديدة تحت القديمة، وتُحفظ أسماؤها الأخرى ليتعرّف عليها النظام لاحقاً.</p>
          <div class="og-tw fr-prev"><table class="og-t fr-t"><thead><tr><th>الصف</th><th>النتيجة</th><th>الجهة</th><th>ما سيُضاف</th></tr></thead><tbody>
          ${v.map(x => { const e = st.dmap.get(x.dkey), p = e ? (e.ex ? fillPatch(R.donorBy(e.ex.id) || e.ex, e) : fillPatch({}, e)) : {}, ks = Object.keys(p).filter(k => k !== "aliases");
            const lab = k => (DFIELDS.find(f => f[0] === k) || [k, k])[1];
            return `<tr class="${x.errors.length ? "fr-bad" : x.warns.length ? "fr-warn" : ""}"><td>${x.row}</td><td>${x.errors.length ? "✕ خطأ" : !e.ex ? "✓ جديدة" : ks.length ? "✓ تكميل" : "موجودة"}</td><td>${e ? donorCell(x) : "—"}</td>
              <td class="fr-msgs">${[...x.errors, ...x.warns].map(esc).join("<br>")}${ks.length ? (x.errors.length || x.warns.length ? "<br>" : "") + ks.map(lab).map(esc).join("، ") : ""}</td></tr>`; }).join("")}</tbody></table></div>
          <div class="ui-actions"><button class="btn primary" type="button" data-im="go"${nNew + nUpd ? "" : " disabled"}>تأكيد الاستيراد</button><button class="btn" type="button" data-im="back">رجوع للمطابقة</button><button class="btn ghost" type="button" data-im="close">إلغاء</button></div>`;
        return;
      }
      if (st.step === 3){
        const v = st.items, ok = v.filter(x => !x.errors.length && !x.dup), dup = v.filter(x => !x.errors.length && x.dup), bad = v.filter(x => x.errors.length), warn = v.filter(x => !x.errors.length && !x.dup && x.warns.length);
        const nd = [...new Set(v.filter(x => !x.errors.length && x.dkey && x.dkey.startsWith("new:")).map(x => x.dkey))].length, est = v.some(x => x.est);
        box.innerHTML = `${head()}<div class="fr-kpis sm"><div class="fr-kpi ok"><b>${ok.length}</b><span>جاهزة للاستيراد</span></div><div class="fr-kpi ${warn.length ? "warn" : ""}"><b>${warn.length}</b><span>بها تحذيرات (تُستورد)</span></div>
            <div class="fr-kpi ${dup.length ? "warn" : ""}"><b>${dup.length}</b><span>مكررة</span></div><div class="fr-kpi ${bad.length ? "bad" : ""}"><b>${bad.length}</b><span>بها أخطاء (لن تُستورد)</span></div><div class="fr-kpi"><b>${nd}</b><span>جهات مانحة جديدة ستُضاف</span></div></div>
          ${est ? `<p class="muted-text">التواريخ المسبوقة بـ ≈ تقديرية: ${st.mode === "years" ? "الورقة تذكر السنة فقط، فسُجّل 31 ديسمبر من السنة" : `أُخذ الشهر من عنوان القسم في الورقة («لشهر …») وسُجّل أول يوم منه في سنة ${st.year}`}.</p>` : ""}
          ${dup.length ? `<fieldset class="fr-chk"><legend>السجلات المكررة (نفس المشروع والجهة والجمعية والشهر موجود في النظام أو مكرر في الملف)</legend><label class="s-check"><input type="radio" name="dup" value="skip"${st.dupMode !== "add" ? " checked" : ""}> تجاهلها (موصى به)</label><label class="s-check"><input type="radio" name="dup" value="add"${st.dupMode === "add" ? " checked" : ""}> استيرادها كطلبات جديدة</label></fieldset>` : ""}
          <div class="og-tw fr-prev"><table class="og-t fr-t"><thead><tr><th>الصف</th><th>النتيجة</th><th>المشروع</th><th>الجمعية</th><th>الجهة المانحة</th><th>الحالة</th><th>تاريخ الرفع</th><th>المطلوب</th><th>المعتمد</th><th>المستلم</th><th>الملاحظات</th></tr></thead><tbody>
          ${v.map(x => `<tr class="${x.errors.length ? "fr-bad" : x.dup ? "fr-dup" : x.warns.length ? "fr-warn" : ""}"><td>${x.row}</td><td>${x.errors.length ? "✕ خطأ" : x.dup ? "مكرر" : x.warns.length ? "⚠ تحذير" : "✓ جاهز"}</td><td>${esc(x.g.project || "—")}</td><td>${esc(x.assocLabel || "—")}</td><td>${donorCell(x)}</td>
            <td>${esc(stName(x.g.status))}</td><td>${x.est && x.g.submittedAt ? "≈ " : ""}${fmtD(x.g.submittedAt)}</td><td>${x.g.requested ? nf(x.g.requested) : "—"}</td><td>${x.g.approved ? nf(x.g.approved) : "—"}</td><td>${x.recv ? nf(x.recv) : "—"}</td><td class="fr-msgs">${[...x.errors, ...x.warns].map(esc).join("<br>")}</td></tr>`).join("")}</tbody></table></div>
          <div class="ui-actions"><button class="btn primary" type="button" data-im="go"${ok.length + (st.dupMode === "add" ? dup.length : 0) ? "" : " disabled"}>تأكيد الاستيراد</button><button class="btn" type="button" data-im="back">رجوع للمطابقة</button><button class="btn ghost" type="button" data-im="close">إلغاء</button></div>`;
        return;
      }
      box.innerHTML = `${head()}<div class="fr-kpis sm">${st.mode === "donors" ? "" : `<div class="fr-kpi ok"><b>${st.res.ok}</b><span>طلبات استُوردت بنجاح</span></div><div class="fr-kpi ${st.res.fail ? "bad" : ""}"><b>${st.res.fail}</b><span>متعثرة</span></div><div class="fr-kpi"><b>${st.res.skipped}</b><span>تُجوهلت (أخطاء أو تكرار)</span></div>`}
          <div class="fr-kpi ${st.mode === "donors" ? "ok" : ""}"><b>${st.res.donors}</b><span>جهات مانحة أُضيفت</span></div><div class="fr-kpi"><b>${st.res.updated}</b><span>جهات أُكملت بياناتها</span></div></div>
        ${st.res.msg ? `<p class="fr-imerr">${esc(st.res.msg)}</p>` : ""}${st.mode === "donors" ? "" : '<p class="muted-text">الطلبات المستوردة تحمل علامة «مستورد من Excel» في سجلها الزمني.</p>'}
        <div class="ui-actions"><button class="btn primary" type="button" data-im="done">${st.mode === "donors" ? "عرض الجهات المانحة" : "عرض طلبات الدعم"}</button></div>`;
    }
    async function load(file){
      const er = box.querySelector(".fr-imerr"); er.textContent = "جارٍ قراءة الملف…";
      try {
        const sheets = (await XLSX.read(file)).filter(s => s.rows.some(r => r && r.some(c => !blank(c))));
        if (!sheets.length){ er.textContent = "الملف فارغ."; return; }
        const fy = /(20\d\d)/.exec(file.name || "");
        st = { step: 2, file: file.name, sheets, si: 0, assoc: R.F().assoc || "", dupMode: "skip", year: fy ? +fy[1] : +today().slice(0, 4) };
        // open the sheet that looks most like support requests
        const score = s => { const hi = headerRow(s.rows), h = buildHeaders(s.rows, hi, false), m = detectMode(h), g = guess(h); return (m === "grants" && g.project != null && g.donor != null ? 3 : m === "years" ? 2 : m === "donors" ? 1 : 0) - (s.hidden ? 0.5 : 0); };
        let bi = 0, bs = -9; sheets.forEach((s, i) => { const v = score(s); if (v > bs){ bs = v; bi = i; } });
        setSheet(bi); paint();
      } catch (e){ console.error(e); er.textContent = e.message === "old_xls" ? "صيغة ‎.xls القديمة غير مدعومة. افتح الملف في Excel واحفظه بصيغة ‎.xlsx ثم أعد المحاولة." : "تعذّرت قراءة الملف. تأكد أنه ملف Excel (‎.xlsx) أو CSV صالح."; }
    }
    function setSheet(i){
      st.si = i; const sh = st.sheets[i], rows = sh.rows; st.hi = headerRow(rows);
      const nx = rows[st.hi + 1] || [], h = rows[st.hi] || [];
      st.sub = nx.filter(c => typeof c === "string" && c.trim()).length >= 2 && nx.filter(c => typeof c === "number").length <= 1 && h.some((c, j) => !String(c ?? "").trim() && String(nx[j] ?? "").trim());
      st.mfill = mergeMap(sh); reHead(true);
    }
    function reHead(newMode){ st.headers = buildHeaders(st.sheets[st.si].rows, st.hi, st.sub); if (newMode) st.mode = detectMode(st.headers); st.map = guess(st.headers, listOf()); }
    function assocOf(an, errors, warns){
      const a = an ? (window.Assocs && Assocs.byName(an)) || R.assocs().find(x => R.norm(x.name) === R.norm(an)) : null;
      if (a) return { assocId: a.id, assocName: a.name, label: a.name };
      if (an){ warns.push("الجمعية غير مسجلة في «إدارة الجمعيات»: حُفظ اسمها نصاً"); return { assocName: an.slice(0, 200), label: an }; }
      if (st.assoc){ const d = Assocs.byId(st.assoc); return { assocId: st.assoc, assocName: d ? d.name : "", label: d ? d.name : "" }; }
      errors.push("الجمعية ناقصة: اختر الجمعية لكل الصفوف أو طابق عمودها"); return { label: "" };
    }
    // a duplicate: same project, donor and association, and the same month (or no date on one side)
    function dupCheck(seen, x){
      const g = x.g, mon = String(g.submittedAt || "").slice(0, 7), e = st.dmap.get(x.dkey), dk = e && e.ex ? e.ex.id : x.dkey, ak = g.assocId || R.norm(g.assocName);
      const key = [R.norm(g.project), dk, ak, mon].join("|");
      x.dup = !!(g.project && x.donorName && (seen.has(key) || S.grants.some(o => R.norm(o.project) === R.norm(g.project) && (e && e.ex ? o.donorId === e.ex.id : core(R.donorName(o)) === x.dkey.slice(4)) && (o.assocId || R.norm(o.assocName)) === ak && (!mon || !o.submittedAt || String(o.submittedAt).slice(0, 7) === mon))));
      seen.set(key, true);
    }
    function validateGrants(){
      const sh = st.sheets[st.si], start = st.hi + (st.sub ? 2 : 1), M = st.map, hdr = sh.rows[st.hi] || [];
      const cellOf = (r, k, ai) => { if (M[k] == null) return ""; const v = r[M[k]]; return blank(v) && FILL.has(k) ? st.mfill.get(ai * 1e4 + M[k]) ?? "" : v; };
      const ctx = { month: monthOf(sh.name), section: "" };
      sh.rows.slice(0, st.hi).forEach(r => (r || []).forEach(c => { const mo = monthOf(c); if (mo) ctx.month = mo; }));
      const seen = new Map(), out = []; st.dmap = new Map();
      sh.rows.slice(start).forEach((r, i) => {
        const ai = start + i;
        if (!r || !r.some(c => !blank(c))) return;
        const filled = r.filter(c => !blank(c));
        // a title inside the sheet: one text cell, like «الجهات المانحة لشهر فبراير» or «وقف الفتيات»
        if (filled.length === 1 && !numbering(filled[0])){ const t = String(filled[0]).trim(), mo = monthOf(t); if (mo){ ctx.month = mo; ctx.section = ""; } else ctx.section = t.slice(0, 120); return; }
        // the header row repeated under each title
        if (M.project != null && !blank(r[M.project]) && String(r[M.project]).trim().replace(/\s+/g, " ") === String(hdr[M.project] ?? "").trim().replace(/\s+/g, " ")) return;
        const txt = k => String(cellOf(r, k, ai) ?? "").trim();
        const project = txt("project"), donorName = txt("donor");
        if (!project && !donorName && !txt("requested") && !txt("status")) return; // a numbering-only row (م 1، 2، …)
        const errors = [], warns = [], sec = ctx.section && !/^(البرامج|المشاريع|المشروعات)$/.test(ctx.section) ? ctx.section : "";
        const g = { project: project.slice(0, 300), field: (txt("field") || sec).slice(0, 120), desc: [txt("desc"), txt("method") ? "طريقة التقديم: " + txt("method") : "", txt("notes") ? "ملاحظات: " + txt("notes") : ""].filter(Boolean).join("\n").slice(0, 3000), ownerName: txt("owner").slice(0, 120), donorRef: txt("donorRef").slice(0, 120), donorUrl: txt("donorUrl").slice(0, 500), currency: "SAR" };
        if (!project) errors.push("اسم المشروع ناقص"); if (!donorName) errors.push("اسم الجهة المانحة ناقص");
        const as = assocOf(txt("assoc"), errors, warns); if (as.assocId) g.assocId = as.assocId; if (as.assocName != null) g.assocName = as.assocName;
        ["cost", "requested", "approved", "received"].forEach(k => { const p = parseAmount(cellOf(r, k, ai)); if (p.err){ warns.push(`مبلغ غير صحيح في «${FIELDS.find(f => f[0] === k)[1]}»: تُرك فارغاً`); g[k] = 0; } else g[k] = p.v; });
        ["submittedAt", "approvedAt", "receivedAt", "expectedReply", "nextFollow", "endDate"].forEach(k => { const p = parseDate(cellOf(r, k, ai)); if (p.err){ warns.push(`تاريخ غير صحيح في «${FIELDS.find(f => f[0] === k)[1]}»: تُرك فارغاً`); g[k] = ""; } else g[k] = p.v; if (p.hijri) warns.push("حُوّل تاريخ هجري إلى ميلادي"); });
        let recv = g.received; const recvAt = g.receivedAt; delete g.received; delete g.receivedAt;
        // follow-ups 1–3
        g.followups = [1, 2, 3].map(n => { const via = txt(`f${n}via`), dt = parseDate(cellOf(r, `f${n}date`, ai)); if (dt.err) warns.push(`تاريخ المتابعة ${n} غير صحيح`); return via || dt.v ? { id: R.uid(), date: dt.v || "", via: via.slice(0, 120), person: "", summary: "", result: "", next: "", nextDate: "", by: S.me, at: R.now() } : null; }).filter(Boolean);
        const fd = g.followups.map(f => f.date).filter(isDay).sort(); g.lastFollow = fd[fd.length - 1] || "";
        let est = false;
        if (!g.submittedAt && ctx.month){ g.submittedAt = `${st.year}-${pad2(ctx.month)}-01`; est = true; }
        if (!g.submittedAt && fd.length){ g.submittedAt = fd[0]; warns.push("تاريخ الرفع غير موجود: قُدّر من تاريخ أول متابعة"); }
        // status: the status column, or else what the notes say («تحت الدراسة»، «تم الاعتماد - 150.000»، «سبب الرفض: …»)
        const sRaw = txt("status"), nRaw = txt("notes"); let s = statusOf(sRaw), fromNotes = false;
        if (sRaw && !s) warns.push(`حالة غير معروفة «${sRaw.slice(0, 30)}»: قُدّرت من المبالغ`);
        if (!s && !sRaw && nRaw){ s = statusOf(nRaw); fromNotes = !!s; }
        const sTxt = sRaw || (fromNotes ? nRaw : "");
        if (fromNotes){ const am = amountsIn(nRaw), a = am[am.length - 1];
          if (a && (s === "recvFull" || s === "recvPartial")){ if (!recv) recv = a; if (!g.approved) g.approved = Math.max(a, recv); }
          else if (a && R.WON.includes(s) && !g.approved) g.approved = a; }
        if (s === "recvFull" && !recv){ const base = g.approved || g.requested; if (base){ recv = base; if (!g.approved) g.approved = base; warns.push("«تم التحويل» بلا مبلغ: افتُرض استلام كامل المبلغ"); } }
        if (!s) s = recv > 0 ? "recvPartial" : g.approved > 0 ? "accepted" : g.submittedAt || g.followups.length ? "submitted" : "draft";
        if (s === "accepted" && !g.approved && g.requested && /كامل|بالكامل/.test(sTxt)) g.approved = g.requested;
        if (R.WON.includes(s) && !g.approved){ if (g.requested && !/جزئي/.test(sTxt)){ g.approved = g.requested; warns.push("المبلغ المعتمد غير موجود: افتُرض مساوياً للمطلوب"); } else warns.push("طلب مقبول بلا مبلغ معتمد"); }
        if (recv > 0){ g.payments = [{ id: R.uid(), amount: recv, date: recvAt || g.approvedAt || g.submittedAt || today(), method: txt("payMethod").slice(0, 60), note: "مستورد من Excel", by: S.me, at: R.now() }]; if (!R.WON.includes(s) && s !== "closed") s = "recvPartial"; }
        else g.payments = [];
        if (R.WON.includes(s) && g.approved){ s = recv >= g.approved - 0.5 ? "recvFull" : recv > 0 ? "recvPartial" : s; }
        g.status = s;
        if (s === "rejected"){ g.rejectReason = (txt("rejectReason") || reasonOf(sTxt)).slice(0, 200); if (!g.rejectReason) warns.push("طلب مرفوض بلا سبب"); }
        else if (txt("rejectReason")) g.desc = (g.desc ? g.desc + "\n" : "") + "سبب/ملاحظة: " + txt("rejectReason");
        if (!R.PRE.includes(s) && !g.submittedAt) warns.push("تاريخ الرفع غير موجود");
        if (g.requested && g.cost && g.requested > g.cost) warns.push("المطلوب أكبر من التكلفة");
        const x = { row: ai + 1, g, donorName, dkey: donorName ? reg(st.dmap, donorName).key : "", assocLabel: as.label, recv, errors, warns, est };
        dupCheck(seen, x); out.push(x);
      });
      st.items = out;
    }
    function validateYears(){
      const sh = st.sheets[st.si], start = st.hi + (st.sub ? 2 : 1), H = st.headers, blocks = yearBlocks(H), dc = donorCol(H);
      const last = Math.max(...blocks.map(b => Math.max(b.i, b.prog, b.amt))), info = H.map((h, j) => j).filter(j => j > last && !/نسب|^عمود \d+$/.test(H[j]));
      const fillv = (r, ai, j) => { const v = r[j]; return blank(v) ? st.mfill.get(ai * 1e4 + j) ?? "" : v; };
      const seen = new Map(), out = []; st.dmap = new Map();
      sh.rows.slice(start).forEach((r, i) => {
        const ai = start + i; if (!r || !r.some(c => !blank(c))) return;
        const donorName = String(fillv(r, ai, dc) ?? "").trim();
        if (donorName && String(r[dc] ?? "").trim() === String((sh.rows[st.hi] || [])[dc] ?? "").trim()) return; // the header again
        const e = donorName ? reg(st.dmap, donorName) : null;
        if (e) info.forEach(j => { const v = String(r[j] ?? "").trim(); if (!v) return;
          const line = `${H[j]}: ${v.replace(/\s*\n\s*/g, "، ")}`.slice(0, 600); if (!e.notes.includes(line)) e.notes.push(line);
          if (/مجال/.test(H[j])) v.split(/[\n،,;]+/).map(t => t.trim()).filter(Boolean).forEach(t => { if (!e.fields.includes(t) && e.fields.length < 30) e.fields.push(t.slice(0, 120)); }); });
        blocks.forEach(b => {
          const flag = String(fillv(r, ai, b.i) ?? "").trim(), pr = b.prog >= 0 ? String(r[b.prog] ?? "").trim() : "", prog = /^[-–—.]*$/.test(pr) ? "" : pr, am = b.amt >= 0 ? parseAmount(r[b.amt]) : { v: 0, empty: true };
          if (!prog && !(am.v > 0)) return;
          const errors = [], warns = [], d = `${b.y}-12-31`, amount = am.err ? 0 : am.v;
          if (!donorName) errors.push("اسم الجهة المانحة ناقص");
          if (am.err) warns.push("مبلغ غير صحيح: تُرك فارغاً");
          if (!prog) warns.push("البرنامج غير مذكور: سُمّي «دعم عام»");
          if (/^لا/.test(flag)) warns.push(`خانة «هل دعمنا ${b.y}» = لا، وفيها برنامج أو مبلغ`);
          if (!amount) warns.push("برنامج مدعوم بلا مبلغ");
          const g = { project: (prog ? prog.split(/\s*\n\s*/).filter(Boolean).join(" · ") : "دعم عام").slice(0, 300), field: "", desc: `مستورد من ورقة «${String(sh.name).slice(0, 60)}»: دعم سنة ${b.y}. التواريخ تقديرية لأن الملف يذكر السنة فقط.`, ownerName: "", donorRef: "", donorUrl: "", currency: "SAR",
            cost: 0, requested: amount, approved: amount, submittedAt: d, approvedAt: d, expectedReply: "", nextFollow: "", endDate: "", followups: [], lastFollow: "",
            payments: amount ? [{ id: R.uid(), amount, date: d, method: "", note: "مستورد من Excel (تاريخ تقديري)", by: S.me, at: R.now() }] : [], status: amount ? "recvFull" : "accepted" };
          const as = assocOf("", errors, warns); if (as.assocId) g.assocId = as.assocId; if (as.assocName != null) g.assocName = as.assocName;
          const x = { row: ai + 1, g, donorName, dkey: e ? e.key : "", assocLabel: as.label, recv: amount, errors, warns, est: true };
          dupCheck(seen, x); out.push(x);
        });
      });
      st.items = out;
    }
    function validateDonors(){
      const sh = st.sheets[st.si], start = st.hi + (st.sub ? 2 : 1), M = st.map, H = st.headers, hdr = sh.rows[st.hi] || [];
      const mapped = new Set(Object.values(M)), extra = H.map((h, j) => j).filter(j => !mapped.has(j) && !/^(م|#|الرقم|رقم|عمود \d+)$/.test(H[j]));
      const cellOf = (r, k, ai) => { if (M[k] == null) return ""; const v = r[M[k]]; return blank(v) && k === "name" ? st.mfill.get(ai * 1e4 + M[k]) ?? "" : v; };
      const out = []; st.dmap = new Map();
      sh.rows.slice(start).forEach((r, i) => {
        const ai = start + i; if (!r || !r.some(c => !blank(c))) return;
        const txt = k => String(cellOf(r, k, ai) ?? "").trim(), name = txt("name"), errors = [], warns = [];
        if (name && name === String(hdr[M.name] ?? "").trim()) return;
        if (!name){ if (r.some(c => !blank(c) && !numbering(c))) out.push({ row: ai + 1, errors: ["اسم الجهة المانحة ناقص"], warns, dkey: "" }); return; }
        const e = reg(st.dmap, name), note = (l, v) => { const line = `${l}: ${String(v).replace(/\s*\n\s*/g, "، ")}`.slice(0, 600); if (!e.notes.includes(line)) e.notes.push(line); };
        ["kind", "geo", "contactName", "applyUrl"].forEach(k => { const v = txt(k); if (v && !e[k]) e[k] = v.slice(0, k === "applyUrl" ? 500 : 200); });
        const ph = txt("phone").replace(/\.0$/, ""); if (ph && !e.phone) e.phone = (/^5\d{8}$/.test(ph) ? "0" + ph : ph).slice(0, 40);
        const em = txt("email"); if (em){ if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)){ if (!e.email) e.email = em.slice(0, 160); } else { warns.push("بريد غير صحيح: أُضيف إلى الملاحظات"); note("البريد", em); } }
        const ws = txt("website"); if (ws){ if (/^(https?:\/\/|www\.)|\.\w{2,}(\/|$)/i.test(ws)){ if (!e.website) e.website = (/^https?:/i.test(ws) ? ws : "https://" + ws).slice(0, 500); } else note(H[M.website], ws); }
        ["openDate", "closeDate"].forEach(k => { const raw = cellOf(r, k, ai); if (blank(raw)) return; const p = parseDate(raw); if (p.v){ if (!e[k]) e[k] = p.v; } else note(H[M[k]], raw); });
        const f = txt("fields"); if (f) f.split(/[\n،,;]+/).map(t => t.trim()).filter(Boolean).forEach(t => { if (!e.fields.includes(t) && e.fields.length < 30) e.fields.push(t.slice(0, 120)); });
        if (txt("notes")) note("ملاحظات", txt("notes"));
        extra.forEach(j => { const v = r[j]; if (!blank(v)) note(H[j], v); });
        out.push({ row: ai + 1, donorName: name, dkey: e.key, errors, warns });
      });
      st.items = out;
    }
    async function makeDonors(keys, res){
      for (const k of keys){ const e = st.dmap.get(k); if (!e || e.id) continue;
        if (e.ex){ e.id = e.ex.id; const p = fillPatch(R.donorBy(e.ex.id) || e.ex, e); if (Object.keys(p).length){ await R.saveDonor(e.id, p); res.updated++; } continue; }
        const names = e.names.slice().sort((a, b) => b.length - a.length), p = fillPatch({}, e);
        e.id = await R.saveDonor(null, { ...p, name: names[0], ...(names.length > 1 ? { aliases: names.slice(1, 21) } : {}), importedAt: R.now() }); res.donors++;
      }
    }
    async function run(){
      const res = { ok: 0, fail: 0, skipped: 0, donors: 0, updated: 0, msg: "" };
      if (st.mode === "donors"){
        const keys = [...new Set(st.items.filter(x => !x.errors.length).map(x => x.dkey))];
        if (!keys.length || !(await UI.confirm(`حفظ ${keys.length} جهة مانحة (إضافة الجديدة وتكميل بيانات الموجودة)؟`, { ok: "استيراد" }))) return;
        busy = true; const btn = box.querySelector('[data-im="go"]'); btn.disabled = true; btn.textContent = "جارٍ الاستيراد…";
        try { await makeDonors(keys, res); R.audit("fund.import", "", String(st.file || "").slice(0, 120), `${res.donors} جهة جديدة · ${res.updated} جهة أُكملت`); }
        catch (e){ console.error(e); res.msg = "توقف الاستيراد: " + (e.code === "permission-denied" ? "لا تملك الصلاحية" : "حدث خطأ"); }
        busy = false; st.res = res; st.step = 4; paint(); return;
      }
      const take = st.items.filter(x => !x.errors.length && (!x.dup || st.dupMode === "add"));
      if (!take.length) return;
      const nNew = [...new Set(take.filter(x => x.dkey.startsWith("new:")).map(x => x.dkey))].length;
      if (!(await UI.confirm(`استيراد ${take.length} طلب دعم${nNew ? ` وإضافة ${nNew} جهة مانحة جديدة` : ""}؟`, { ok: "استيراد" }))) return;
      busy = true; const btn = box.querySelector('[data-im="go"]'); btn.disabled = true; btn.textContent = "جارٍ الاستيراد…";
      res.skipped = st.items.length - take.length;
      try {
        // donors first (one per donor, whatever the spelling); in the yearly sheet every listed donor is kept
        await makeDonors(st.mode === "years" ? [...st.dmap.keys()] : [...new Set(take.map(x => x.dkey))], res);
        // numbers: one transaction reserves them all
        const y = +today().slice(0, 4), ref = S.db.collection("fundMeta").doc("counter");
        const first = await S.db.runTransaction(async tx => { const s = await tx.get(ref), d = s.exists ? s.data() : null, last = d && d.year === y ? d.last : 0; tx.set(ref, { year: y, last: last + take.length }); return last + 1; });
        for (let i = 0; i < take.length; i += 400){
          const batch = S.db.batch();
          take.slice(i, i + 400).forEach((x, j) => {
            const at = R.now(), no = `FR-${y}-${String(first + i + j).padStart(4, "0")}`, e = st.dmap.get(x.dkey), donorId = e.id;
            batch.set(S.db.collection("fundGrants").doc(), { ...x.g, no, donorId, donorName: (R.donorBy(donorId) || {}).name || bestName(e), files: [], archived: false,
              history: [{ from: "", to: x.g.status, at, by: S.me, note: "مستورد من Excel: " + String(st.file || "").slice(0, 120) }], importedAt: at, importFile: String(st.file || "").slice(0, 200), createdBy: S.me, createdAt: at, updatedAt: at, updatedBy: S.me });
          });
          try { await batch.commit(); res.ok += Math.min(400, take.length - i); } catch (e){ console.error(e); res.fail += Math.min(400, take.length - i); res.msg = "تعذّر حفظ بعض السجلات: " + (e.code === "permission-denied" ? "لا تملك الصلاحية أو بعض القيم غير مقبولة" : "حاول مرة أخرى"); }
        }
        R.audit("fund.import", "", String(st.file || "").slice(0, 120), `${res.ok} طلب · ${res.donors} جهة`);
      } catch (e){ console.error(e); res.fail = take.length - res.ok; res.msg = "توقف الاستيراد: " + (e.code === "permission-denied" ? "لا تملك الصلاحية" : "حدث خطأ"); }
      busy = false; st.res = res; st.step = 4; paint();
    }
    box.addEventListener("change", e => {
      const t = e.target;
      if (t.matches("[data-imf]") && t.files[0]) load(t.files[0]);
      if (t.matches("[data-ims]")){ setSheet(+t.value); paint(); }
      if (t.matches("[data-immode]")){ st.mode = t.value; st.map = guess(st.headers, listOf()); paint(); }
      if (t.matches("[data-imh]")){ st.hi = Math.max(0, Math.min(st.sheets[st.si].rows.length - 1, +t.value - 1)); reHead(true); paint(); }
      if (t.matches("[data-imsub]")){ st.sub = t.checked; reHead(false); paint(); }
      if (t.matches("[data-imy]")){ const y = +t.value; if (y >= 2000 && y <= 2100) st.year = y; }
      if (t.matches("[data-imassoc]")) st.assoc = t.value;
      if (t.matches("[data-imm]")){ const k = t.dataset.imm; if (t.value === "") delete st.map[k]; else st.map[k] = +t.value; paint(); }
      if (t.name === "dup"){ st.dupMode = t.value; paint(); }
    });
    box.addEventListener("click", e => {
      const b = e.target.closest("[data-im]"); if (!b) return; const k = b.dataset.im;
      if (k === "close") close();
      if (k === "back"){ st.step--; paint(); }
      if (k === "check"){
        if (st.mode === "years"){ if (donorCol(st.headers) < 0 || !yearBlocks(st.headers).length){ UI.toast("لم أجد في صف العناوين عمود «الجهة» وأعمدة «هل دعمنا 2024» وما يشبهها", "err"); return; } validateYears(); }
        else { const miss = listOf().filter(f => f[3] && st.map[f[0]] == null); if (miss.length){ UI.toast("طابق الحقول المطلوبة: " + miss.map(f => f[1]).join("، "), "err"); return; } st.mode === "donors" ? validateDonors() : validateGrants(); }
        if (!st.items.length){ UI.toast("لم أجد صفوف بيانات تحت صف العناوين", "err"); return; } st.step = 3; paint();
      }
      if (k === "go") run();
      if (k === "done"){ back.remove(); box.remove(); location.hash = st.mode === "donors" ? "#/funds/donors" : "#/funds/requests"; R.draw(); }
    });
    paint();
  }

  document.addEventListener("click", e => {
    const fx = e.target.closest("#frActs [data-fx], #frView [data-fx]"); if (fx){ const k = fx.dataset.fx; if (k === "import") importDlg(); else exportDlg(k === "pdf" ? "pdf" : "xlsx"); return; }
    const rp = e.target.closest("#frView [data-rep]"); if (rp){ rep = rp.dataset.rep; R.draw(); }
  });
  R.importDlg = importDlg; R._io = { statusOf, parseDate, parseAmount, headerRow, buildHeaders, guess, report, core, monthOf, amountsIn, reasonOf, detectMode, yearBlocks };
})();
