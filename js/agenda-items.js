/* جدول الأعمال والقرارات والتوصيات (window.AgendaItems): agenda items, each with its own decisions and recommendations.
   items = [{ id, title, decisions }] — the id is fixed for the item's life, so its decisions move with it when the items are
   reordered and never mix with another item's. Used by the board meetings in js/orgs.js; made to be reused by other forms.
   - agendaHtml(items): one numbered row per item (a title that may run over several lines), up/down, delete, «إضافة بند جديد».
   - decisionsHtml(items): one box per item: its number, its title (from the agenda, kept in step as it is typed), its decisions.
   - attach({ ctx() → { items, can } | null, mark(), redraw(), onTitles(items) }) wires the events inside #mtView.
   - fromLegacy(agendaText, decisions) turns the old one-text agenda into items: one item per line (the old field held one item
     per line), each with the decisions whose topic is that item (by text, spacing and spelling aside). */
(() => {
  const T = s => (window.I18n && I18n.t ? I18n.t(s) : s);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const nz = s => String(s ?? "").trim();
  const uid = () => "i" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const key = s => nz(s).replace(/\s+/g, " ").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي");
  const blank = () => ({ id: uid(), title: "", decisions: "" });

  function agendaHtml(items, can){
    const ro = can ? "" : " disabled";
    return `<div class="ai-list" role="list">${items.map((it, i) => `<div class="ai-row" role="listitem" data-ai="${esc(it.id)}">
        <span class="ai-n" aria-hidden="true">${i + 1}</span>
        <textarea class="input ai-title" rows="1" data-ai-title placeholder="${esc(T("عنوان البند"))}" aria-label="${esc(T("عنوان البند") + " " + (i + 1))}"${ro}>${esc(it.title)}</textarea>
        ${can ? `<span class="ai-mv"><button type="button" data-ai-mv="-1" aria-label="${esc(T("نقل البند للأعلى"))}"${i ? "" : " disabled"}>↑</button><button type="button" data-ai-mv="1" aria-label="${esc(T("نقل البند للأسفل"))}"${i < items.length - 1 ? "" : " disabled"}>↓</button><button type="button" class="danger-text" data-ai-del aria-label="${esc(T("حذف البند"))}">✕</button></span>` : ""}
      </div>`).join("")}</div>${can ? `<button type="button" class="ini-add" data-ai-add>+ ${T("إضافة بند جديد")}</button>` : ""}`;
  }
  function decisionsHtml(items, can){
    const ro = can ? "" : " disabled";
    if (!items.length) return `<p class="muted-text">${T("أضف بنود جدول الأعمال أولاً؛ تظهر هنا خانة لقرارات كل بند.")}</p>`;
    return `<div class="ai-decs">${items.map((it, i) => `<div class="ai-dec" data-ai="${esc(it.id)}">
        <div class="ai-dh"><span class="ai-n" aria-hidden="true">${i + 1}</span><b class="ai-dt" data-ai-t>${nz(it.title) ? esc(it.title) : `<i>${T("بند بلا عنوان")}</i>`}</b></div>
        <textarea class="input ai-dtext" rows="3" data-ai-dec placeholder="${esc(T("القرارات والتوصيات الخاصة بهذا البند"))}" aria-label="${esc(T("القرارات والتوصيات للبند") + " " + (i + 1))}"${ro}>${esc(it.decisions)}</textarea>
      </div>`).join("")}</div>`;
  }
  // the old agenda (one item per line) with the decisions saved for each topic
  function fromLegacy(agenda, decisions){
    const lines = String(agenda || "").split("\n").map(nz).filter(Boolean);
    const decs = (decisions || []).filter(d => nz(d.text)), used = new Set(), items = [];
    const old = decs.length === lines.length && decs.every(d => !nz(d.topic));
    lines.forEach((title, i) => {
      const mine = decs.filter((d, j) => !used.has(j) && (old ? j === i : key(d.topic) === key(title)));
      mine.forEach(d => used.add(decs.indexOf(d)));
      items.push({ id: uid(), title, decisions: mine.map(d => nz(d.text)).join("\n") });
    });
    return { items: items.length ? items : [blank()], rest: decs.filter((d, j) => !used.has(j)) };
  }
  const grow = ta => { ta.style.height = "auto"; ta.style.height = Math.max(ta.scrollHeight + 2, 38) + "px"; };

  let cfg = null;
  const C = () => (cfg && cfg.ctx ? cfg.ctx() : null);
  const byId = (c, id) => c.items.find(x => x.id === id);
  document.addEventListener("input", e => {
    const c = C(); if (!c || !c.can || !e.target.closest("#mtView")) return;
    const row = e.target.closest("[data-ai]"); if (!row) return;
    const it = byId(c, row.dataset.ai); if (!it) return;
    if (e.target.hasAttribute("data-ai-title")){
      it.title = e.target.value; grow(e.target);
      // the decisions box of this item shows the new title as it is typed
      document.querySelectorAll(`#mtView .ai-dec[data-ai="${CSS.escape(it.id)}"] [data-ai-t]`).forEach(b => { b.innerHTML = nz(it.title) ? esc(it.title) : `<i>${T("بند بلا عنوان")}</i>`; });
      if (cfg.onTitles) cfg.onTitles(c.items); cfg.mark(); return;
    }
    if (e.target.hasAttribute("data-ai-dec")){ it.decisions = e.target.value; grow(e.target); cfg.mark(); }
  });
  document.addEventListener("click", async e => {
    const c = C(); if (!c || !c.can || !e.target.closest("#mtView")) return;
    if (e.target.closest("[data-ai-add]")){ const n = blank(); c.items.push(n); cfg.mark(); cfg.redraw(); setTimeout(() => { const t = document.querySelector(`#mtView .ai-row[data-ai="${n.id}"] [data-ai-title]`); if (t) t.focus(); }, 30); return; }
    const row = e.target.closest(".ai-row"); if (!row) return;
    const i = c.items.findIndex(x => x.id === row.dataset.ai); if (i < 0) return;
    const mv = e.target.closest("[data-ai-mv]");
    if (mv){ const j = i + +mv.dataset.aiMv; if (j < 0 || j >= c.items.length) return; [c.items[i], c.items[j]] = [c.items[j], c.items[i]]; const id = c.items[j].id; cfg.mark(); cfg.redraw();
      setTimeout(() => { const b = document.querySelector(`#mtView .ai-row[data-ai="${id}"] [data-ai-mv="${mv.dataset.aiMv}"]`); if (b && !b.disabled) b.focus(); }, 30); return; }
    if (e.target.closest("[data-ai-del]")){
      const it = c.items[i];
      if (nz(it.decisions) && !(await UI.confirm(`${T("للبند")} «${nz(it.title) || T("بند بلا عنوان")}» ${T("قرارات وتوصيات مسجلة، وستُحذف معه. متابعة؟")}`, { ok: T("حذف البند"), danger: true }))) return;
      c.items.splice(i, 1); if (!c.items.length) c.items.push(blank()); cfg.mark(); cfg.redraw();
    }
  });
  // long titles and decisions open to their full height
  const growAll = () => document.querySelectorAll("#mtView .ai-title, #mtView .ai-dtext").forEach(grow);
  let growing = false;
  new MutationObserver(() => { if (growing || !document.querySelector("#mtView .ai-title")) return; growing = true; requestAnimationFrame(() => { growing = false; growAll(); }); }).observe(document.getElementById("mtView") || document.body, { childList: true, subtree: true });

  window.AgendaItems = { agendaHtml, decisionsHtml, fromLegacy, blank, attach(o){ cfg = o; } };
})();
