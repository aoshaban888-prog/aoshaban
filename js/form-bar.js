/* FormActionBar: one sticky save bar for long forms (used by إدارة الجمعيات first; meant for other long forms later).
   FormActionBar.create({ host, isActive, onSave, onCancel, onDiscard, lastSaved }) → bar
   - A bar fixed to the bottom of the form while scrolling (it stays within the form's width): «حفظ التغييرات» (with a
     spinner and «جارٍ الحفظ…» while saving; disabled when nothing changed or while saving), «إلغاء», the save state
     (orange: unsaved · spinner: saving · green: all saved · red: failed) and the time of the last successful save.
   - The state turns «saved» only when onSave() resolves true (after the database confirmed the write).
   - Unsaved changes are guarded: closing the tab, following a link to another page, the browser's back button, or the
     page's own navigation (await bar.guard()) ask «لديك تغييرات غير محفوظة، ماذا تريد أن تفعل؟» with
     save and continue / discard and leave / stay. A failed save keeps everything typed.
   - Ctrl+S / ⌘S saves while the form is active (the browser's «save page» does not open).
   bar.dirty() · bar.saving() · bar.saved(iso) · bar.failed() · bar.clean(iso) · bar.isDirty · bar.guard() · bar.destroy() */
(() => {
  const ICON_SAVE = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v6h8V3M7 21v-7h10v7"/></svg>';
  const t = s => (window.I18n ? I18n.t(s) : s);
  // «اليوم، الساعة 10:35 صباحاً» · «أمس، …» · a date
  function when(iso){
    const d = new Date(iso); if (isNaN(d)) return "";
    const day = x => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(x), today = day(new Date()), y = new Date(); y.setDate(y.getDate() - 1);
    const hm = new Intl.DateTimeFormat("ar-SA-u-nu-latn", { timeZone: "Asia/Riyadh", hour: "numeric", minute: "2-digit" }).format(d).replace(/\s?ص$/, " صباحاً").replace(/\s?م$/, " مساءً");
    const lead = day(d) === today ? "اليوم" : day(d) === day(y) ? "أمس" : new Intl.DateTimeFormat("ar-SA-u-nu-latn", { timeZone: "Asia/Riyadh", day: "numeric", month: "long", year: "numeric" }).format(d);
    return `${lead}، الساعة ${hm}`;
  }
  // the three-way question
  function ask(){
    return new Promise(res => {
      const back = document.createElement("div"); back.className = "ui-scrim";
      const box = document.createElement("div"); box.className = "ui-dialog fab-ask"; box.setAttribute("role", "alertdialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-labelledby", "fabAskT");
      box.innerHTML = `<h2 id="fabAskT">لديك تغييرات غير محفوظة، ماذا تريد أن تفعل؟</h2>
        <div class="fab-ask-b"><button type="button" class="btn primary" data-r="save">حفظ التغييرات والمتابعة</button><button type="button" class="btn danger-text" data-r="discard">تجاهل التغييرات والمغادرة</button><button type="button" class="btn ghost" data-r="stay">البقاء في الصفحة</button></div>`;
      const done = r => { document.removeEventListener("keydown", key, true); back.remove(); box.remove(); res(r); };
      const key = e => { if (e.key === "Escape"){ e.stopPropagation(); done("stay"); } };
      document.addEventListener("keydown", key, true);
      back.addEventListener("click", () => done("stay"));
      box.addEventListener("click", e => { const b = e.target.closest("[data-r]"); if (b) done(b.dataset.r); });
      document.body.append(back, box); box.querySelector('[data-r="save"]').focus();
    });
  }
  function create(o){
    const el = document.createElement("div"); el.className = "fab"; el.setAttribute("role", "region"); el.setAttribute("aria-label", "حفظ البيانات");
    el.innerHTML = `<div class="fab-st" aria-live="polite"><i class="fab-dot"></i><span class="fab-msg"></span><small class="fab-when"></small></div>
      <div class="fab-acts"><button type="button" class="btn ghost fab-cancel">إلغاء</button><button type="button" class="btn primary fab-save" title="حفظ التغييرات (Ctrl+S)">${ICON_SAVE}<span>حفظ التغييرات</span></button></div>`;
    o.host.append(el);
    const $s = el.querySelector(".fab-save"), $m = el.querySelector(".fab-msg"), $w = el.querySelector(".fab-when"), $st = el.querySelector(".fab-st");
    let state = "clean", last = o.lastSaved || "", busy = false;
    const paint = () => {
      $st.dataset.s = state;
      $m.textContent = { clean: last ? "تم حفظ جميع التغييرات" : "لا توجد تغييرات", dirty: "لديك تغييرات غير محفوظة", saving: "جارٍ حفظ التغييرات…", saved: "تم حفظ جميع التغييرات", failed: "تعذّر حفظ التغييرات. بياناتك باقية، حاول مرة أخرى" }[state];
      $w.textContent = last ? `آخر حفظ: ${when(last)}` : "";
      $s.disabled = busy || !(state === "dirty" || state === "failed");
      $s.classList.toggle("is-busy", busy); $s.querySelector("span").textContent = busy ? "جارٍ الحفظ…" : "حفظ التغييرات";
      $s.setAttribute("aria-busy", String(busy));
    };
    async function save(){
      if (busy || !(state === "dirty" || state === "failed")) return state === "clean" || state === "saved";
      busy = true; state = "saving"; paint();
      let ok = false;
      try { ok = (await o.onSave()) === true; } catch { ok = false; }
      busy = false;
      if (ok){ state = "saved"; last = new Date().toISOString(); } else state = "failed";
      paint(); return ok;
    }
    // ask before leaving with unsaved changes; true = go on
    async function guard(){
      if (!(state === "dirty" || state === "failed")) return true;
      const r = await ask();
      if (r === "save") return save();
      if (r === "discard"){ if (o.onDiscard) o.onDiscard(); state = "clean"; paint(); return true; }
      return false;
    }
    $s.addEventListener("click", save);
    el.querySelector(".fab-cancel").addEventListener("click", () => o.onCancel && o.onCancel());
    const onKey = e => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === "s" || e.key === "S" || e.code === "KeyS") && o.isActive()){ e.preventDefault(); save(); } };
    const onUnload = e => { if (o.isActive() && (state === "dirty" || state === "failed")){ e.preventDefault(); e.returnValue = ""; } };
    // links to another page of the site
    const onClick = e => {
      if (!o.isActive() || !(state === "dirty" || state === "failed") || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey) return;
      const a = e.target.closest('a[href^="#"]'); if (!a || o.host.contains(a)) return;
      const href = a.getAttribute("href"); if (!href || href === location.hash) return;
      e.preventDefault(); e.stopPropagation();
      guard().then(go => { if (go) location.hash = href; });
    };
    // the browser's back / forward buttons
    let lastHash = location.hash, reverting = false;
    const onHash = () => {
      if (reverting){ reverting = false; lastHash = location.hash; return; }
      if (o.isActive() && (state === "dirty" || state === "failed")){
        const target = location.hash; reverting = true; location.hash = lastHash;
        guard().then(go => { if (go){ reverting = false; location.hash = target; } });
        return;
      }
      lastHash = location.hash;
    };
    document.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    window.addEventListener("hashchange", onHash);
    const bar = {
      el, guard, save,
      get isDirty(){ return state === "dirty" || state === "failed"; },
      dirty(){ if (!busy){ state = "dirty"; paint(); } },
      saving(){ state = "saving"; paint(); },
      failed(){ busy = false; state = "failed"; paint(); },
      clean(iso){ busy = false; state = "clean"; last = iso || ""; paint(); },
      setVisible(v){ el.hidden = !v; },
      destroy(){ document.removeEventListener("keydown", onKey); window.removeEventListener("beforeunload", onUnload); document.removeEventListener("click", onClick, true); window.removeEventListener("hashchange", onHash); el.remove(); },
    };
    paint();
    return bar;
  }
  window.FormActionBar = { create, when };
})();
