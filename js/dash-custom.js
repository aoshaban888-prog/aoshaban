/* «تخصيص لوحة التحكم»: a side drawer that edits the dashboard layout of one mode (الشامل / العمل / الشخصي).
   - KPI cards, base charts, optional charts and the page modules, each with a switch to show or hide it and drag
     handles (or ↑ ↓) to reorder; charts also take a size (صغير / متوسط / كبير).
   - The default period, the display density, «حفظ التخصيص» and «استعادة الافتراضي» (for the mode being edited).
   Changes are a draft until saved; saving writes UserPrefs "dash".modes[mode] (Firestore userPrefs/{email}), so the
   layout follows the person to other devices and survives signing out. */
(() => {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const MODES = [["all", "الشامل"], ["work", "العمل"], ["personal", "الشخصي"]];
  const MOD_ICON = { slider: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/>', calendar: '<rect x="3" y="4" width="18" height="17" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>', agenda: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>', tasks: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>', work: '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>', attention: '<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>', quick: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>', life: '<path d="M12 21s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.6-7 10-7 10z"/>', prayer: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>', activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>' };
  let box = null, back = null, mode = "all", draft = null, lastFocus = null;

  const A = () => window.DashAnalytics, Dsh = () => window.Dash;
  const avail = k => { const c = A().CHARTS[k]; return !c.avail || c.avail(); };
  const kpiAllowed = ([k, , , href]) => {
    const drop = new Set(Dsh().MODE[mode].kpis); if (drop.has(k)) return false;
    if (k === "inbox") return Dsh().can("#/hr/requests"); if (k === "letters") return Dsh().can("#/hr/letters"); if (k === "goals") return !!window.Life;
    return Dsh().can(href);
  };
  function load(m){
    mode = m; const p = Dsh().prefFor(m), s = A().setup(p);
    draft = { ...p, kpis: p.kpis.slice(), hidden: (p.hidden || []).slice(), order: Dsh().fullOrder(p), charts: { order: s.order.slice(), on: { ...s.on }, size: { ...s.size } }, period: { ...(p.period || { id: "30d" }) } };
  }
  const sw = (attrs, on, label) => `<label class="dc-sw" title="${esc(label)}"><input type="checkbox" role="switch" ${attrs}${on ? " checked" : ""} aria-label="${esc(label)}"><span aria-hidden="true"></span></label>`;
  const mv = (label) => `<span class="dc-mv2"><button type="button" data-mv="-1" aria-label="${esc("تحريك " + label + " للأعلى")}">↑</button><button type="button" data-mv="1" aria-label="${esc("تحريك " + label + " للأسفل")}">↓</button></span>`;
  const row = (key, label, icon, on, extra = "") => `<li class="dc-row${on ? "" : " off"}" draggable="true" data-key="${esc(key)}"><span class="dc-grip" aria-hidden="true">⠿</span><span class="dc-ic">${I(icon)}</span><span class="dc-lbl">${esc(label)}</span>${extra}${mv(label)}${sw(`data-on="${esc(key)}"`, on, label)}</li>`;

  // which sections are open (remembered on this device); closed by default to keep the drawer short
  let openSecs = new Set(); try { openSecs = new Set(JSON.parse(localStorage.getItem("app-dc-open") || "[]")); } catch {}
  const sec = (id, title, cls = "") => `<details class="dc-sec ${cls}" data-sec="${id}"${openSecs.has(id) ? " open" : ""}><summary><span class="dc-st">${esc(title)}</span><span class="dc-sn" data-secn="${id}"></span><span class="dc-chev" aria-hidden="true"></span></summary><div class="dc-sbody">`;
  function secCounts(){
    if (!box) return;
    const n = l => [...box.querySelectorAll(`[data-list${l}] > li`)], c = l => { const all = n(l); return `${all.filter(li => li.querySelector("input").checked).length}/${all.length}`; };
    const put = (id, v) => { const el = box.querySelector(`[data-secn="${id}"]`); if (el) el.textContent = v; };
    put("kpis", c('="kpis"')); put("base", c('="charts-base"')); put("opt", c('="charts-opt"')); put("mods", c('^="mods"'));
  }
  function active(){
    const kp = draft.kpis.filter(k => Dsh().KPI.some(x => x[0] === k && kpiAllowed(x))).length;
    const ch = draft.charts.order.filter(k => draft.charts.on[k] && avail(k)).length;
    const md = draft.order.filter(k => Dsh().CARDS[k] && !["kpis", "analytics"].includes(k) && !draft.hidden.includes(k) && !Dsh().MODE[mode].cards.includes(k)).length;
    return kp + ch + md;
  }
  function paint(){
    const D = Dsh(), K = D.KPI.filter(kpiAllowed), C = A().CHARTS;
    const kOrder = [...draft.kpis.filter(k => K.some(x => x[0] === k)), ...K.map(x => x[0]).filter(k => !draft.kpis.includes(k))];
    const chartRows = base => draft.charts.order.filter(k => !!C[k].base === base && avail(k)).map(k => {
      const size = `<span class="dc-size" role="radiogroup" aria-label="${esc("حجم " + C[k].label)}">${Object.entries(A().SIZES).map(([s, l]) => `<button type="button" role="radio" data-size="${s}" aria-checked="${draft.charts.size[k] === s}" title="${esc(l)}">${esc((window.I18n ? I18n.t(l) : l).slice(0, 1))}</button>`).join("")}</span>`;
      return row(k, C[k].label, C[k].icon, !!draft.charts.on[k], size); }).join("");
    const mods = col => draft.order.filter(k => D.CARDS[k] && D.CARDS[k][1] === col && !D.MODE[mode].cards.includes(k)).map(k => row(k, D.CARDS[k][0], MOD_ICON[k] || '<rect x="4" y="4" width="16" height="16" rx="3"/>', !draft.hidden.includes(k))).join("");
    const top = draft.order.filter(k => k === "slider").map(k => row(k, D.CARDS[k][0], MOD_ICON.slider, !draft.hidden.includes(k))).join("");
    const optRows = chartRows(false);
    box.innerHTML = `<header class="dc-head">
        <div class="dc-ttl"><span class="dc-hic">${I('<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>')}</span><div><h2 id="dcH">تخصيص لوحة التحكم</h2><p>اختر ما تريد ظهوره في صفحتك الرئيسية</p></div></div>
        <button type="button" class="dc-x" data-close aria-label="إغلاق">×</button>
      </header>
      <div class="dc-modes"><span>تخصيص الوضع</span><div class="fm-seg" role="radiogroup" aria-label="الوضع">${MODES.map(([k, l]) => `<button type="button" role="radio" data-emode="${k}" aria-checked="${k === mode}">${l}</button>`).join("")}</div><small class="dc-count"><b>${active()}</b> عنصراً نشطاً</small></div>
      <div class="dc-body">
        ${sec("kpis", "مؤشرات الأداء")}<ul class="dc-list" data-list="kpis">${kOrder.map(k => { const x = D.KPI.find(y => y[0] === k); return row(k, x[1], x[2], draft.kpis.includes(k)); }).join("")}</ul></div></details>
        ${sec("base", "الرسوم البيانية الأساسية")}<ul class="dc-list" data-list="charts-base">${chartRows(true)}</ul></div></details>
        ${optRows ? `${sec("opt", "الرسوم البيانية الاختيارية")}<ul class="dc-list" data-list="charts-opt">${optRows}</ul></div></details>` : ""}
        ${sec("mods", "الوحدات التشغيلية")}${top ? `<ul class="dc-list" data-list="mods-top">${top}</ul>` : ""}<p class="dc-sub">العمود الرئيسي</p><ul class="dc-list" data-list="mods-main">${mods("main")}</ul><p class="dc-sub">العمود الجانبي</p><ul class="dc-list" data-list="mods-side">${mods("side")}</ul></div></details>
        ${sec("opts", "إعدادات العرض", "dc-opts")}
          <label class="dc-field"><span>الفترة الزمنية الافتراضية للرسوم</span><select class="select" data-period>${A().PERIODS.filter(x => x[0] !== "custom").map(([k, l]) => `<option value="${k}"${draft.period.id === k ? " selected" : ""}>${l}</option>`).join("")}${draft.period.id === "custom" ? `<option value="custom" selected>فترة مخصصة</option>` : ""}</select></label>
          <div class="dc-field"><span>كثافة العرض</span><div class="fm-seg" role="radiogroup"><button type="button" role="radio" data-density="comfortable" aria-checked="${draft.density !== "compact"}">مريح</button><button type="button" role="radio" data-density="compact" aria-checked="${draft.density === "compact"}">مضغوط</button></div></div>
        </div></details>
      </div>
      <footer class="dc-foot"><button type="button" class="btn primary" data-save>حفظ التخصيص</button><button type="button" class="btn ghost" data-reset>${I('<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>')}استعادة الافتراضي</button></footer>`;
  }
  // the draft follows the lists' order on screen
  function readLists(){
    const keys = l => [...box.querySelectorAll(`[data-list="${l}"] > li`)].map(li => li.dataset.key);
    const on = l => [...box.querySelectorAll(`[data-list="${l}"] > li`)].filter(li => li.querySelector("input").checked).map(li => li.dataset.key);
    draft.kpis = on("kpis");
    const base = keys("charts-base"), opt = keys("charts-opt"), rest = draft.charts.order.filter(k => !base.includes(k) && !opt.includes(k));
    draft.charts.order = [...base, ...opt, ...rest];
    [...base, ...opt].forEach(k => { draft.charts.on[k] = !!box.querySelector(`[data-list^="charts"] [data-key="${k}"] input`).checked; });
    const top = keys("mods-top"), main = keys("mods-main"), side = keys("mods-side"), seen = new Set([...top, ...main, ...side]);
    const hiddenNow = [...box.querySelectorAll('[data-list^="mods"] > li')].filter(li => !li.querySelector("input").checked).map(li => li.dataset.key);
    draft.order = [...draft.order.filter(k => !seen.has(k) && k !== "slider"), ...top, ...main, ...side];
    draft.hidden = [...draft.hidden.filter(k => !seen.has(k)), ...hiddenNow];
    const c = box.querySelector(".dc-count b"); if (c) c.textContent = active();
    secCounts();
  }

  function open(){
    if (!Dsh() || !A()) return;
    if (box) return close();
    lastFocus = document.activeElement;
    load(Dsh().pref().mode);
    back = document.createElement("div"); back.className = "dc-scrim";
    box = document.createElement("aside"); box.className = "dc-drawer"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "dcH");
    try { openSecs = new Set(JSON.parse(localStorage.getItem("app-dc-open") || "[]")); } catch {}
    paint(); document.body.append(back, box); secCounts();
    box.addEventListener("toggle", e => { const d = e.target.closest && e.target.closest("details[data-sec]"); if (!d) return; d.open ? openSecs.add(d.dataset.sec) : openSecs.delete(d.dataset.sec); try { localStorage.setItem("app-dc-open", JSON.stringify([...openSecs])); } catch {} }, true);
    requestAnimationFrame(() => { back.classList.add("in"); box.classList.add("in"); });
    box.querySelector("[data-close]").focus();
    back.addEventListener("click", close);
    box.addEventListener("change", onChange); box.addEventListener("click", onClick);
    box.addEventListener("dragstart", onDragStart); box.addEventListener("dragover", onDragOver); box.addEventListener("drop", e => e.preventDefault()); box.addEventListener("dragend", onDragEnd);
    document.addEventListener("keydown", onKey, true);
  }
  function close(){
    if (!box) return;
    document.removeEventListener("keydown", onKey, true);
    const b = box, s = back; box = back = null;
    b.classList.remove("in"); s.classList.remove("in");
    setTimeout(() => { b.remove(); s.remove(); }, 220);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function onKey(e){
    if (e.key === "Escape"){ e.stopPropagation(); close(); return; }
    if (e.key === "Tab" && box){ const f = [...box.querySelectorAll("button, input, select, [tabindex]:not([tabindex='-1'])")].filter(x => !x.disabled && x.offsetParent !== null); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a){ e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z){ e.preventDefault(); a.focus(); } }
  }
  function onChange(e){
    const t = e.target;
    if (t.matches("[data-on]")){ t.closest("li").classList.toggle("off", !t.checked); readLists(); return; }
    if (t.matches("[data-period]")){ draft.period = { ...draft.period, id: t.value }; }
  }
  function onClick(e){
    const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.close !== undefined) return close();
    if (b.dataset.emode){ load(b.dataset.emode); paint(); secCounts(); box.querySelector(`[data-emode="${mode}"]`).focus(); return; }
    if (b.dataset.size){ const k = b.closest("li").dataset.key; draft.charts.size[k] = b.dataset.size; b.parentElement.querySelectorAll("button").forEach(x => x.setAttribute("aria-checked", String(x === b))); return; }
    if (b.dataset.mv){ const li = b.closest("li"), d = +b.dataset.mv, sib = d < 0 ? li.previousElementSibling : li.nextElementSibling; if (!sib) return; d < 0 ? sib.before(li) : sib.after(li); readLists(); b.focus(); return; }
    if (b.dataset.density){ draft.density = b.dataset.density; b.parentElement.querySelectorAll("button").forEach(x => x.setAttribute("aria-checked", String(x === b))); return; }
    if (b.dataset.save !== undefined){ readLists(); Dsh().savePref({ ...draft, mode }); UI.toast(`حُفظ تخصيص الوضع ${MODES.find(x => x[0] === mode)[1]}`); close(); return; }
    if (b.dataset.reset !== undefined){
      UI.confirm(`استعادة التخطيط الافتراضي للوضع ${MODES.find(x => x[0] === mode)[1]}؟ تعود البطاقات والرسوم وترتيبها إلى الإعداد الأصلي.`, { ok: "استعادة" }).then(ok => { if (!ok || !box) return; Dsh().resetMode(mode); load(mode); paint(); secCounts(); UI.toast("استُعيد التخطيط الافتراضي"); });
    }
  }
  /* drag and drop inside one list */
  let dragEl = null;
  function onDragStart(e){ const li = e.target.closest(".dc-row"); if (!li) return; dragEl = li; li.classList.add("drag"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", li.dataset.key); } catch {} }
  function onDragOver(e){
    if (!dragEl) return; const li = e.target.closest(".dc-row"); if (!li || li === dragEl || li.parentElement !== dragEl.parentElement) return;
    e.preventDefault(); const r = li.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2; after ? li.after(dragEl) : li.before(dragEl);
  }
  function onDragEnd(){ if (dragEl){ dragEl.classList.remove("drag"); dragEl = null; readLists(); } }

  window.DashCustom = { open, close };
})();
