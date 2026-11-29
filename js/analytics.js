/* The home page's «نظرة تحليلية»: a set of charts the person chooses per dashboard mode (js/dash-custom.js).
   Everything is computed from data the site already read for this person and mode (event "app:dashdata" from dash.js:
   top-level, non-archived tasks they may read; plus Life goals/habits, registry projects and letters they can open),
   so nothing is fetched twice, nothing beyond their permissions shows, and a hidden chart is not computed at all.
   Base charts (shown by default):
   - trend    اتجاه الإنجاز: per day (per month for long ranges) — created (createdAt), completed (doneAt), became overdue
              (the day after the due date when not done by then; from due + doneAt, never from today's status).
   - status   توزيع حالات المهام: tasks active in the period by current status; overdue shown beside it, never as a slice.
   - domain   توزيع المهام حسب المجال: the same task set by life area / projects / other work / other personal.
   - goals    تقدم الأهداف الشخصية: each active goal's progress (tasks or a number toward a target), per area.
   Optional charts: projects, letters, priority, habits.
   Period: today, 7 / 30 days, this month, last month, this year, or a custom range (saved per mode). Plain SVG / HTML. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TZ = "Asia/Riyadh";
  const isoDay = new Intl.DateTimeFormat("en-CA", { timeZone: TZ });
  const dayOf = iso => { if (!iso) return ""; if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso; const t = Date.parse(iso); return t ? isoDay.format(new Date(t)) : ""; };
  const today = () => isoDay.format(new Date());
  const D = s => new Date(s + "T12:00:00");
  const pad = n => String(n).padStart(2, "0");
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const add = (s, n) => { const d = D(s); d.setDate(d.getDate() + n); return ymd(d); };
  const span = (a, b) => Math.round((D(b) - D(a)) / 864e5) + 1;
  const fmtDay = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "short" });
  const fmtMon = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "short", year: "2-digit" });
  const fmtMonL = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "long", year: "numeric" });
  const fmtFull = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long" });
  const fmtDate = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { day: "numeric", month: "short", year: "numeric" });
  const num = n => Number(n || 0).toLocaleString("ar-SA-u-nu-latn");
  const pctOf = (v, t) => t ? Math.round(v / t * 100) : 0;
  const T = () => window.Tasks, C = () => window.TaskCore;
  const dark = () => { const t = document.documentElement.dataset.theme; return t ? t !== "light" : matchMedia("(prefers-color-scheme: dark)").matches; };
  const pref = () => (window.Dash ? Dash.pref() : { mode: "all" });
  const can = h => (window.Dash ? Dash.can(h) : true);
  const EMPTY = "لا توجد بيانات كافية للعرض";
  const go = (hash, list) => { location.hash = hash; if (list) setTimeout(() => T() && T().showList && T().showList(list), 60); };
  let last = null;

  /* ---------- the charts the person can choose ---------- */
  const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const CHARTS = {
    trend: { label: "اتجاه الإنجاز", base: true, size: "l", icon: '<path d="M3 17l5-5 4 3 8-8"/><path d="M15 7h5v5"/>', note: "الجديدة حسب تاريخ الإنشاء، والمكتملة حسب تاريخ الإنجاز، والمتأخرة في اليوم التالي لتاريخ الاستحقاق إن لم تُنجز قبله" },
    status: { label: "توزيع حالات المهام", base: true, size: "s", icon: '<path d="M12 3a9 9 0 1 0 9 9h-9z"/><path d="M15 3.5A9 9 0 0 1 20.5 9H15z"/>', note: "المهام النشطة خلال الفترة بحالتها الحالية. التأخر ليس حالة مستقلة، فيُعرض بجانب المخطط دون تكرار المهمة" },
    domain: { label: "توزيع المهام حسب المجال", base: true, size: "m", icon: '<path d="M4 5h10M4 10h16M4 15h7M4 20h12"/>', note: "المهام النشطة خلال الفترة حسب مجال الحياة أو المشروع. كثرة المهام لا تعني بالضرورة جهداً أكبر" },
    goals: { label: "تقدم الأهداف الشخصية", base: true, size: "m", icon: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>', note: "تقدّم كل هدف من مهامه المرتبطة أو من قيمته الحالية نحو المستهدف. لا يُجمع الجانب الروحاني أو الأسري في رقم إجمالي", avail: () => !!window.Life, off: ["work"] },
    projects: { label: "تحليل المشاريع", size: "m", icon: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', note: "مشاريع السجل بنسبة الإنجاز المعتمدة في صفحة المشروع", avail: () => !!window.Projects && can("#/projects/registry"), off: ["personal"] },
    letters: { label: "تحليل الخطابات", size: "m", icon: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6 8.5-6"/>', note: "الخطابات المنشأة خلال الفترة حسب تاريخ الإنشاء", avail: () => can("#/hr/letters"), off: ["personal"] },
    priority: { label: "توزيع المهام حسب الأولوية", size: "s", icon: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>', note: "المهام المفتوحة حالياً حسب أولويتها" },
    habits: { label: "العادات اليومية", size: "m", icon: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M3 10h18M8 15l2 2 4-4"/>', note: "أيام إنجاز كل عادة خلال الفترة (حتى 60 يوماً)", avail: () => !!(window.Life && Life.habits), off: ["work"] },
  };
  const SIZES = { s: "صغير", m: "متوسط", l: "كبير" };
  // the person's chart setup for the current mode: order, on/off and size per chart
  function setup(p = pref()){
    const c = p.charts || {}, mode = p.mode || "all", keys = Object.keys(CHARTS);
    const order = (c.order || []).filter(k => CHARTS[k]); keys.forEach(k => { if (!order.includes(k)) order.push(k); });
    const on = {}, size = {};
    keys.forEach(k => { const d = CHARTS[k]; on[k] = c.on && k in c.on ? !!c.on[k] : (!!d.base && !(d.off || []).includes(mode)); size[k] = SIZES[(c.size || {})[k]] ? c.size[k] : d.size; });
    return { order, on, size };
  }
  const visible = (p = pref()) => { const s = setup(p); return s.order.filter(k => s.on[k] && (!CHARTS[k].avail || CHARTS[k].avail())); };

  /* ---------- the period ---------- */
  const PERIODS = [["today", "اليوم"], ["7d", "آخر 7 أيام"], ["30d", "آخر 30 يوماً"], ["month", "هذا الشهر"], ["prev", "الشهر السابق"], ["year", "هذا العام"], ["custom", "فترة مخصصة"]];
  function range(p = pref()){
    const pr = p.period || { id: "30d" }, td = today(), d = D(td);
    switch (pr.id){
      case "today": return { from: td, to: td, id: "today" };
      case "7d": return { from: add(td, -6), to: td, id: "7d" };
      case "month": return { from: td.slice(0, 8) + "01", to: td, id: "month" };
      case "prev": { const a = new Date(d.getFullYear(), d.getMonth() - 1, 1, 12), b = new Date(d.getFullYear(), d.getMonth(), 0, 12); return { from: ymd(a), to: ymd(b), id: "prev" }; }
      case "year": return { from: td.slice(0, 4) + "-01-01", to: td, id: "year" };
      case "custom": { let a = pr.from || add(td, -29), b = pr.to || td; if (a > b) [a, b] = [b, a]; return { from: a, to: b, id: "custom" }; }
      default: return { from: add(td, -29), to: td, id: "30d" };
    }
  }
  const setPeriod = patch => { if (!window.Dash) return; const p = Dash.pref(); Dash.savePref({ ...p, period: { ...(p.period || {}), ...patch } }); };
  function buckets(r){
    const n = span(r.from, r.to), out = [];
    if (n <= 92){ for (let i = 0; i < n; i++){ const k = add(r.from, i); out.push({ key: k, label: fmtDay.format(D(k)), long: fmtFull.format(D(k)) }); } return { unit: "day", list: out }; }
    let d = D(r.from.slice(0, 8) + "01");
    while (ymd(d) <= r.to){ out.push({ key: ymd(d).slice(0, 7), label: fmtMon.format(d), long: fmtMonL.format(d) }); d = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12); }
    return { unit: "month", list: out };
  }
  const bucketIndex = (B, r) => { const idx = new Map(B.list.map((b, i) => [b.key, i])); return day => { if (!day || day < r.from || day > r.to) return -1; const k = B.unit === "day" ? day : day.slice(0, 7); return idx.has(k) ? idx.get(k) : -1; }; };

  /* ---------- shared task sets ---------- */
  // tasks active during the period (the donut, the domain bars): created by its end, open now or completed within it
  const activeIn = (all, r) => all.filter(t => {
    if (t.status === "cancelled") return false;
    const c = dayOf(t.createdAt); if (c && c > r.to) return false;
    if (t.status === "done"){ const dn = dayOf(t.doneAt); return !dn || dn >= r.from; }
    return true;
  });
  const isLate = (t, td) => t.status !== "done" && t.status !== "deferred" && t.status !== "cancelled" && t.due && t.due < td;
  const lateFrom = t => { if (!t.due || t.status === "cancelled" || t.status === "deferred") return ""; const dn = t.status === "done" ? dayOf(t.doneAt) : ""; if (t.status === "done" && (!dn || dn <= t.due)) return ""; return add(t.due, 1); };

  /* ---------- trend ---------- */
  const SERIES = [
    { id: "created", label: "المهام الجديدة", c: ["#77519F", "#9F7BC7"], dash: "" },
    { id: "done", label: "المهام المكتملة", c: ["#059669", "#10B981"], dash: "" },
    { id: "late", label: "أصبحت متأخرة", c: ["#DC2626", "#EF4444"], dash: "5 4" },
  ];
  let hidden = new Set(); try { hidden = new Set(JSON.parse(localStorage.getItem("app-an-hide") || "[]")); } catch {}
  const nice = mx => { if (mx <= 4) return [4, 1]; const raw = mx / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p, st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; return [Math.ceil(mx / st) * st, st]; };
  function curve(pts){
    if (pts.length < 2) return pts.length ? `M${pts[0][0]},${pts[0][1]}` : "";
    const n = pts.length, dx = [], m = [], t = [];
    for (let i = 0; i < n - 1; i++){ dx[i] = pts[i + 1][0] - pts[i][0]; m[i] = (pts[i + 1][1] - pts[i][1]) / dx[i]; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (let i = 1; i < n - 1; i++) t[i] = m[i - 1] * m[i] <= 0 ? 0 : (m[i - 1] + m[i]) / 2;
    for (let i = 0; i < n - 1; i++){ if (m[i] === 0){ t[i] = t[i + 1] = 0; continue; } const a = t[i] / m[i], b = t[i + 1] / m[i], h = a * a + b * b; if (h > 9){ const k = 3 / Math.sqrt(h); t[i] = k * a * m[i]; t[i + 1] = k * b * m[i]; } }
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < n - 1; i++){ const h = dx[i] / 3; d += ` C${(pts[i][0] + h).toFixed(1)},${(pts[i][1] + t[i] * h).toFixed(1)} ${(pts[i + 1][0] - h).toFixed(1)},${(pts[i + 1][1] - t[i + 1] * h).toFixed(1)} ${pts[i + 1][0].toFixed(1)},${pts[i + 1][1].toFixed(1)}`; }
    return d;
  }
  function trendData(all, r){
    const B = buckets(r), at = bucketIndex(B, r), td = today();
    const s = { created: B.list.map(() => 0), done: B.list.map(() => 0), late: B.list.map(() => 0) };
    all.forEach(t => {
      let i = at(dayOf(t.createdAt)); if (i >= 0) s.created[i]++;
      if (t.status === "done"){ i = at(dayOf(t.doneAt)); if (i >= 0) s.done[i]++; }
      const lf = lateFrom(t); if (lf && lf <= td){ i = at(lf); if (i >= 0) s.late[i]++; }
    });
    return { B, s, noCreated: all.filter(t => !t.createdAt).length };
  }
  function lineChart(box, B, series, vals, opts = {}){
    const dk = dark() ? 1 : 0, rtl = document.documentElement.dir !== "ltr";
    const W = Math.max(260, box.clientWidth || 600), H = W < 480 ? 190 : 220, padL = 34, padR = 12, padT = 12, padB = 26;
    const list = B.list, n = list.length, vis = series.filter(s => !(opts.hidden || new Set()).has(s.id));
    const mx = Math.max(1, ...vis.flatMap(s => vals[s.id])), [top, step] = nice(mx), iw = W - padL - padR, ih = H - padT - padB;
    const X = i => n === 1 ? padL + iw / 2 : (rtl ? padL + iw - i * iw / (n - 1) : padL + i * iw / (n - 1)), Y = v => padT + ih - v / top * ih;
    let g = "";
    for (let v = 0; v <= top + 1e-9; v += step){ const y = Y(v).toFixed(1); g += `<line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" class="an-grid${v === 0 ? " base" : ""}"/><text x="${padL - 6}" y="${(+y + 4)}" text-anchor="end" class="an-ax">${num(v)}</text>`; }
    const every = Math.max(1, Math.ceil(n / (W < 480 ? 4 : 7)));
    list.forEach((b, i) => { if (i % every === 0) g += `<text x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="an-ax">${esc(b.label)}</text>`; });
    let lines = "";
    vis.forEach(s => { const pts = vals[s.id].map((v, i) => [X(i), Y(v)]), ordered = rtl ? pts.slice().reverse() : pts;
      lines += `<path d="${curve(ordered)}" fill="none" stroke="${s.c[dk]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""}/>`;
      if (n <= 31) lines += vals[s.id].map((v, i) => v ? `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2.6" fill="${s.c[dk]}" stroke="var(--surface)" stroke-width="1.5"/>` : "").join("");
    });
    const plot = document.createElement("div"); plot.className = "an-plot";
    plot.innerHTML = `<svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${esc(opts.label || "")}">${g}${lines}<line class="an-cross" y1="${padT}" y2="${padT + ih}" x1="0" x2="0" visibility="hidden"/><rect x="${padL}" y="${padT}" width="${iw}" height="${ih}" fill="transparent"/></svg><div class="an-tip" hidden></div>`;
    const svg = plot.querySelector("svg"), tip = plot.querySelector(".an-tip"), cross = plot.querySelector(".an-cross");
    const move = ev => {
      const rc = svg.getBoundingClientRect(), x = (ev.clientX - rc.left) / rc.width * W;
      let i = n === 1 ? 0 : Math.round((rtl ? (padL + iw - x) : (x - padL)) / (iw / (n - 1))); i = Math.max(0, Math.min(n - 1, i));
      const cx = X(i); cross.setAttribute("x1", cx); cross.setAttribute("x2", cx); cross.setAttribute("visibility", "visible");
      tip.innerHTML = `<b>${esc(list[i].long)}</b>${vis.map(s => `<span><i style="background:${s.c[dk]}"></i>${esc(s.label)}<b>${num(vals[s.id][i])}</b></span>`).join("")}`;
      tip.hidden = false; const px = cx / W * rc.width; tip.style.left = Math.min(rc.width - tip.offsetWidth - 4, Math.max(4, px - tip.offsetWidth / 2)) + "px";
    };
    svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move);
    svg.addEventListener("pointerleave", () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); });
    return plot;
  }
  function trend(box, d){
    const m = trendData(d.all, d.r), dk = dark() ? 1 : 0, tot = k => m.s[k].reduce((a, b) => a + b, 0);
    const keys = `<div class="an-keys" role="group" aria-label="سلاسل البيانات">${SERIES.map(s => `<button type="button" class="an-key" data-ser="${s.id}" aria-pressed="${!hidden.has(s.id)}"><i style="--c:${s.c[dk]}"${s.dash ? ' class="dash"' : ""}></i>${esc(s.label)} <b>${num(tot(s.id))}</b></button>`).join("")}</div>`;
    const cr = tot("created"), dn = tot("done"), days = span(d.r.from, d.r.to);
    box.innerHTML = keys;
    if (!cr && !dn && !tot("late")){ box.insertAdjacentHTML("beforeend", `<p class="an-empty an-empty-box">${EMPTY}</p>`); return; }
    box.append(lineChart(box, m.B, SERIES, m.s, { hidden, label: CHARTS.trend.label }));
    // one text node, so the interface translation can match the whole sentence
    box.insertAdjacentHTML("beforeend", `<p class="an-sum"><span>${`أُنجزت ${num(dn)} من ${num(cr)} مهمة أُضيفت خلال الفترة · بمعدل ${(dn / days).toFixed(1)} إنجاز يومياً`}</span>${m.noCreated ? ` <span class="muted-text">(${num(m.noCreated)} مهمة قديمة بلا تاريخ إنشاء لا تدخل في «الجديدة»)</span>` : ""}</p>`);
  }

  /* ---------- task status (donut) ---------- */
  const STATUS = [
    { id: "todo", label: "لم تبدأ", c: ["#8B9AB0", "#8B9AB0"], list: "all" },
    { id: "doing", label: "قيد التنفيذ", c: ["#2563EB", "#60A5FA"], list: "doing" },
    { id: "waiting", label: "بانتظار طرف آخر", c: ["#D97706", "#F59E0B"], list: "waiting" },
    { id: "deferred", label: "مؤجلة", c: ["#8B5CF6", "#A78BFA"], list: "all" },
    { id: "done", label: "مكتملة", c: ["#059669", "#10B981"], list: "done" },
  ];
  function statusData(all, r){
    const act = activeIn(all, r), td = today(), by = { todo: 0, doing: 0, waiting: 0, deferred: 0, done: 0 };
    act.forEach(t => { const s = t.status === "new" ? "todo" : t.status; if (s in by) by[s]++; });
    return { by, total: act.length, lateNow: act.filter(t => isLate(t, td)).length };
  }
  function status(box, d){
    const m = statusData(d.all, d.r), dk = dark() ? 1 : 0, R = 70, W = 18, Cc = 2 * Math.PI * R, total = m.total;
    let svg = `<svg viewBox="0 0 180 180" class="an-dn" role="img" aria-label="توزيع المهام حسب الحالة: ${total}">`;
    if (!total) svg += `<circle cx="90" cy="90" r="${R}" fill="none" stroke="var(--line)" stroke-width="${W}"/>`;
    else { let off = 0; const gap = STATUS.filter(s => m.by[s.id]).length > 1 ? 2 : 0;
      STATUS.forEach(s => { const v = m.by[s.id]; if (!v) return; const len = v / total * Cc;
        svg += `<circle class="an-arc" data-st="${s.id}" cx="90" cy="90" r="${R}" fill="none" stroke="${s.c[dk]}" stroke-width="${W}" stroke-dasharray="${Math.max(0.01, len - gap)} ${Cc}" stroke-dashoffset="${-off}" transform="rotate(-90 90 90)" tabindex="0" role="button" aria-label="${esc(s.label)}: ${v}"><title>${esc(s.label)}: ${v} (${pctOf(v, total)}%)</title></circle>`;
        off += len; }); }
    svg += `<text x="90" y="86" text-anchor="middle" class="an-dn-n">${num(total)}</text><text x="90" y="108" text-anchor="middle" class="an-dn-l">${total ? "مهمة" : ""}</text></svg>`;
    const side = total ? `<ul class="an-lg">${STATUS.map(s => { const v = m.by[s.id];
      return `<li><button type="button" data-st="${s.id}"${v ? "" : " disabled"}><i style="background:${s.c[dk]}"></i><span>${esc(s.label)}</span><b>${num(v)}</b><small>${pctOf(v, total)}%</small></button></li>`; }).join("")}</ul>
      <button type="button" class="an-late${m.lateNow ? "" : " ok"}" data-late><span>${m.lateNow ? "⏰" : "✓"}</span><span>${m.lateNow ? `منها ${num(m.lateNow)} متأخرة` : "لا مهام متأخرة"}</span></button>` : `<p class="an-empty">لا توجد مهام لعرضها</p>`;
    box.innerHTML = `<div class="an-donut"><div class="an-dn-wrap">${svg}</div><div class="an-dn-side">${side}</div></div>`;
  }

  /* ---------- domains (horizontal bars) ---------- */
  const DFILT = [["all", "الكل"], ["open", "المفتوحة"], ["done", "المكتملة"], ["late", "المتأخرة"]];
  let dfilt = "all"; try { dfilt = localStorage.getItem("app-an-dom") || "all"; } catch {}
  function domainOf(t){
    if (t.area){ const a = (window.LifeAreas || []).find(x => x.id === t.area); return { key: "a:" + t.area, label: a ? a.name : t.area, href: "#/life/" + t.area }; }
    if (t.projectId) return { key: "p", label: "إدارة المشاريع", href: "#/projects/registry" };
    return t.scope === "personal" ? { key: "op", label: "مهام شخصية أخرى", list: "all" } : { key: "ow", label: "مهام العمل الأخرى", list: "all" };
  }
  function domain(box, d){
    const td = today(), set = activeIn(d.all, d.r).filter(t => dfilt === "all" ? true : dfilt === "done" ? t.status === "done" : dfilt === "late" ? isLate(t, td) : t.status !== "done");
    const g = new Map(); set.forEach(t => { const k = domainOf(t); const x = g.get(k.key) || { ...k, n: 0 }; x.n++; g.set(k.key, x); });
    const rows = [...g.values()].sort((a, b) => b.n - a.n), mx = Math.max(1, ...rows.map(r => r.n)), total = set.length;
    box.innerHTML = `<div class="an-seg an-seg-sm" role="radiogroup" aria-label="تصفية المهام">${DFILT.map(([k, l]) => `<button type="button" role="radio" data-dom="${k}" aria-checked="${dfilt === k}">${l}</button>`).join("")}</div>` +
      (rows.length ? `<ul class="an-bars">${rows.map(r => `<li><button type="button" data-dhref="${esc(r.href || "")}" data-dlist="${esc(r.list || "")}" title="${esc(r.label)}: ${r.n} (${pctOf(r.n, total)}%)"><span class="an-bl">${esc(r.label)}</span><span class="an-bt"><i style="width:${Math.max(2, r.n / mx * 100)}%"></i></span><b>${num(r.n)}</b><small>${pctOf(r.n, total)}%</small></button></li>`).join("")}</ul>` : `<p class="an-empty an-empty-box">${EMPTY}</p>`);
  }

  /* ---------- goals ---------- */
  const goalProg = g => {
    const tasks = (T() && T().list || []).filter(t => t.goalId === g.id && t.status !== "cancelled"), done = tasks.filter(t => t.status === "done");
    if (g.measure === "number"){ const cur = (+g.start || 0) + done.reduce((s, t) => s + (+t.goalValue || 0), 0), tgt = +g.target || 0; return { pct: tgt ? Math.min(100, Math.round(cur / tgt * 100)) : 0, cur, tgt, unit: g.unit || "", measurable: tgt > 0 }; }
    return { pct: tasks.length ? Math.round(done.length / tasks.length * 100) : 0, cur: done.length, tgt: tasks.length, unit: "", tasks: true, measurable: tasks.length > 0 };
  };
  const RADIAL_AREAS = ["career", "learning", "finance", "health"]; // no single score for faith or family
  function goals(box){
    const areas = window.LifeAreas || [], list = window.Life ? Life.goals().filter(g => g.status !== "done" && g.status !== "paused") : [];
    const rows = list.map(g => ({ g, p: goalProg(g), a: areas.find(x => x.id === g.area) })).filter(x => x.p.measurable);
    if (!rows.length){ box.innerHTML = `<p class="an-empty an-empty-box">${EMPTY}</p><a class="link an-more" href="#/life/goals">أضف هدفاً قابلاً للقياس</a>`; return; }
    const radial = RADIAL_AREAS.map(id => { const rs = rows.filter(x => x.g.area === id); if (!rs.length) return ""; const a = areas.find(x => x.id === id), v = Math.round(rs.reduce((s, x) => s + x.p.pct, 0) / rs.length), C2 = 2 * Math.PI * 22;
      return `<a class="an-rad sensitive" href="#/life/${id}" title="${esc(a.name)}: ${v}%"><svg viewBox="0 0 56 56" aria-hidden="true"><circle cx="28" cy="28" r="22" fill="none" stroke="var(--line)" stroke-width="6"/><circle cx="28" cy="28" r="22" fill="none" stroke="${a.color}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(v / 100 * C2).toFixed(1)} ${C2.toFixed(1)}" transform="rotate(-90 28 28)"/></svg><b>${v}%</b><span>${esc(a.short)}</span></a>`; }).join("");
    rows.sort((a, b) => (a.g.due || "9").localeCompare(b.g.due || "9"));
    box.innerHTML = (radial ? `<div class="an-rads">${radial}</div>` : "") + `<ul class="an-goals">${rows.slice(0, 6).map(({ g, p, a }) => `<li class="sensitive"><a href="#/life/goals"><span class="an-gt"><i style="background:${a ? a.color : "var(--accent)"}"></i><b data-i18n-skip>${esc(g.title)}</b></span><span class="an-gb"><span class="an-bt"><i style="width:${p.pct}%;background:${a ? a.color : "var(--accent)"}"></i></span><b>${p.pct}%</b></span><small>${p.tasks ? `<span>${num(p.cur)} / ${num(p.tgt)} مهام</span>` : `<span data-i18n-skip>${num(p.cur)} / ${num(p.tgt)} ${esc(p.unit)}</span>`}${g.due ? ` · <span>${esc(fmtDate.format(D(g.due)))}</span>` : ""}</small></a></li>`).join("")}</ul>${rows.length > 6 ? `<a class="link an-more" href="#/life/goals">كل الأهداف (${num(rows.length)})</a>` : ""}`;
  }

  /* ---------- optional: projects ---------- */
  function projects(box){
    const list = window.Projects ? Projects.list().filter(p => p.status !== "cancelled") : [], td = today();
    if (!list.length){ box.innerHTML = `<p class="an-empty an-empty-box">${EMPTY}</p>`; return; }
    const rows = list.map(p => { const pr = Math.round(Projects.progress(p)), h = Projects.health(p, pr), ts = (T() && T().list || []).filter(t => t.projectId === p.id && !t.parentId && t.status !== "cancelled"); return { p, pr, h, done: ts.filter(t => t.status === "done").length, n: ts.length }; });
    const cnt = { all: rows.length, active: rows.filter(x => x.p.status === "active").length, done: rows.filter(x => x.p.status === "done").length, hold: rows.filter(x => x.p.status === "onhold").length, late: rows.filter(x => x.p.status !== "done" && x.p.end && x.p.end < td).length };
    const chips = [["الإجمالي", cnt.all], ["نشطة", cnt.active], ["مكتملة", cnt.done], ["متوقفة", cnt.hold], ["تجاوزت الموعد", cnt.late]].map(([l, v]) => `<span class="an-chip"><b>${num(v)}</b>${l}</span>`).join("");
    const top = rows.filter(x => x.p.status !== "done").sort((a, b) => (a.p.end || "9").localeCompare(b.p.end || "9")).slice(0, 5);
    box.innerHTML = `<div class="an-chips">${chips}</div>` + (top.length ? `<ul class="an-goals">${top.map(x => `<li><a href="#/projects/registry" data-proj="${esc(x.p.id)}"><span class="an-gt"><i style="background:${x.h[1]}"></i><b data-i18n-skip>${esc(x.p.name || "")}</b><em style="color:${x.h[1]}">${esc(x.h[0])}</em></span><span class="an-gb"><span class="an-bt"><i style="width:${x.pr}%"></i></span><b>${x.pr}%</b></span><small><span>${num(x.done)} / ${num(x.n)} مهام</span>${x.p.end ? ` · <span>${esc(fmtDate.format(D(x.p.end)))}</span>` : ""}</small></a></li>`).join("")}</ul>` : "");
  }
  /* ---------- optional: letters per period ---------- */
  function columns(box, B, vals, color, label, href){
    const W = Math.max(260, box.clientWidth || 500), H = 170, padL = 30, padB = 22, padT = 8, iw = W - padL - 8, ih = H - padB - padT, n = B.list.length, rtl = document.documentElement.dir !== "ltr";
    const mx = Math.max(1, ...vals), [top, step] = nice(mx), bw = Math.max(2, Math.min(28, iw / n - 3));
    let g = ""; for (let v = 0; v <= top + 1e-9; v += step){ const y = (padT + ih - v / top * ih).toFixed(1); g += `<line x1="${padL}" x2="${W - 8}" y1="${y}" y2="${y}" class="an-grid${v === 0 ? " base" : ""}"/><text x="${padL - 6}" y="${+y + 4}" text-anchor="end" class="an-ax">${num(v)}</text>`; }
    const every = Math.max(1, Math.ceil(n / (W < 480 ? 4 : 7)));
    B.list.forEach((b, i) => { const cx = rtl ? padL + iw - (i + .5) * iw / n : padL + (i + .5) * iw / n, h = vals[i] / top * ih;
      if (vals[i]) g += `<rect x="${(cx - bw / 2).toFixed(1)}" y="${(padT + ih - h).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${color}"><title>${esc(b.long)}: ${vals[i]}</title></rect>`;
      if (i % every === 0) g += `<text x="${cx.toFixed(1)}" y="${H - 5}" text-anchor="middle" class="an-ax">${esc(b.label)}</text>`; });
    box.insertAdjacentHTML("beforeend", `<a class="an-colwrap" href="${href}" aria-label="${esc(label)}"><svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img">${g}</svg></a>`);
  }
  function letters(box, d){
    const B = buckets(d.r), at = bucketIndex(B, d.r), vals = B.list.map(() => 0), ls = (T() && T().letters || []).filter(l => l.status !== "cancelled");
    ls.forEach(l => { const i = at(dayOf(l.createdAt)); if (i >= 0) vals[i]++; });
    const tot = vals.reduce((a, b) => a + b, 0);
    box.innerHTML = `<p class="an-big"><b>${num(tot)}</b> <span>خطاباً خلال الفترة</span></p>`;
    if (!tot){ box.insertAdjacentHTML("beforeend", `<p class="an-empty an-empty-box">${EMPTY}</p>`); return; }
    columns(box, B, vals, dark() ? "#9F7BC7" : "#77519F", CHARTS.letters.label, "#/hr/letters");
  }
  /* ---------- optional: priority ---------- */
  function priority(box, d){
    const open = d.all.filter(t => !["done", "cancelled", "deferred"].includes(t.status)), P = (C() && C().PRIORITIES || []).slice().reverse();
    if (!open.length){ box.innerHTML = `<p class="an-empty an-empty-box">${EMPTY}</p>`; return; }
    const mx = Math.max(1, ...P.map(p => open.filter(t => t.priority === p.id).length));
    box.innerHTML = `<ul class="an-bars">${P.map(p => { const n = open.filter(t => t.priority === p.id).length; return `<li><button type="button" data-dlist="all" title="${esc(p.label)}: ${n}"><span class="an-bl">${esc(p.label)}</span><span class="an-bt"><i style="width:${n ? Math.max(2, n / mx * 100) : 0}%;background:${p.color}"></i></span><b>${num(n)}</b><small>${pctOf(n, open.length)}%</small></button></li>`; }).join("")}</ul>`;
  }
  /* ---------- optional: habits ---------- */
  function habits(box, d){
    const hs = window.Life && Life.habits ? Life.habits() : [];
    if (!hs.length){ box.innerHTML = `<p class="an-empty an-empty-box">${EMPTY}</p><a class="link an-more" href="#/life/habits">أضف عادة</a>`; return; }
    const to = d.r.to, n = Math.min(60, span(d.r.from, to)), days = [...Array(n)].map((_, i) => add(to, i - n + 1)), cells = Math.min(n, 21);
    box.innerHTML = `<ul class="an-habits">${hs.slice(0, 6).map(h => { const log = h.log || {}, done = days.filter(x => log[x]).length;
      return `<li class="sensitive"><a href="#/life/habits"><span class="an-gt"><b data-i18n-skip>${esc(h.title || h.name || "")}</b><small>${num(done)} / ${num(n)}</small></span><span class="an-strip">${days.slice(-cells).map(x => `<i class="${log[x] ? "on" : ""}" title="${esc(fmtDay.format(D(x)))}"></i>`).join("")}</span><b>${pctOf(done, n)}%</b></a></li>`; }).join("")}</ul>`;
  }

  const DRAW = { trend, status, domain, goals, projects, letters, priority, habits };

  /* ---------- the card ---------- */
  function head(r){
    $("anPeriod").innerHTML = PERIODS.map(([k, l]) => `<button type="button" role="radio" data-per="${k}" aria-checked="${r.id === k}">${l}</button>`).join("");
    $("anCustom").hidden = r.id !== "custom";
    if (r.id === "custom"){ $("anFrom").value = r.from; $("anTo").value = r.to; }
    $("anRange").textContent = r.from === r.to ? fmtFull.format(D(r.from)) : `${fmtDay.format(D(r.from))} – ${fmtDay.format(D(r.to))}`;
  }
  function draw(){
    const card = $("dhAnalytics"), flow = $("anFlow"); if (!card || !flow || !last) return;
    const p = pref(), keys = visible(p), sz = setup(p).size;
    card.classList.remove("loading");
    card.classList.toggle("an-none", !keys.length);
    if (!keys.length){ flow.innerHTML = ""; return; }
    const r = range(p), d = { ...last, r };
    head(r);
    // keep the boxes that stay, in the person's order; hidden charts are removed and not computed
    [...flow.children].forEach(el => { if (!keys.includes(el.dataset.chart)) el.remove(); });
    keys.forEach(k => {
      let el = flow.querySelector(`[data-chart="${k}"]`);
      if (!el){ el = document.createElement("section"); el.className = "an-box"; el.dataset.chart = k; el.setAttribute("aria-labelledby", "anh-" + k);
        el.innerHTML = `<div class="an-bh"><span class="an-bi">${I(CHARTS[k].icon)}</span><h3 id="anh-${k}">${esc(CHARTS[k].label)}</h3><span class="an-note" tabindex="0" title="${esc(CHARTS[k].note)}">ⓘ</span></div><div class="an-body"></div>`; }
      el.dataset.size = sz[k]; flow.append(el);
    });
    // every box is in place first, so each chart measures its real width
    flow.querySelectorAll(":scope > .skel-rows").forEach(x => x.remove());
    keys.forEach(k => { const el = flow.querySelector(`[data-chart="${k}"]`);
      try { DRAW[k](el.querySelector(".an-body"), d); } catch (err){ console.error("chart " + k, err); el.querySelector(".an-body").innerHTML = `<p class="an-empty an-empty-box">تعذّر عرض هذا الرسم</p>`; }
    });
  }
  document.addEventListener("click", e => {
    const per = e.target.closest("#anPeriod [data-per]"); if (per){ setPeriod({ id: per.dataset.per }); return; }
    const ser = e.target.closest("#anFlow [data-ser]"); if (ser){ const k = ser.dataset.ser; hidden.has(k) ? hidden.delete(k) : hidden.add(k); if (hidden.size === SERIES.length) hidden.delete(k); try { localStorage.setItem("app-an-hide", JSON.stringify([...hidden])); } catch {} draw(); return; }
    const st = e.target.closest("#anFlow [data-st]"); if (st){ const s = STATUS.find(x => x.id === st.dataset.st); if (s) go("#/tasks", s.list); return; }
    if (e.target.closest("#anFlow [data-late]")){ go("#/tasks", "overdue"); return; }
    const df = e.target.closest("#anFlow [data-dom]"); if (df){ dfilt = df.dataset.dom; try { localStorage.setItem("app-an-dom", dfilt); } catch {} draw(); return; }
    const dh = e.target.closest("#anFlow [data-dhref], #anFlow [data-dlist]");
    if (dh && dh.tagName === "BUTTON"){ if (dh.dataset.dhref) go(dh.dataset.dhref); else go("#/tasks", dfilt === "late" ? "overdue" : dfilt === "done" ? "done" : dh.dataset.dlist || "all"); return; }
    const pj = e.target.closest("#anFlow [data-proj]"); if (pj && window.Projects && Projects.open){ e.preventDefault(); location.hash = "#/projects/registry"; setTimeout(() => Projects.open(pj.dataset.proj), 120); }
  });
  document.addEventListener("keydown", e => { const s = e.target.closest && e.target.closest(".an-arc"); if (s && (e.key === "Enter" || e.key === " ")){ e.preventDefault(); s.dispatchEvent(new MouseEvent("click", { bubbles: true })); } });
  document.addEventListener("change", e => { if (e.target.id === "anFrom" || e.target.id === "anTo"){ const a = $("anFrom").value, b = $("anTo").value; if (a && b) setPeriod({ id: "custom", from: a, to: b }); } });

  /* ---------- the month calendar ---------- */
  let calMonth = today().slice(0, 7), calDay = today();
  const hDay = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "numeric" });
  const hMon = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { month: "long", year: "numeric" });
  const wd = new Intl.DateTimeFormat("ar-SA", { weekday: "short" });
  function calEvents(){
    const all = window.Calendar && Calendar.allEvents ? Calendar.allEvents() : [], mode = pref().mode || "all";
    const ex = window.GCal && GCal.events ? GCal.events() : [];
    return [...all, ...(mode === "work" ? [] : ex)].filter(e => {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date || "")) return false;
      if (mode === "all") return true;
      if (e.task){ const t = T() && T().byId && T().byId.get(e.task); return t ? (window.Dash ? Dash.inMode(t) : true) : false; }
      const personal = e.kind === "goal" || e.kind === "habit" || e.kind === "gcal";
      return mode === "personal" ? personal : !personal;
    });
  }
  function calendar(){
    const box = $("dhCalBody"); if (!box) return;
    const evs = calEvents(), byDay = new Map(); evs.forEach(e => { if (!byDay.has(e.date)) byDay.set(e.date, []); byDay.get(e.date).push(e); });
    const first = D(calMonth + "-01"), start = add(calMonth + "-01", -first.getDay()), td = today();
    const cells = [...Array(42)].map((_, i) => add(start, i)), shown = cells.slice(35).every(c => c.slice(0, 7) !== calMonth) ? cells.slice(0, 35) : cells;
    const head = [...Array(7)].map((_, i) => `<span>${esc(wd.format(D(add("2026-11-29", i))))}</span>`).join("");
    const grid = shown.map(c => { const list = byDay.get(c) || [], out = c.slice(0, 7) !== calMonth, kinds = [...new Map(list.map(e => [e.color || "var(--accent)", 1])).keys()].slice(0, 3);
      return `<button type="button" class="mc-d${out ? " out" : ""}${c === td ? " now" : ""}${c === calDay ? " sel" : ""}" data-cday="${c}" aria-label="${esc(fmtFull.format(D(c)))}${list.length ? ` · ${list.length}` : ""}" aria-pressed="${c === calDay}"><b>${D(c).getDate()}</b><small>${hDay.format(D(c))}</small><span class="mc-dots">${kinds.map(k => `<i style="background:${esc(k)}"></i>`).join("")}</span></button>`; }).join("");
    const dayList = (byDay.get(calDay) || []).slice().sort((a, b) => String(a.time || "99").localeCompare(String(b.time || "99")));
    const tl = t => t && window.SmartTask ? SmartTask.timeLabel(t) : "";
    const det = `<div class="mc-det"><div class="mc-dh"><b>${esc(fmtFull.format(D(calDay)))}</b><span>${dayList.length ? `${num(dayList.length)} ${dayList.length === 1 ? "موعد" : "مواعيد"}` : ""}</span></div>
      <ul>${dayList.map(e => `<li style="--c:${esc(e.color || "var(--accent)")}"><button type="button" data-cev="${esc(e.key)}"><span class="mc-t">${tl(e.time) || "—"}</span><span class="mc-n${e.done ? " done" : ""}">${esc(e.title)}</span><span class="mc-k">${esc(e.kindLabel || "")}</span></button></li>`).join("") || `<li class="mc-none">لا مواعيد في هذا اليوم</li>`}</ul></div>`;
    $("dhCalTitle").innerHTML = `${esc(fmtMonL.format(first))} <small>${esc(hMon.format(first))}</small>`;
    box.innerHTML = `<div class="mc-grid"><div class="mc-wd">${head}</div><div class="mc-days">${grid}</div></div>${det}`;
    box._evs = evs;
  }
  document.addEventListener("click", e => {
    if (!e.target.closest("#dhCalCard")) return;
    const nav = e.target.closest("[data-cnav]");
    if (nav){ const k = nav.dataset.cnav; if (k === "now"){ calMonth = today().slice(0, 7); calDay = today(); } else { const d = D(calMonth + "-01"); d.setMonth(d.getMonth() + (k === "next" ? 1 : -1)); calMonth = ymd(d).slice(0, 7); } calendar(); return; }
    const day = e.target.closest("[data-cday]"); if (day){ calDay = day.dataset.cday; if (calDay.slice(0, 7) !== calMonth) calMonth = calDay.slice(0, 7); calendar(); return; }
    const ev = e.target.closest("[data-cev]"); if (ev){ const x = ($("dhCalBody")._evs || []).find(y => y.key === ev.dataset.cev); if (!x) return;
      if (x.task && window.TaskDetail) TaskDetail.open(x.task); else if (x.ext) window.open(x.ext, "_blank", "noopener"); else if (x.href) location.hash = x.href; return; }
    if (e.target.closest("#dhCalAdd")){ const i = $("tTitle"); if (i){ i.scrollIntoView({ block: "center", behavior: "smooth" }); i.focus(); i.value = "موعد " + (calDay !== today() ? fmtFull.format(D(calDay)) + " " : ""); } }
  });

  /* ---------- when to draw ---------- */
  window.addEventListener("app:dashdata", e => { last = e.detail; draw(); calendar(); });
  ["app:gcal"].forEach(ev => window.addEventListener(ev, calendar));
  ["app:life", "app:projects"].forEach(ev => window.addEventListener(ev, () => { if (last) draw(); }));
  new MutationObserver(() => { if (last) draw(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  let rw = 0, lastW = 0;
  const ro = new ResizeObserver(() => { const w = ($("anFlow") || {}).clientWidth || 0; if (Math.abs(w - lastW) < 8) return; lastW = w; clearTimeout(rw); rw = setTimeout(draw, 120); });
  const watch = () => { const t = $("anFlow"); if (t) ro.observe(t); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();

  window.DashAnalytics = { CHARTS, SIZES, PERIODS, setup, visible, range, buckets, statusData, trendData, activeIn, draw };
})();
