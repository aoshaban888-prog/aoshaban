/* The home page's «نظرة تحليلية» and the month calendar card.
   Everything is computed from the data dash.js already gathered for this person and the chosen mode (event "app:dashdata":
   top-level, non-archived tasks the person may read), so nothing is fetched twice and nothing beyond their permissions shows.
   - Period: today, 7 / 30 days, this month, last month, this year, or a custom range (kept in UserPrefs "dash".period).
   - Task status (donut): the tasks active during the period, by their CURRENT status (new + todo = «لم تبدأ»; cancelled left
     out). Overdue is not a status: it is shown beside the chart, never as a slice, so no task counts twice.
   - Trend (line): per day (or per month for long ranges) — tasks created (createdAt), tasks completed (doneAt), and tasks that
     became overdue (the day after their due date, when they were not done by then; read from due + doneAt, not from today's status).
   - The month calendar: the unified calendar's own events (Calendar.allEvents), filtered by mode; nothing is copied.
   Charts are plain SVG (no library), drawn again when the data, the period, the theme or the width changes. */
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
  const fmtFull = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { weekday: "long", day: "numeric", month: "long" });
  const num = n => Number(n || 0).toLocaleString("ar-SA-u-nu-latn");
  const T = () => window.Tasks;
  const dark = () => { const t = document.documentElement.dataset.theme; return t ? t !== "light" : matchMedia("(prefers-color-scheme: dark)").matches; };
  const pref = () => (window.Dash ? Dash.pref() : {});
  let last = null;

  /* ---------- the period ---------- */
  const PERIODS = [["today", "اليوم"], ["7d", "آخر 7 أيام"], ["30d", "آخر 30 يوماً"], ["month", "هذا الشهر"], ["prev", "الشهر السابق"], ["year", "هذا العام"], ["custom", "فترة مخصصة"]];
  function range(){
    const p = pref().period || { id: "30d" }, td = today(), d = D(td);
    switch (p.id){
      case "today": return { from: td, to: td, id: "today" };
      case "7d": return { from: add(td, -6), to: td, id: "7d" };
      case "month": return { from: td.slice(0, 8) + "01", to: td, id: "month" };
      case "prev": { const a = new Date(d.getFullYear(), d.getMonth() - 1, 1, 12), b = new Date(d.getFullYear(), d.getMonth(), 0, 12); return { from: ymd(a), to: ymd(b), id: "prev" }; }
      case "year": return { from: td.slice(0, 4) + "-01-01", to: td, id: "year" };
      case "custom": { let a = p.from || add(td, -29), b = p.to || td; if (a > b) [a, b] = [b, a]; return { from: a, to: b, id: "custom" }; }
      default: return { from: add(td, -29), to: td, id: "30d" };
    }
  }
  const setPeriod = patch => { if (!window.Dash) return; const p = Dash.pref(); Dash.savePref({ ...p, period: { ...(p.period || {}), ...patch } }); };

  /* ---------- buckets: days, or months for long ranges ---------- */
  function buckets(r){
    const n = span(r.from, r.to), out = [];
    if (n <= 92){ for (let i = 0; i < n; i++){ const k = add(r.from, i); out.push({ key: k, from: k, to: k, label: fmtDay.format(D(k)), long: fmtFull.format(D(k)) }); } return { unit: "day", list: out }; }
    let d = D(r.from.slice(0, 8) + "01");
    while (ymd(d) <= r.to){ const a = ymd(d), e = new Date(d.getFullYear(), d.getMonth() + 1, 0, 12), b = ymd(e) > r.to ? r.to : ymd(e); out.push({ key: a.slice(0, 7), from: a < r.from ? r.from : a, to: b, label: fmtMon.format(d), long: new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "long", year: "numeric" }).format(d) }); d = new Date(d.getFullYear(), d.getMonth() + 1, 1, 12); }
    return { unit: "month", list: out };
  }

  /* ---------- the numbers ---------- */
  const STATUS = [
    { id: "todo", label: "لم تبدأ", c: ["#8B9AB0", "#8B9AB0"], list: "all" },
    { id: "doing", label: "قيد التنفيذ", c: ["#2563EB", "#60A5FA"], list: "doing" },
    { id: "waiting", label: "بانتظار طرف آخر", c: ["#D97706", "#F59E0B"], list: "waiting" },
    { id: "deferred", label: "مؤجلة", c: ["#8B5CF6", "#A78BFA"], list: "all" },
    { id: "done", label: "مكتملة", c: ["#059669", "#10B981"], list: "done" },
  ];
  const SERIES = [
    { id: "created", label: "المهام الجديدة", c: ["#77519F", "#9F7BC7"], dash: "" },
    { id: "done", label: "المهام المكتملة", c: ["#059669", "#10B981"], dash: "" },
    { id: "late", label: "أصبحت متأخرة", c: ["#DC2626", "#EF4444"], dash: "5 4" },
  ];
  const lateFrom = t => { if (!t.due || t.status === "cancelled" || t.status === "deferred") return ""; const s = add(t.due, 1), dn = t.status === "done" ? dayOf(t.doneAt) : ""; if (t.status === "done" && (!dn || dn <= t.due)) return ""; return s; };
  function compute(all, r){
    const td = today();
    // the donut: tasks active during the period, by current status
    const active = all.filter(t => {
      if (t.status === "cancelled") return false;
      const c = dayOf(t.createdAt); if (c && c > r.to) return false;
      if (t.status === "done"){ const dn = dayOf(t.doneAt); return !dn || dn >= r.from; }
      return true;
    });
    const by = { todo: 0, doing: 0, waiting: 0, deferred: 0, done: 0 };
    active.forEach(t => { const s = t.status === "new" ? "todo" : t.status; if (s in by) by[s]++; });
    const lateNow = active.filter(t => t.status !== "done" && t.status !== "deferred" && t.due && t.due < td).length;
    // the trend
    const B = buckets(r), idx = new Map(), at = d => { if (!d || d < r.from || d > r.to) return -1; const k = B.unit === "day" ? d : d.slice(0, 7); return idx.has(k) ? idx.get(k) : -1; };
    B.list.forEach((b, i) => idx.set(b.key, i));
    const s = { created: B.list.map(() => 0), done: B.list.map(() => 0), late: B.list.map(() => 0) };
    all.forEach(t => {
      let i = at(dayOf(t.createdAt)); if (i >= 0) s.created[i]++;
      if (t.status === "done"){ i = at(dayOf(t.doneAt)); if (i >= 0) s.done[i]++; }
      const lf = lateFrom(t); if (lf && lf <= td){ i = at(lf); if (i >= 0) s.late[i]++; }
    });
    const noCreated = all.filter(t => !t.createdAt).length;
    return { by, total: active.length, lateNow, B, s, noCreated };
  }

  /* ---------- the donut ---------- */
  function donut(m){
    const box = $("anDonut"); if (!box) return;
    const dk = dark() ? 1 : 0, R = 70, W = 18, C = 2 * Math.PI * R, total = m.total;
    let svg = `<svg viewBox="0 0 180 180" class="an-dn" role="img" aria-label="توزيع المهام حسب الحالة: ${total}">`;
    if (!total) svg += `<circle cx="90" cy="90" r="${R}" fill="none" stroke="var(--line)" stroke-width="${W}"/>`;
    else {
      let off = 0; const gap = STATUS.filter(s => m.by[s.id]).length > 1 ? 2 : 0;
      STATUS.forEach(s => { const v = m.by[s.id]; if (!v) return; const len = v / total * C;
        svg += `<circle class="an-arc" data-st="${s.id}" cx="90" cy="90" r="${R}" fill="none" stroke="${s.c[dk]}" stroke-width="${W}" stroke-dasharray="${Math.max(0.01, len - gap)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 90 90)" tabindex="0" role="button" aria-label="${esc(s.label)}: ${v}"><title>${esc(s.label)}: ${v} (${Math.round(v / total * 100)}%)</title></circle>`;
        off += len; });
    }
    svg += `<text x="90" y="86" text-anchor="middle" class="an-dn-n">${num(total)}</text><text x="90" y="108" text-anchor="middle" class="an-dn-l">${total ? "مهمة" : ""}</text></svg>`;
    const legend = total ? `<ul class="an-lg">${STATUS.map(s => { const v = m.by[s.id], p = total ? Math.round(v / total * 100) : 0;
      return `<li><button type="button" data-st="${s.id}"${v ? "" : " disabled"}><i style="background:${s.c[dk]}"></i><span>${esc(s.label)}</span><b>${num(v)}</b><small>${p}%</small></button></li>`; }).join("")}</ul>
      <button type="button" class="an-late${m.lateNow ? "" : " ok"}" data-late><span>${m.lateNow ? "⏰" : "✓"}</span><span>${m.lateNow ? `منها ${num(m.lateNow)} متأخرة` : "لا مهام متأخرة"}</span></button>` : `<p class="an-empty">لا توجد مهام لعرضها</p>`;
    box.innerHTML = `<div class="an-dn-wrap">${svg}</div><div class="an-dn-side">${legend}</div>`;
  }

  /* ---------- the trend ---------- */
  let hidden = new Set(); try { hidden = new Set(JSON.parse(localStorage.getItem("app-an-hide") || "[]")); } catch {}
  const nice = mx => { if (mx <= 4) return [4, 1]; const raw = mx / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p, st = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; return [Math.ceil(mx / st) * st, st]; };
  // monotone cubic (no overshoot below zero)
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
  function trend(m){
    const box = $("anTrend"); if (!box) return;
    const dk = dark() ? 1 : 0, rtl = document.documentElement.dir !== "ltr";
    const W = Math.max(280, box.clientWidth || 600), H = W < 480 ? 200 : 230, padL = 34, padR = 12, padT = 12, padB = 26;
    const list = m.B.list, n = list.length, vis = SERIES.filter(s => !hidden.has(s.id));
    const mx = Math.max(1, ...vis.flatMap(s => m.s[s.id])), [top, step] = nice(mx);
    const iw = W - padL - padR, ih = H - padT - padB;
    // time runs right-to-left in Arabic, left-to-right in English
    const X = i => n === 1 ? padL + iw / 2 : (rtl ? padL + iw - i * iw / (n - 1) : padL + i * iw / (n - 1));
    const Y = v => padT + ih - v / top * ih;
    let g = "";
    for (let v = 0; v <= top + 1e-9; v += step){ const y = Y(v).toFixed(1); g += `<line x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}" class="an-grid${v === 0 ? " base" : ""}"/><text x="${padL - 6}" y="${(+y + 4)}" text-anchor="end" class="an-ax">${num(v)}</text>`; }
    const every = Math.max(1, Math.ceil(n / (W < 480 ? 4 : 7)));
    list.forEach((b, i) => { if (i % every === 0 || i === n - 1 && n < 3) g += `<text x="${X(i).toFixed(1)}" y="${H - 6}" text-anchor="middle" class="an-ax">${esc(b.label)}</text>`; });
    let lines = "";
    vis.forEach(s => { const pts = m.s[s.id].map((v, i) => [X(i), Y(v)]); const ordered = rtl ? pts.slice().reverse() : pts;
      lines += `<path d="${curve(ordered)}" fill="none" stroke="${s.c[dk]}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ""} class="an-line"/>`;
      if (n <= 31) lines += m.s[s.id].map((v, i) => v ? `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="2.6" fill="${s.c[dk]}" stroke="var(--surface)" stroke-width="1.5"/>` : "").join("");
    });
    const tot = k => m.s[k].reduce((a, b) => a + b, 0);
    const legend = SERIES.map(s => `<button type="button" class="an-key" data-ser="${s.id}" aria-pressed="${!hidden.has(s.id)}"><i style="--c:${s.c[dk]}"${s.dash ? ' class="dash"' : ""}></i>${esc(s.label)} <b>${num(tot(s.id))}</b></button>`).join("");
    const cr = tot("created"), dn = tot("done"), days = span(range().from, range().to);
    // one text node, so the interface translation can match the whole sentence
    const sum = `<p class="an-sum"><span>${cr || dn ? `أُنجزت ${num(dn)} من ${num(cr)} مهمة أُضيفت خلال الفترة · بمعدل ${(dn / days).toFixed(1)} إنجاز يومياً` : "لا نشاط على المهام خلال هذه الفترة"}</span>${m.noCreated ? ` <span class="muted-text">(${num(m.noCreated)} مهمة قديمة بلا تاريخ إنشاء لا تدخل في «الجديدة»)</span>` : ""}</p>`;
    box.innerHTML = `<div class="an-keys" role="group" aria-label="سلاسل البيانات">${legend}</div>
      <div class="an-plot"><svg viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="اتجاه الإنجاز والإنتاجية">${g}${lines}<line class="an-cross" y1="${padT}" y2="${padT + ih}" x1="0" x2="0" visibility="hidden"/><rect class="an-hit" x="${padL}" y="${padT}" width="${iw}" height="${ih}" fill="transparent"/></svg><div class="an-tip" hidden></div></div>${sum}`;
    // hover: the nearest bucket, its values in a tooltip
    const svg = box.querySelector("svg"), tip = box.querySelector(".an-tip"), cross = box.querySelector(".an-cross");
    const move = ev => {
      const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W;
      let i = n === 1 ? 0 : Math.round((rtl ? (padL + iw - x) : (x - padL)) / (iw / (n - 1))); i = Math.max(0, Math.min(n - 1, i));
      const cx = X(i); cross.setAttribute("x1", cx); cross.setAttribute("x2", cx); cross.setAttribute("visibility", "visible");
      tip.innerHTML = `<b>${esc(list[i].long)}</b>${vis.map(s => `<span><i style="background:${s.c[dk]}"></i>${esc(s.label)}<b>${num(m.s[s.id][i])}</b></span>`).join("")}`;
      tip.hidden = false; const px = cx / W * r.width; tip.style.left = Math.min(r.width - tip.offsetWidth - 4, Math.max(4, px - tip.offsetWidth / 2)) + "px";
    };
    svg.addEventListener("pointermove", move); svg.addEventListener("pointerdown", move);
    svg.addEventListener("pointerleave", () => { tip.hidden = true; cross.setAttribute("visibility", "hidden"); });
  }

  /* ---------- the card ---------- */
  function head(){
    const r = range(), p = pref().period || {};
    $("anPeriod").innerHTML = PERIODS.map(([k, l]) => `<button type="button" role="radio" data-per="${k}" aria-checked="${r.id === k}">${l}</button>`).join("");
    const cu = $("anCustom"); cu.hidden = r.id !== "custom";
    if (r.id === "custom"){ $("anFrom").value = r.from; $("anTo").value = r.to; }
    $("anRange").textContent = r.from === r.to ? fmtFull.format(D(r.from)) : `${fmtDay.format(D(r.from))} – ${fmtDay.format(D(r.to))}`;
  }
  function draw(){
    if (!last || !$("dhAnalytics")) return;
    const m = compute(last.all, range());
    $("dhAnalytics").classList.remove("loading");
    head(); donut(m); trend(m);
  }
  document.addEventListener("click", e => {
    const per = e.target.closest("#anPeriod [data-per]"); if (per){ setPeriod({ id: per.dataset.per }); return; }
    const ser = e.target.closest("#anTrend [data-ser]"); if (ser){ const k = ser.dataset.ser; hidden.has(k) ? hidden.delete(k) : hidden.add(k); if (hidden.size === SERIES.length) hidden.delete(k); try { localStorage.setItem("app-an-hide", JSON.stringify([...hidden])); } catch {} draw(); return; }
    const st = e.target.closest("#anDonut [data-st]"); if (st){ const s = STATUS.find(x => x.id === st.dataset.st); if (s){ location.hash = "#/tasks"; setTimeout(() => T() && T().showList && T().showList(s.list), 60); } return; }
    if (e.target.closest("#anDonut [data-late]")){ location.hash = "#/tasks"; setTimeout(() => T() && T().showList && T().showList("overdue"), 60); }
  });
  document.addEventListener("keydown", e => { const s = e.target.closest && e.target.closest(".an-arc"); if (s && (e.key === "Enter" || e.key === " ")){ e.preventDefault(); s.dispatchEvent(new MouseEvent("click", { bubbles: true })); } });
  document.addEventListener("change", e => { if (e.target.id === "anFrom" || e.target.id === "anTo"){ const a = $("anFrom").value, b = $("anTo").value; if (a && b) setPeriod({ id: "custom", from: a, to: b }); } });

  /* ---------- the month calendar ---------- */
  let calMonth = today().slice(0, 7), calDay = today();
  const hDay = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { day: "numeric" });
  const hMon = new Intl.DateTimeFormat("ar-SA-u-ca-islamic-umalqura-nu-latn", { month: "long", year: "numeric" });
  const gMon = new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { month: "long", year: "numeric" });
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
    const cells = [...Array(42)].map((_, i) => add(start, i)), lastRowOut = cells.slice(35).every(c => c.slice(0, 7) !== calMonth), shown = lastRowOut ? cells.slice(0, 35) : cells;
    const head = [...Array(7)].map((_, i) => `<span>${esc(wd.format(D(add("2026-11-29", i))))}</span>`).join("");
    const grid = shown.map(c => { const list = byDay.get(c) || [], out = c.slice(0, 7) !== calMonth, kinds = [...new Map(list.map(e => [e.color || "var(--accent)", 1])).keys()].slice(0, 3);
      return `<button type="button" class="mc-d${out ? " out" : ""}${c === td ? " now" : ""}${c === calDay ? " sel" : ""}" data-cday="${c}" aria-label="${esc(fmtFull.format(D(c)))}${list.length ? ` · ${list.length}` : ""}" aria-pressed="${c === calDay}"><b>${D(c).getDate()}</b><small>${hDay.format(D(c))}</small><span class="mc-dots">${kinds.map(k => `<i style="background:${esc(k)}"></i>`).join("")}</span></button>`; }).join("");
    const dayList = (byDay.get(calDay) || []).slice().sort((a, b) => String(a.time || "99").localeCompare(String(b.time || "99")));
    const tl = t => t && window.SmartTask ? SmartTask.timeLabel(t) : "";
    const det = `<div class="mc-det"><div class="mc-dh"><b>${esc(fmtFull.format(D(calDay)))}</b><span>${dayList.length ? `${num(dayList.length)} ${dayList.length === 1 ? "موعد" : "مواعيد"}` : ""}</span></div>
      <ul>${dayList.map(e => `<li style="--c:${esc(e.color || "var(--accent)")}"><button type="button" data-cev="${esc(e.key)}"><span class="mc-t">${tl(e.time) || "—"}</span><span class="mc-n${e.done ? " done" : ""}">${esc(e.title)}</span><span class="mc-k">${esc(e.kindLabel || "")}</span></button></li>`).join("") || `<li class="mc-none">لا مواعيد في هذا اليوم</li>`}</ul></div>`;
    $("dhCalTitle").innerHTML = `${esc(gMon.format(first))} <small>${esc(hMon.format(first))}</small>`;
    box.innerHTML = `<div class="mc-grid"><div class="mc-wd">${head}</div><div class="mc-days">${grid}</div></div>${det}`;
    box._evs = evs;
  }
  document.addEventListener("click", e => {
    const card = e.target.closest("#dhCalCard"); if (!card) return;
    const nav = e.target.closest("[data-cnav]");
    if (nav){ const k = nav.dataset.cnav; if (k === "now"){ calMonth = today().slice(0, 7); calDay = today(); } else { const d = D(calMonth + "-01"); d.setMonth(d.getMonth() + (k === "next" ? 1 : -1)); calMonth = ymd(d).slice(0, 7); } calendar(); return; }
    const day = e.target.closest("[data-cday]"); if (day){ calDay = day.dataset.cday; if (calDay.slice(0, 7) !== calMonth) calMonth = calDay.slice(0, 7); calendar(); return; }
    const ev = e.target.closest("[data-cev]"); if (ev){ const x = ($("dhCalBody")._evs || []).find(y => y.key === ev.dataset.cev); if (!x) return;
      if (x.task && window.TaskDetail) TaskDetail.open(x.task); else if (x.ext) window.open(x.ext, "_blank", "noopener"); else if (x.href) location.hash = x.href; return; }
    if (e.target.closest("#dhCalAdd")){ const i = $("tTitle"); if (i){ i.scrollIntoView({ block: "center", behavior: "smooth" }); i.focus(); i.value = "موعد " + (calDay !== today() ? fmtFull.format(D(calDay)) + " " : ""); } }
  });

  /* ---------- when to draw ---------- */
  window.addEventListener("app:dashdata", e => { last = e.detail; draw(); calendar(); });
  window.addEventListener("app:gcal", calendar);
  window.addEventListener("app:theme", draw);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  let rw = 0, lastW = 0;
  const ro = new ResizeObserver(() => { const w = ($("anTrend") || {}).clientWidth || 0; if (Math.abs(w - lastW) < 8) return; lastW = w; clearTimeout(rw); rw = setTimeout(draw, 120); });
  const watch = () => { const t = $("anTrend"); if (t) ro.observe(t); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();

  window.DashAnalytics = { compute, range, buckets, PERIODS };
})();
