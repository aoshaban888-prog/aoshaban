/* مساعد الصياغة: a small ✦ button on every writing field of the site (minutes, decisions, letters, documents, tasks,
   projects, forms…). It rewrites the text (or the selected part of it) through /api/initiative (mode "assist", Claude on
   the server: the key never reaches the browser), shows the result as it is written, and puts it in the field only when
   the person chooses «استبدال» or «إضافة بعده». The personal life pages are left out: nothing there is sent anywhere.
   Other pages: window.AIAssist.stream(mode, prompt, onText, signal) → { text, err } — the shared streaming call. */
(() => {
  const $ = s => document.querySelector(s);
  const ERR = {
    not_configured: "أداة الذكاء الاصطناعي لم تُفعَّل بعد: أضف مفتاح Claude (ANTHROPIC_API_KEY) في إعدادات مشروع Vercel.",
    unauthorized: "انتهت جلسة الدخول. سجّل الدخول من جديد ثم أعد المحاولة.",
    rate_limited: "الخدمة مشغولة الآن. انتظر قليلاً ثم أعد المحاولة.",
    refused: "تعذّرت صياغة هذا النص.", too_long: "النص أطول من الحد المسموح.", network: "تعذّر الاتصال. تأكد من الإنترنت ثم أعد المحاولة.",
  };

  /* ---------- the streaming call, shared ---------- */
  async function stream(mode, prompt, onText, signal){
    let text = "", err = "";
    try {
      const token = window.appUser && window.appUser.getIdToken ? await window.appUser.getIdToken() : "";
      const r = await fetch("/api/initiative", { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + token }, body: JSON.stringify({ mode, prompt }), signal });
      if (!r.ok){ let j = {}; try { j = await r.json(); } catch {} err = j.error || (r.status === 404 ? "not_configured" : "server"); }
      else {
        const rd = r.body.getReader(), dec = new TextDecoder();
        for (;;){ const { done, value } = await rd.read(); if (done) break; text += dec.decode(value, { stream: true }); onText && onText(text.replace(/\n?\[\[ERROR:\w+\]\]\s*$/, "")); }
        const m = /\[\[ERROR:(\w+)\]\]\s*$/.exec(text); if (m){ err = m[1]; text = text.replace(/\n?\[\[ERROR:\w+\]\]\s*$/, ""); }
      }
    } catch { err = signal && signal.aborted ? "stopped" : "network"; }
    return { text: text.trim(), err };
  }

  /* ---------- which fields get the button ---------- */
  const OFF = '[data-view="life"], #igSet, #login, .no-ai, [data-no-ai]';
  const PAPER = "#hrPaper .lt-body, #hrPaper .lt-title, #hrPaper .lt-sign";
  function target(el){
    if (!el || !window.appUser || el.closest(OFF)) return null;
    if (el.tagName === "TEXTAREA") return !el.readOnly && !el.disabled && (el.rows >= 2 || el.classList.contains("hr-grow")) ? el : null;
    const ce = el.closest && el.closest(PAPER);
    return ce && ce.isContentEditable ? ce : null;
  }
  const labelOf = el => {
    const l = el.closest("label"), s = l && l.querySelector("span");
    const t = (s && s.textContent) || el.getAttribute("aria-label") || (el.closest("[data-sec]") && el.closest("[data-sec]").querySelector("summary span") || {}).textContent || el.getAttribute("placeholder") || "";
    return t.replace(/\s+/g, " ").trim().slice(0, 80);
  };
  const pageOf = () => (document.title || "").split("·")[0].trim();

  /* ---------- the floating button ---------- */
  const fab = document.createElement("button");
  fab.type = "button"; fab.className = "ai-fab"; fab.hidden = true; fab.title = "مساعد الصياغة بالذكاء الاصطناعي"; fab.setAttribute("aria-label", "مساعد الصياغة");
  fab.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/></svg><span>صياغة</span>';
  document.body.append(fab);
  let cur = null, hideT = 0;
  function place(){
    if (!cur || !cur.isConnected){ fab.hidden = true; return; }
    const r = cur.getBoundingClientRect();
    if (r.width < 120 || r.bottom < 0 || r.top > innerHeight){ fab.hidden = true; return; }
    fab.hidden = false;
    const rtl = getComputedStyle(cur).direction !== "ltr", w = fab.offsetWidth || 70;
    fab.style.top = Math.max(4, r.top + 4) + "px";
    fab.style.left = (rtl ? r.left + 4 : r.right - w - 4) + "px";
  }
  document.addEventListener("focusin", e => {
    if (e.target === fab || e.target.closest(".ai-menu, .ai-dlg")) return;
    const t = target(e.target); clearTimeout(hideT);
    if (t){ cur = t; place(); } else if (!e.target.closest(".ai-fab")) { cur = null; fab.hidden = true; }
  });
  document.addEventListener("focusout", () => { clearTimeout(hideT); hideT = setTimeout(() => { if (!document.activeElement || !target(document.activeElement)) { if (!menu.isConnected && !dlg) { fab.hidden = true; } } }, 180); });
  addEventListener("scroll", place, { passive: true, capture: true }); addEventListener("resize", place);
  fab.addEventListener("mousedown", e => e.preventDefault()); // keeps the field's focus and selection
  fab.addEventListener("click", () => { if (cur) openMenu(); });

  /* ---------- what to do ---------- */
  const ACTS = [
    ["improve", "تحسين الصياغة", "أعد صياغة النص بعربية فصحى سليمة وواضحة وسلسة، مع الحفاظ على المعنى."],
    ["formal", "صياغة رسمية", "أعد صياغة النص بأسلوب رسمي إداري يناسب المراسلات والمحاضر في الجمعيات الأهلية السعودية."],
    ["fix", "تدقيق لغوي فقط", "صحّح الأخطاء الإملائية والنحوية وعلامات الترقيم والهمزات فقط، ولا تغيّر الصياغة ولا الترتيب."],
    ["short", "اختصار", "اختصر النص إلى نحو نصف طوله مع الإبقاء على كل معلومة مهمة."],
    ["long", "توسيع وإيضاح", "وسّع النص وأوضحه بصياغة أكمل، دون أن تختلق وقائع أو أسماء أو أرقاماً؛ وإن احتجت معلومة غير موجودة فضع مكانها [...]."],
    ["points", "تحويل إلى نقاط", "حوّل النص إلى نقاط مرتبة، كل نقطة في سطر يبدأ بـ «- »."],
    ["custom", "تعليمات خاصة…", ""],
  ];
  const menu = document.createElement("div"); menu.className = "ai-menu"; menu.setAttribute("role", "menu");
  let snap = null; // the field and its text (or selection) when the menu opened
  function grab(el){
    if (el.tagName === "TEXTAREA"){ const a = el.selectionStart, b = el.selectionEnd, sel = b > a ? el.value.slice(a, b) : ""; return { el, kind: "ta", text: sel || el.value, sel: b > a ? [a, b] : null }; }
    const s = getSelection(), r = s.rangeCount ? s.getRangeAt(0) : null;
    if (r && !r.collapsed && el.contains(r.commonAncestorContainer)) return { el, kind: "ce", text: r.toString(), range: r.cloneRange() };
    return { el, kind: "ce", text: ceText(el), range: null };
  }
  function openMenu(){
    snap = grab(cur);
    const empty = !snap.text.trim();
    menu.innerHTML = `<p class="ai-mh">${snap.sel || snap.range ? "على النص المحدد" : empty ? "الخانة فارغة" : "على نص الخانة"}</p>` +
      (empty ? `<button type="button" role="menuitem" data-a="draft">كتابة مسودة من وصفك…</button>`
        : ACTS.map(([k, l]) => `<button type="button" role="menuitem" data-a="${k}">${l}</button>`).join(""));
    document.body.append(menu);
    const r = fab.getBoundingClientRect(), mw = menu.offsetWidth, mh = menu.offsetHeight;
    menu.style.top = Math.min(innerHeight - mh - 8, r.bottom + 4) + "px";
    menu.style.left = Math.max(8, Math.min(innerWidth - mw - 8, r.left)) + "px";
    menu.querySelector("button").focus();
  }
  const closeMenu = () => menu.remove();
  menu.addEventListener("click", async e => {
    const b = e.target.closest("[data-a]"); if (!b) return; const k = b.dataset.a; closeMenu();
    if (k === "custom" || k === "draft"){
      const v = await ask(k === "draft" ? "ماذا تريد أن يُكتب في هذه الخانة؟" : "ماذا تريد أن يُغيَّر في النص؟", k === "draft" ? "مثال: اعتذار عن حضور اجتماع الجمعية العمومية بسبب السفر" : "مثال: اجعله أكثر لطفاً وأضف شكراً في آخره");
      if (v) run(k, v);
    } else run(k);
  });
  document.addEventListener("mousedown", e => { if (menu.isConnected && !e.target.closest(".ai-menu, .ai-fab")) closeMenu(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && menu.isConnected){ closeMenu(); snap && snap.el.focus(); } });

  // a short instruction typed by the person
  function ask(title, ph){
    return new Promise(res => {
      const back = document.createElement("div"); back.className = "ui-scrim";
      const box = document.createElement("div"); box.className = "ui-dialog ai-ask"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
      box.innerHTML = `<h2></h2><textarea class="input no-ai" rows="3"></textarea><div class="ui-actions"><button type="button" class="btn primary" data-r="ok">متابعة</button><button type="button" class="btn ghost" data-r="no">إلغاء</button></div>`;
      box.querySelector("h2").textContent = title; const t = box.querySelector("textarea"); t.placeholder = ph;
      const done = v => { back.remove(); box.remove(); res(v); };
      box.addEventListener("click", e => { const b = e.target.closest("[data-r]"); if (b) done(b.dataset.r === "ok" ? t.value.trim() : ""); });
      t.addEventListener("keydown", e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) done(t.value.trim()); if (e.key === "Escape") done(""); });
      back.addEventListener("click", () => done(""));
      document.body.append(back, box); t.focus();
    });
  }

  /* ---------- the letter page (contenteditable): text in and out, tables kept in place ---------- */
  const TBL = "[جدول]";
  function ceText(el){
    const out = [];
    [...el.childNodes].forEach(n => {
      if (n.nodeType === 1 && n.matches(".lt-tbl, table")) out.push(TBL);
      else { const t = (n.innerText ?? n.textContent ?? "").replace(/ /g, " ").trim(); if (t) out.push(t); }
    });
    return out.join("\n");
  }
  const escH = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  function putCe(s, text){
    const el = s.el;
    if (s.range){ s.range.deleteContents(); s.range.insertNode(document.createTextNode(text.replace(/\n+/g, " "))); }
    else {
      const tables = [...el.querySelectorAll(":scope > .lt-tbl, :scope > table")];
      const para = el.matches(".lt-body");
      const html = text.split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => l === TBL ? (tables.length ? "\u0000" : "") : para ? `<p>${escH(l)}</p>` : escH(l)).join(para ? "" : "<br>");
      el.innerHTML = html.replace(/\u0000/g, () => "<!--tbl-->");
      // put the original tables back where the marker was (or at the end)
      const marks = []; const w = document.createTreeWalker(el, NodeFilter.SHOW_COMMENT); while (w.nextNode()) marks.push(w.currentNode);
      tables.forEach((t, i) => { if (marks[i]) marks[i].replaceWith(t); else el.append(t); });
      marks.slice(tables.length).forEach(m => m.remove());
    }
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  function putTa(s, text, append){
    const el = s.el; el.focus();
    if (append){ el.value = el.value.replace(/\s*$/, "") + (el.value.trim() ? "\n" : "") + text; }
    else if (s.sel){ el.setRangeText(text, s.sel[0], s.sel[1], "select"); }
    else el.value = text;
    el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  /* ---------- the result window ---------- */
  let dlg = null;
  async function run(kind, extra){
    const s = snap; if (!s) return;
    const act = ACTS.find(a => a[0] === kind), field = labelOf(s.el), page = pageOf(), table = s.kind === "ce" && s.text.includes(TBL);
    const rules = `القواعد: اكتب بالعربية الفصحى. انقل الأسماء والأرقام والتواريخ والمبالغ كما هي دون تغيير، ولا تضف معلومات غير موجودة. أعد النص الناتج فقط، بلا مقدمة ولا شرح ولا علامات Markdown ولا علامات تنصيص، وحافظ على تقسيم الأسطر.${table ? ` السطر «${TBL}» مكان جدول: أبقه في سطره كما هو.` : ""}`;
    const prompt = kind === "draft"
      ? `أنت مساعد كتابة في منصة لإدارة الجمعيات الأهلية السعودية (الصفحة: ${page}${field ? "، الخانة: " + field : ""}). اكتب نصاً لهذه الخانة حسب الطلب التالي:\n${extra}\n\n${rules.replace("ولا تضف معلومات غير موجودة", "ولا تختلق أسماء أو أرقاماً؛ ضع [...] مكان أي معلومة لا تعرفها")}`
      : `أنت مساعد صياغة في منصة لإدارة الجمعيات الأهلية السعودية (الصفحة: ${page}${field ? "، الخانة: " + field : ""}).\nالمطلوب: ${kind === "custom" ? extra : act[2]}\n${rules}\n\nالنص:\n${s.text}`;
    const back = document.createElement("div"); back.className = "ui-scrim";
    const box = document.createElement("div"); box.className = "ui-dialog ai-dlg"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "aiDlgT");
    box.innerHTML = `<h2 id="aiDlgT">مساعد الصياغة <small></small></h2>
      <div class="ai-out" aria-live="polite"><span class="ai-wait">جارٍ التحضير…</span></div>
      <p class="muted-text ai-note">راجع النص قبل اعتماده. ${s.kind === "ce" && !s.range ? "سيحلّ محل نص هذا الجزء من الخطاب، وتصبح خاناته نصاً ثابتاً." : ""}</p>
      <div class="ui-actions"><button type="button" class="btn primary" data-r="put" disabled>${s.sel || s.range ? "استبدال المحدد" : kind === "draft" ? "إدراج في الخانة" : "استبدال النص"}</button>
        ${s.kind === "ta" && !s.sel && kind !== "draft" ? '<button type="button" class="btn" data-r="add" disabled>إضافة بعد النص</button>' : ""}
        <button type="button" class="btn" data-r="copy" disabled>نسخ</button><button type="button" class="btn" data-r="again" disabled>إعادة</button>
        <button type="button" class="btn danger" data-r="stop">إيقاف</button><button type="button" class="btn ghost" data-r="no">إغلاق</button></div>`;
    box.querySelector("h2 small").textContent = kind === "draft" ? "· مسودة" : kind === "custom" ? "· تعليمات خاصة" : "· " + act[1];
    document.body.append(back, box); dlg = box;
    const out = box.querySelector(".ai-out"), btn = r => box.querySelector(`[data-r="${r}"]`);
    let ctl = new AbortController(), result = "";
    const close = () => { ctl.abort(); back.remove(); box.remove(); dlg = null; s.el.isConnected && s.el.focus && s.el.focus(); };
    async function go(){
      ctl = new AbortController(); result = ""; out.innerHTML = '<span class="ai-wait">جارٍ التحضير…</span>';
      ["put", "add", "copy", "again"].forEach(r => btn(r) && (btn(r).disabled = true)); btn("stop").hidden = false;
      const t0 = Date.now(), tick = setInterval(() => { const w = out.querySelector(".ai-wait"); if (w) w.textContent = `جارٍ التحضير… ${Math.round((Date.now() - t0) / 1000)} ث`; }, 1000);
      const r = await stream("assist", prompt, t => { out.textContent = t; }, ctl.signal);
      clearInterval(tick); btn("stop").hidden = true; if (!box.isConnected) return;
      result = r.text; out.textContent = result || "";
      if (r.err === "stopped"){ if (!result) out.innerHTML = '<span class="muted-text">أُوقف.</span>'; }
      else if (r.err){ out.innerHTML = ""; const p = document.createElement("p"); p.className = "ai-err"; p.textContent = ERR[r.err] || "تعذّرت الصياغة الآن. أعد المحاولة بعد قليل."; out.append(p); }
      ["put", "add", "copy"].forEach(k => btn(k) && (btn(k).disabled = !result)); btn("again").disabled = false;
    }
    box.addEventListener("click", e => {
      const b = e.target.closest("[data-r]"); if (!b || b.disabled) return; const k = b.dataset.r;
      if (k === "no") close();
      if (k === "stop") ctl.abort();
      if (k === "again") go();
      if (k === "copy") navigator.clipboard && navigator.clipboard.writeText(result).then(() => UI.toast("نُسخ النص")).catch(() => {});
      if (k === "put" || k === "add"){
        if (!s.el.isConnected){ UI.toast("أُغلقت الخانة. افتحها وأعد المحاولة", "err"); return; }
        if (s.kind === "ta") putTa(s, result, k === "add"); else putCe(s, result);
        back.remove(); box.remove(); dlg = null; UI.toast("أُدرج النص. راجعه ثم احفظ");
      }
    });
    back.addEventListener("click", () => { if (!btn("stop").hidden) return; close(); });
    box.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
    go();
  }

  window.AIAssist = { stream };
})();
