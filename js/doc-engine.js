/* NasaqDoc: official documents on the association's letterhead (الكليشة), one engine for preview, print and PDF.
   - The letterheads are the ones of الخطابات الرسمية (hrHeads, through HRLetters.heads / headShell): the same image,
     header and footer text, date frame and margins (top, right, left, bottom and the safety gap above the footer).
     No second letterhead store: an association points to its letterhead with associations.headId; without it, a letterhead
     whose name holds the association's name, then the association's own letterhead file when it is an image.
   - Pages are real A4 (210 × 297 mm) built in the DOM: the letterhead is an <img> on every page (not a CSS background,
     so it prints without the browser's «background graphics»), the content flows in the box left free by the margins,
     tables break between rows and repeat their header, a heading never ends a page, paragraphs break between words.
   - Smart fit: from comfortable sizes, the gentlest changes first (paragraph and heading gaps, cell padding, line height,
     then the body size down to 12pt); content is never removed or cut. The first way that saves a page is kept.
   - render() gives the pages; preview(), print() and pdf() all use them, so what is previewed is what prints. */
(() => {
  const T = s => (window.I18n && I18n.t ? I18n.t(s) : s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const MM = 96 / 25.4, PW = 210 * MM, PH = 297 * MM;
  const nkey = s => String(s ?? "").replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[ً-ْٰـ]/g, "").replace(/\s+/g, "").toLowerCase();
  const PLAIN = { top: 16, bottom: 14, right: 18, left: 18, safe: 4 };
  const HEAD_M = { top: 45, bottom: 30, side: 20, right: 20, left: 20, safe: 10 };

  /* ---------- which letterhead ---------- */
  const allHeads = () => (window.HRLetters && HRLetters.heads ? HRLetters.heads() : []);
  const isImage = f => !!(f && f.url) && !/\.(pdf|docx?|dotx)(\?|#|$)/i.test(f.url) && (/\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(f.url) || /\/image\/upload\//.test(f.url));
  const fileHead = a => a && isImage(a.letterheadFile) ? { id: "file:" + a.id, name: `${T("كليشة ملف الجمعية")} (${a.letterheadFile.name || T("صورة")})`, bg: a.letterheadFile.url, margins: { ...HEAD_M }, fromFile: true } : null;
  // the letterheads of an association: its default, those named after it, its own image file; then every other letterhead
  function headsFor(a){
    const hs = allHeads(), linked = [];
    const add = (h, why) => { if (h && !linked.some(x => x.head.id === h.id)) linked.push({ head: h, why }); };
    if (a){
      add(hs.find(h => h.id === a.headId), "default");
      const k = nkey(a.name), ks = nkey(a.shortName);
      hs.forEach(h => { const n = nkey(h.name); if ((k && n.includes(k)) || (ks.length > 2 && n.includes(ks))) add(h, "name"); });
      add(fileHead(a), "file");
    }
    return { linked, others: hs.filter(h => !linked.some(x => x.head.id === h.id)) };
  }
  const defaultHead = a => (headsFor(a).linked[0] || {}).head || null;
  const headById = (id, a) => !id ? null : String(id).startsWith("file:") ? fileHead(a) : allHeads().find(h => h.id === id) || null;
  // why the association has no letterhead (said plainly, nothing made up)
  function noHeadReason(a){
    if (!a) return T("اختر الجمعية أولاً.");
    if (a.letterheadFile && a.letterheadFile.url && !isImage(a.letterheadFile)) return T("كليشة الجمعية المرفقة في ملفها مستند (Word أو PDF) يُستخدم في مكتبة اللوائح ولا يمكن وضعه خلفية للصفحة. اربط الجمعية بكليشة من كليشات الخطابات، أو أنشئ كليشة بصورة التصميم.");
    return T("لا توجد كليشة مرتبطة بهذه الجمعية. اربطها من بيانات الجمعية، أو أنشئ كليشة باسمها في إعدادات الكليشات.");
  }

  /* ---------- pages ---------- */
  const BASE = { fs: 13, lh: 1.45, pg: 5, h2: 13.5, t: 17, cell: 4, gap: 4 };
  const STEPS = [v => v.pg > 3 && (v.pg = 3), v => v.gap > 2.5 && (v.gap = 2.5), v => v.cell > 2.5 && (v.cell = 2.5), v => v.lh > 1.35 && (v.lh = 1.35),
    v => v.fs > 12.5 && ((v.fs = 12.5), (v.h2 = 13)), v => v.lh > 1.3 && (v.lh = 1.3), v => v.fs > 12 && ((v.fs = 12), (v.h2 = 13), (v.t = 16))];
  const varsCss = v => `--fs:${v.fs}pt;--lh:${v.lh};--pg:${v.pg}pt;--h2:${v.h2}pt;--t:${v.t}pt;--cell:${v.cell}px;--gap:${v.gap}mm`;
  function shellOf(head, L){
    if (!head) return { margins: PLAIN, hdr: "", ftr: "", frame: "" };
    if (window.HRLetters && HRLetters.headShell) return HRLetters.headShell(head, L || {});
    const m = { ...HEAD_M, ...(head.margins || {}) }; return { margins: { ...m, right: m.right ?? m.side, left: m.left ?? m.side }, hdr: "", ftr: "", frame: "" };
  }
  function pageEl(head, sh, v, first, cls){
    const m = sh.margins, p = document.createElement("article");
    p.className = "nd-page"; p.dir = "rtl";
    p.innerHTML = `${head && head.bg ? `<img class="nd-bg" src="${esc(head.bg)}" alt="" crossorigin="anonymous">` : ""}${sh.hdr}${sh.ftr}${first ? sh.frame : ""}
      <div class="nd-box" style="top:${m.top}mm;right:${m.right}mm;left:${m.left}mm;bottom:${(+m.bottom || 0) + (+m.safe || 0)}mm"><div class="nd-c${cls ? " " + esc(cls) : ""}" style="${varsCss(v)}"></div></div>`;
    if (head && head.bg && /^data:/.test(head.bg)) p.querySelector(".nd-bg").removeAttribute("crossorigin");
    return p;
  }
  function paginate(o, sh, v){
    const host = document.createElement("div"); host.className = "nd-host"; host.setAttribute("aria-hidden", "true"); document.body.append(host);
    const pages = []; let box = null;
    const newPage = () => { const p = pageEl(o.head, sh, v, !pages.length, o.cls); host.append(p); pages.push(p); box = p.querySelector(".nd-c"); };
    const fits = () => box.scrollHeight <= box.clientHeight + 0.5;
    newPage();
    const src = document.createElement("div"); src.innerHTML = (o.head ? "" : o.plainHead || "") + (o.html || "");
    const queue = [...src.children];
    // rows (or list items) that fit stay; the rest go on, under a repeated header
    // a table row too tall for the space left: its longest cell (plain text) breaks between words, at least two lines stay on
    // this page, and a «(تابع)» row carries the rest (the same entry, not a new one: no number, no repeated topic).
    // Tables marked data-rows="whole" (signatures) never break a row.
    const splitRow = (table, tr) => {
      if (table.dataset.rows === "whole") return null;
      const cells = [...tr.children]; let ci = -1, most = 0;
      cells.forEach((c, i) => { const n = c.children.length ? 0 : c.textContent.length; if (n > most){ most = n; ci = i; } });
      if (ci < 0 || most < 40) return null;
      const cell = cells[ci], full = cell.textContent, toks = full.split(/(\s+)/), lh = parseFloat(getComputedStyle(cell).lineHeight) || 20;
      const textH = () => { const r = document.createRange(); r.selectNodeContents(cell); return r.getBoundingClientRect().height; };
      let lo = 1, hi = toks.length - 1, k = 0;
      while (lo <= hi){ const mid = (lo + hi) >> 1; cell.textContent = toks.slice(0, mid).join("").replace(/\s+$/, ""); if (fits()){ k = mid; lo = mid + 1; } else hi = mid - 1; }
      cell.textContent = toks.slice(0, k).join("").replace(/\s+$/, "");
      const rest = toks.slice(k).join("").replace(/^\s+/, "");
      if (!k || !rest || textH() < lh * 1.9){ cell.textContent = full; return null; }
      const cont = tr.cloneNode(true); cont.classList.add("nd-rowcont"); tr.classList.add("nd-rowsplit");
      [...cont.children].forEach((c, i) => { c.textContent = i === ci ? rest : ""; });
      const lab = [...cont.children].find((c, i) => i !== ci && i !== 0); if (lab) lab.textContent = T("(تابع)");
      return cont;
    };
    const splitRows = (el, isTable) => {
      const holder = isTable ? el.tBodies[0] : el; if (!holder) return null;
      const moved = [];
      while (!fits() && holder.children.length){ moved.unshift(holder.lastElementChild); holder.lastElementChild.remove(); }
      // the space left is used: the first row that did not fit starts here and continues on the next page
      if (isTable && moved.length){ const first = moved[0]; holder.append(first); const cont = splitRow(el, first); if (cont) moved[0] = cont; else first.remove(); }
      if (!holder.children.length){ moved.forEach(r => holder.append(r)); el.remove(); return { whole: el }; }
      if (!moved.length) return { done: true };
      const rest = el.cloneNode(false); rest.classList.add("nd-cont");
      // the continued table keeps its column widths (colgroup) and repeats its header
      if (isTable){ el.querySelectorAll(":scope > colgroup").forEach(cg => rest.append(cg.cloneNode(true))); if (el.tHead) rest.append(el.tHead.cloneNode(true)); const tb = document.createElement("tbody"); moved.forEach(r => tb.append(r)); rest.append(tb); }
      else { rest.setAttribute("start", String((+el.getAttribute("start") || 1) + el.children.length)); moved.forEach(r => rest.append(r)); }
      return { rest };
    };
    let guard = 0;
    while (queue.length && guard++ < 4000){
      const b = queue.shift();
      if (b.classList && b.classList.contains("nd-break")){ if (box.children.length) newPage(); continue; } // the template starts a new page here
      box.append(b);
      if (fits()) continue;
      if (b.tagName === "TABLE" || b.tagName === "OL" || b.tagName === "UL"){
        const r = splitRows(b, b.tagName === "TABLE");
        if (r && r.done) continue;
        if (r && r.rest){ newPage(); queue.unshift(r.rest); continue; }
      }
      if (b.parentNode) b.remove();
      if (!box.children.length){
        // alone on an empty page and still too tall: a paragraph breaks between words; anything else stays (it cannot be smaller than a page)
        if (b.tagName === "P"){
          const words = b.textContent.split(" ");
          let lo = 1, hi = words.length - 1, best = 1;
          while (lo <= hi){ const mid = (lo + hi) >> 1; b.textContent = words.slice(0, mid).join(" "); box.append(b); const ok = fits(); b.remove(); if (ok){ best = mid; lo = mid + 1; } else hi = mid - 1; }
          const rest = b.cloneNode(false); rest.classList.add("nd-cont"); rest.textContent = words.slice(best).join(" ");
          b.textContent = words.slice(0, best).join(" "); box.append(b); newPage(); if (rest.textContent.trim()) queue.unshift(rest); continue;
        }
        box.append(b); if (queue.length) newPage(); continue;
      }
      // a paragraph at the foot of a page continues on the next one (at least two lines on each side), instead of leaving a gap
      if (b.tagName === "P" && b.textContent.trim().split(" ").length > 12){
        const words = b.textContent.split(" "), lh = parseFloat(getComputedStyle(box).lineHeight) || 20;
        let lo = 1, hi = words.length - 1, best = 0;
        while (lo <= hi){ const mid = (lo + hi) >> 1; b.textContent = words.slice(0, mid).join(" "); box.append(b); const ok = fits(); const h = b.getBoundingClientRect().height; b.remove(); if (ok && h >= lh * 1.9){ best = mid; lo = mid + 1; } else if (ok) lo = mid + 1; else hi = mid - 1; }
        if (best && words.length - best >= 8){
          const rest = b.cloneNode(false); rest.classList.add("nd-cont"); rest.textContent = words.slice(best).join(" ");
          b.textContent = words.slice(0, best).join(" "); b.classList.add("nd-split"); box.append(b); newPage(); queue.unshift(rest); continue;
        }
        b.textContent = words.join(" ");
      }
      // a heading (or a block kept with what follows) never ends a page
      const carry = [];
      const keepNext = el => el.matches("h2,h3,.nd-keepnext") || (el.tagName === "P" && /[:：]\s*$/.test(el.textContent));
      while (box.children.length > 1 && keepNext(box.lastElementChild)){ carry.unshift(box.lastElementChild); box.lastElementChild.remove(); }
      newPage(); queue.unshift(...carry, b);
    }
    // no empty page at the end
    while (pages.length > 1 && !pages[pages.length - 1].querySelector(".nd-c").children.length) pages.pop().remove();
    pages.forEach((p, i) => { p.dataset.page = i + 1; p.dataset.pages = pages.length; });
    return { host, pages, vars: { ...v } };
  }
  // o = { head, L (date, ref and first line of the date frame), html, plainHead }
  // the page's own font, regular and bold, loaded before anything is measured: fonts.ready alone resolves at once when the
  // font has not started loading yet, and pages measured with the fallback font would overflow once the real one is drawn
  async function fontsFor(o, sh){
    if (!document.fonts || !document.fonts.load) return;
    const host = document.createElement("div"); host.className = "nd-host"; document.body.append(host);
    const p = pageEl(o.head, sh, BASE, true, o.cls); host.append(p);
    const c = p.querySelector(".nd-c"); c.innerHTML = '<p>محضر اجتماع 123</p><table><tr><th>م</th><td>نص</td></tr></table>';
    const fams = new Set([getComputedStyle(c).fontFamily, getComputedStyle(c.querySelector("th")).fontFamily, getComputedStyle(c.querySelector("td")).fontFamily]);
    host.remove();
    await Promise.all([...fams].flatMap(f => ["400", "700"].map(wt => document.fonts.load(`${wt} 16px ${f}`, "محضر اجتماع 123").catch(() => null))));
    await document.fonts.ready;
  }
  async function render(o){
    const sh = shellOf(o.head, o.L);
    await fontsFor(o, sh);
    let best = paginate(o, sh, { ...BASE });
    if (best.pages.length > 1){
      const w = { ...BASE };
      for (const step of STEPS){
        if (!step(w)) continue;
        const r = paginate(o, sh, { ...w });
        if (r.pages.length < best.pages.length){ best.host.remove(); best = r; if (best.pages.length === 1) break; } else r.host.remove();
      }
    }
    best.head = o.head || null; best.margins = sh.margins;
    return best;
  }
  // every picture loaded before printing or saving; a letterhead that does not load stops it with a message
  async function ready(root){
    const bad = [];
    await Promise.all([...root.querySelectorAll("img")].map(i => new Promise(res => {
      const ok = () => res(), no = () => { bad.push(i); res(); };
      if (i.complete){ i.naturalWidth ? ok() : no(); return; }
      i.addEventListener("load", ok, { once: true }); i.addEventListener("error", no, { once: true });
    })));
    if (document.fonts && document.fonts.ready) await document.fonts.ready;
    return bad;
  }
  const headFailed = bad => bad.some(i => i.classList.contains("nd-bg"));
  const HEAD_ERR = "تعذّر تحميل صورة الكليشة، فلم يُطبع المحضر حتى لا يخرج ناقصاً. تحقق من الاتصال أو من ملف الكليشة.";

  const pagesOk = async (res, d) => !(d && d.maxPages && res.pages.length > d.maxPages) || UI.confirm(`${T("يمتد المستند إلى")} ${res.pages.length} ${T("صفحات، والنموذج المعتمد")} ${d.maxPages}. ${T("هل توافق على امتداده إلى صفحة إضافية؟ لم يُحذف أو يُقص شيء.")}`, { ok: T("متابعة") });
  async function print(res, d){
    if (!(await pagesOk(res, d))) return false;
    const area = document.getElementById("hrPrintArea"); if (!area) return false;
    area.innerHTML = ""; res.pages.forEach(p => area.append(p.cloneNode(true)));
    document.body.classList.add("printing-hr", "printing-nd");
    const bad = await ready(area);
    const done = () => { document.body.classList.remove("printing-hr", "printing-nd"); area.innerHTML = ""; window.removeEventListener("afterprint", done); };
    if (headFailed(bad)){ done(); UI.alert(T(HEAD_ERR)); return false; }
    window.addEventListener("afterprint", done);
    setTimeout(() => window.print(), 60);
    return true;
  }
  async function pdf(res, name, d){
    if (!(await pagesOk(res, d))) return false;
    UI.toast(T("جارٍ تجهيز ملف PDF…"));
    try {
      if (!(window.HRLetters && HRLetters.loadPdfLibs)) throw new Error("lib_load");
      await HRLetters.loadPdfLibs();
      const bad = await ready(res.host);
      if (headFailed(bad)){ UI.alert(T(HEAD_ERR)); return false; }
      const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", orientation: "portrait", compress: true });
      for (let i = 0; i < res.pages.length; i++){
        const c = await html2canvas(res.pages[i], { scale: 2, backgroundColor: "#ffffff", useCORS: true, logging: false, width: Math.round(PW), height: Math.round(PH), windowWidth: Math.round(PW) });
        if (i) doc.addPage("a4", "portrait");
        doc.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
      }
      doc.save(String(name || "مستند").replace(/[\\/:*?"<>|]+/g, " ").trim().slice(0, 120) + ".pdf");
      UI.toast(T("حُفظ ملف PDF")); return true;
    } catch (e){ console.error(e); UI.toast(T(e && e.message === "lib_load" ? "تعذّر تحميل أداة PDF. تأكد من الإنترنت" : "تعذّر إنشاء ملف PDF"), "err"); return false; }
  }

  /* ---------- the preview window ---------- */
  const IC = {
    out: '<path d="M5 12h14"/>', in: '<path d="M12 5v14M5 12h14"/>',
    page: '<rect x="6" y="3" width="12" height="18" rx="1.5"/><path d="M9 8h6M9 12h6"/>', width: '<path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4"/>',
    full: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', prev: '<path d="m9 6 6 6-6 6"/>', next: '<path d="m15 6-6 6 6 6"/>',
    print: '<path d="M7 9V3h10v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M7 14h10v7H7z"/>', pdf: '<path d="M12 3v12m0 0-4-4m4 4 4-4"/><path d="M4 17v3h16v-3"/>',
    save: '<path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M8 3v5h7V3M7 21v-7h10v7"/>', back: '<path d="m9 18 6-6-6-6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
  };
  const ic = k => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
  let V = null;
  function close(){ if (!V) return; const v = V; V = null; if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); if (v.res) v.res.host.remove(); v.el.remove(); document.body.classList.remove("ndv-open"); if (v.back && v.back.focus) v.back.focus(); }
  // o = { title, build() → { head, L, html, plainHead, notes[] }, name, onSave() → Promise<bool>, canSave }
  async function preview(o){
    close();
    const el = document.createElement("div"); el.className = "ndv"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "ndvT");
    el.innerHTML = `<div class="ndv-bar">
        <h2 id="ndvT">${esc(o.title || T("معاينة المستند"))}</h2>
        <div class="ndv-grp" role="group" aria-label="${esc(T("التكبير"))}"><button type="button" class="ndv-ib" data-z="out" aria-label="${esc(T("تصغير"))}">${ic("out")}</button><span class="ndv-pct" aria-live="polite">100%</span><button type="button" class="ndv-ib" data-z="in" aria-label="${esc(T("تكبير"))}">${ic("in")}</button>
          <button type="button" class="ndv-ib" data-z="page" aria-label="${esc(T("احتواء الصفحة"))}" title="${esc(T("احتواء الصفحة"))}">${ic("page")}</button><button type="button" class="ndv-ib" data-z="width" aria-label="${esc(T("احتواء العرض"))}" title="${esc(T("احتواء العرض"))}">${ic("width")}</button><button type="button" class="ndv-ib" data-z="full" aria-label="${esc(T("ملء الشاشة"))}" title="${esc(T("ملء الشاشة"))}">${ic("full")}</button></div>
        <div class="ndv-grp" role="group" aria-label="${esc(T("الصفحات"))}"><button type="button" class="ndv-ib" data-pg="-1" aria-label="${esc(T("الصفحة السابقة"))}">${ic("prev")}</button><span class="ndv-pages-n">${T("صفحة")} <b class="ndv-cur">1</b> ${T("من")} <b class="ndv-tot">1</b></span><button type="button" class="ndv-ib" data-pg="1" aria-label="${esc(T("الصفحة التالية"))}">${ic("next")}</button></div>
        <div class="ndv-acts"><button type="button" class="btn small ghost" data-a="back">${ic("back")}<span>${T("العودة للتحرير")}</span></button><button type="button" class="btn small" data-a="print">${ic("print")}<span>${T("طباعة")}</span></button><button type="button" class="btn small" data-a="pdf">${ic("pdf")}<span>${T("حفظ PDF")}</span></button>${o.canSave ? `<button type="button" class="btn small primary" data-a="save">${ic("save")}<span>${T("حفظ")}</span></button>` : ""}<button type="button" class="ndv-ib" data-a="close" aria-label="${esc(T("إغلاق المعاينة"))}">${ic("x")}</button></div>
      </div><div class="ndv-notes" hidden></div><div class="ndv-stage" tabindex="0"><div class="ndv-pages"><p class="ndv-load">${T("جارٍ تجهيز الصفحات…")}</p></div></div>`;
    document.body.append(el); document.body.classList.add("ndv-open");
    V = { el, o, z: matchMedia("(max-width: 700px)").matches ? "width" : "page", res: null, back: document.activeElement };
    el.addEventListener("click", onClick);
    el.querySelector(".ndv-stage").addEventListener("scroll", curPage, { passive: true });
    await refresh();
    const c = el.querySelector('[data-a="close"]'); if (c) c.focus();
  }
  async function refresh(){
    if (!V) return; const v = V;
    const d = v.o.build(); v.doc = d;
    const res = await render(d); if (V !== v){ res.host.remove(); return; }
    if (v.res) v.res.host.remove(); v.res = res;
    const box = v.el.querySelector(".ndv-pages"); box.innerHTML = "";
    res.pages.forEach(p => { const s = document.createElement("div"); s.className = "ndv-sheet"; s.append(p.cloneNode(true)); box.append(s); });
    v.el.querySelector(".ndv-tot").textContent = res.pages.length;
    zoom(); curPage();
    const notes = [...(d.notes || [])];
    if (d.maxPages && res.pages.length > d.maxPages) notes.push(`${T("المحضر في")} ${res.pages.length} ${T("صفحات، والنموذج المعتمد")} ${d.maxPages}. ${T("راجع المحتوى قبل الطباعة أو الاعتماد؛ لم يُحذف أو يُقص شيء.")}`);
    if (headFailed(await ready(box))) notes.unshift(T("تعذّر تحميل صورة الكليشة؛ لن تُطبع الصفحات حتى تُحمَّل."));
    const n = v.el.querySelector(".ndv-notes"); n.hidden = !notes.length; n.innerHTML = notes.map(x => `<p>${esc(x)}</p>`).join("");
  }
  function zoom(){
    if (!V) return; const st = V.el.querySelector(".ndv-stage"), w = st.clientWidth - 32, h = st.clientHeight - 48;
    const k = V.z === "page" ? Math.min(w / PW, h / PH) : V.z === "width" ? w / PW : V.z;
    V.k = Math.max(0.2, Math.min(3, k));
    V.el.querySelectorAll(".ndv-sheet").forEach(s => { s.style.width = PW * V.k + "px"; s.style.height = PH * V.k + "px"; s.style.setProperty("--k", V.k); });
    V.el.querySelector(".ndv-pct").textContent = Math.round(V.k * 100) + "%";
    V.el.querySelectorAll("[data-z=page],[data-z=width]").forEach(b => b.setAttribute("aria-pressed", String(V.z === b.dataset.z)));
  }
  function curPage(){
    if (!V) return; const st = V.el.querySelector(".ndv-stage"), sheets = [...V.el.querySelectorAll(".ndv-sheet")];
    const mid = st.scrollTop + st.clientHeight / 3; let i = 0;
    sheets.forEach((s, j) => { if (s.offsetTop <= mid) i = j; });
    V.page = i; V.el.querySelector(".ndv-cur").textContent = i + 1;
    V.el.querySelector('[data-pg="-1"]').disabled = i <= 0; V.el.querySelector('[data-pg="1"]').disabled = i >= sheets.length - 1;
  }
  async function onClick(e){
    if (!V) return; const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.z){
      const z = b.dataset.z;
      if (z === "full"){ if (document.fullscreenElement) document.exitFullscreen(); else V.el.requestFullscreen && V.el.requestFullscreen().catch(() => {}); setTimeout(zoom, 200); return; }
      V.z = z === "in" ? Math.min(3, Math.round((V.k + 0.1) * 10) / 10) : z === "out" ? Math.max(0.2, Math.round((V.k - 0.1) * 10) / 10) : z; zoom(); return;
    }
    if (b.dataset.pg){ const s = V.el.querySelectorAll(".ndv-sheet")[V.page + +b.dataset.pg]; if (s) V.el.querySelector(".ndv-stage").scrollTo({ top: s.offsetTop - 16, behavior: "smooth" }); return; }
    const a = b.dataset.a;
    if (a === "close" || a === "back"){ close(); return; }
    if (a === "print" && V.res) print(V.res, V.doc);
    if (a === "pdf" && V.res) pdf(V.res, V.o.name, V.doc);
    if (a === "save" && V.o.onSave){ b.disabled = true; const ok = await V.o.onSave(); b.disabled = false; if (ok) await refresh(); }
  }
  document.addEventListener("keydown", e => { if (V && e.key === "Escape" && !document.fullscreenElement){ e.preventDefault(); e.stopPropagation(); close(); } }, true);
  window.addEventListener("resize", () => { if (V && typeof V.z === "string") zoom(); });
  document.addEventListener("fullscreenchange", () => { if (V) setTimeout(zoom, 60); });

  // print or save straight from the form: the same pages as the preview
  async function printDoc(d){ const r = await render(d); const ok = await print(r, d); setTimeout(() => r.host.remove(), 1500); return ok; }
  async function pdfDoc(d, name){ const r = await render(d); const ok = await pdf(r, name, d); r.host.remove(); return ok; }

  window.NasaqDoc = { headsFor, defaultHead, headById, noHeadReason, render, preview, refresh, close, print: printDoc, pdf: pdfDoc, isOpen: () => !!V };
})();
