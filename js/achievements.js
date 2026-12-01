/* The official wording of an association's achievements in letters (one place for every template and preview):
     • <b>المركز الأول:</b> في جائزة التنمية الشبابية على مستوى المملكة.
   - The rank and its colon are always bold (700), written as real bold markup; the rest is regular (400).
   - Nothing is invented: an empty rank, award or scope is skipped; the year shows only when asked for, before the dot.
   - Tidying for the output only (the saved data never changes): extra spaces and stray punctuation, a scope given as
     a bare place («المملكة») reads «على مستوى المملكة», and a scope already starting with «على» / «في» / «ضمن» is kept.
   - Kashida (ـ) for the letter output only: one stretch per word at its last joining point (جائـــزة، التنميـــة،
     مستـــوى), the same base amount everywhere, and a little more on shorter lines so the lines look balanced.
     The rank is not stretched, and letters that do not join are never stretched.
   Achievements.lines(rows, opts) → [{ rank, rest }] · Achievements.html(rows, opts) → the list as HTML
   opts: { year: false, kashida: true, degree: 2 (1 light · 2 balanced · 3 wide), balance: true } */
(() => {
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const tidy = s => String(s ?? "").replace(/[ـ]/g, "").replace(/\s+/g, " ").replace(/^[\s.,،؛;:\-–—•*]+|[\s.,،؛;:\-–—•*]+$/g, "").trim();
  const DEFAULTS = { year: false, kashida: true, degree: 2, balance: true };
  // a bare place becomes «على مستوى …»; a scope that already says how is kept as written
  function scopeText(s){
    s = tidy(s); if (!s) return "";
    if (/^(على|في|ضمن|بين|داخل|خارج|عبر|لدى|من)\s/.test(s) || /^(محلي|محلية|إقليمي|إقليمية|دولي|دولية|عالمي|عالمية|وطني|وطنية)$/.test(s)) return s;
    if (/^مستوى\s/.test(s)) return "على " + s;
    return "على مستوى " + s;
  }
  const yearText = y => tidy(y).replace(/[٠-٩]/g, x => "٠١٢٣٤٥٦٧٨٩".indexOf(x));
  // the same achievement twice (same rank, award and scope) is listed once
  const keyOf = r => [tidy(r.rank), tidy(r.name), tidy(r.scope)].join("|");
  function lines(rows, o = {}){
    o = { ...DEFAULTS, ...o };
    const seen = new Set(), out = [];
    (rows || []).forEach(r => {
      if (!r || r.on === false) return;
      const rank = tidy(r.rank).replace(/:+$/, ""), name = tidy(r.name), scope = scopeText(r.scope), year = o.year ? yearText(r.year) : "";
      if (!rank && !name) return;
      const k = keyOf(r); if (seen.has(k)) return; seen.add(k);
      const words = [];
      if (name) words.push(rank ? "في" : "", name); if (scope) words.push(scope);
      out.push({ rank, rest: words.filter(Boolean).join(" ") + (year ? ` (${year})` : ""), plainLen: (rank ? rank.length + 2 : 0) + words.join(" ").length });
    });
    if (o.kashida) stretch(out, o);
    return out;
  }
  /* kashida: letters that never join the next letter can't be stretched after them */
  const NOJOIN = new Set("اأإآٱدذرزوؤةىءـ".split(""));
  const AR = /[ء-ي]/;
  function point(word){
    // the last place inside the word where a joining letter is followed by a letter (not the last letter's end)
    const ch = [...word]; let at = -1;
    for (let i = 0; i < ch.length - 1; i++){
      const a = ch[i], b = ch[i + 1];
      // lam before alef keeps its ligature (لا), so it is never stretched
      if (AR.test(a) && AR.test(b) && !NOJOIN.has(a) && b !== "ء" && !/[ً-ْ]/.test(b) && !(a === "ل" && "اأإآ".includes(b))) at = i;
    }
    return at;
  }
  const stretchWord = (w, n) => { if (n <= 0) return w; const ch = [...w], i = point(w); if (i < 0) return w; ch.splice(i + 1, 0, "ـ".repeat(n)); return ch.join(""); };
  function stretch(items, o){
    const d = [1, 2, 3].includes(+o.degree) ? +o.degree : 2, base = { 1: 1, 2: 3, 3: 5 }[d], cap = base + { 1: 2, 2: 4, 3: 6 }[d];
    const longest = Math.max(0, ...items.map(x => x.plainLen));
    items.forEach(x => {
      const parts = x.rest.split(/(\s+|\(.*?\))/).filter(s => s !== "");
      const idx = parts.map((p, i) => (AR.test(p) && !/\s/.test(p) && !p.startsWith("(") && point(p) >= 0 ? i : -1)).filter(i => i >= 0);
      if (!idx.length) return;
      const add = parts.map(() => 0); idx.forEach(i => { add[i] = parts[i].length <= 2 ? Math.max(1, base - 1) : base; });
      // shorter lines take a little more, spread over their words, so the list looks even
      if (o.balance){ let extra = Math.max(0, Math.round((longest - x.plainLen) * 0.6)), k = 0, guard = 0;
        while (extra > 0 && guard++ < 400){ const i = idx[k % idx.length]; if (add[i] < cap){ add[i]++; extra--; } k++; if (idx.every(j => add[j] >= cap)) break; } }
      x.rest = parts.map((p, i) => add[i] ? stretchWord(p, add[i]) : p).join("");
    });
  }
  function html(rows, o = {}){
    const ls = lines(rows, o);
    return ls.map(x => `<span class="lt-ach-i">• ${x.rank ? `<b class="lt-ach-r" style="font-weight:700">${esc(x.rank)}:</b> ` : ""}${esc(x.rest)}.</span>`).join("");
  }
  window.Achievements = { lines, html, tidy, scopeText, DEFAULTS, COLS: [{ k: "rank", label: "المركز المحقق", bold: true }, { k: "name", label: "اسم الجائزة" }, { k: "scope", label: "نطاق الجائزة" }, { k: "year", label: "السنة", opt: true }] };
})();
