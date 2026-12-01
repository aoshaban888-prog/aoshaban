/* Site settings (التمكين التقني): defaults, the font list, and applying a settings object to the page.
   Loaded in <head> so the saved look is in place before the page paints. The saved copy lives in Firestore
   (settings/site); the last one seen is cached in localStorage so it also applies before sign-in. */
(() => {
  const DEFAULTS = {
    // الهوية: نَسَق | NASAQ — the one source for the system's name, logo, description and colors
    brand: "nasaq", siteName: "نَسَق", siteNameEn: "NASAQ", tagline: "منصة التنظيم والإدارة المتكاملة", slogan: "خطّط بوضوح، أدر بذكاء، أنجز بثقة.", credit: "أحمد شعبان",
    showName: true, logo: "", logoDark: "", logoSize: 56,
    a1: "#9333EA", a2: "#542580", a3: "#7C3AED",
    cLight: "#F3E8FF", cBgDark: "#191919", cBgLight: "#F8F9FC", cSurface: "#FFFFFF", cInk: "#1E293B", cMuted: "#64748B", cLine: "#E2E8F0",
    font: "IBM Plex Sans Arabic", fontSize: 15, radius: "medium",
    theme: "system", startPage: "home", sliderSeconds: 6, gcalClientId: "", presenceIdleMin: 5,
    // date and time fields (js/nasaq-dt.js): 12/24-hour clock, digits, the calendar shown first, and the times offered as shortcuts
    timeFormat: "12", digits: "latn", calendar: "gregory", favTimes: "08:00,09:00,10:00,12:00,16:00",
    home: { prayer: true, tasks: true, slider: true },
  };
  // Google Fonts families drawn for Arabic, with the weights each one has
  const FONTS = {
    "IBM Plex Sans Arabic": "400;500;600",
    "Noto Sans Arabic": "400;500;600",
    "Noto Kufi Arabic": "400;500;600",
    "Readex Pro": "400;500;600",
    "Alexandria": "400;500;600",
    "Tajawal": "400;500;700",
    "Cairo": "400;500;600",
    "Almarai": "400;700",
    "Rubik": "400;500;600",
    "Noto Naskh Arabic": "400;500;600",
  };
  const RADIUS = { small: [6, 4, 8], medium: [8, 6, 12], large: [12, 8, 18] };
  const KEY = "app-settings";

  // settings saved before the NASAQ identity: the old name, colors and logo give way to the new brand (once, then saved by an admin)
  const OLD_NAMES = ["نظام أحمد التفاعلي", "نظام أحمد", ""];
  function upgrade(s){
    if (!s || s.brand === "nasaq") return s;
    const o = { ...s, brand: "nasaq", a1: DEFAULTS.a1, a2: DEFAULTS.a2, logo: "", logoDark: "", showName: true };
    if (OLD_NAMES.includes(String(s.siteName || "").trim())) o.siteName = DEFAULTS.siteName;
    return o;
  }
  function merge(s){
    s = upgrade(s);
    const o = { ...DEFAULTS, ...(s || {}) };
    ["a1", "a2", "a3", "cLight", "cBgDark", "cBgLight", "cSurface", "cInk", "cMuted", "cLine"].forEach(k => { if (!/^#[0-9a-f]{6}$/i.test(String(o[k] || ""))) o[k] = DEFAULTS[k]; });
    ["siteName", "siteNameEn", "tagline", "slogan", "credit", "gcalClientId"].forEach(k => { if (typeof o[k] !== "string") o[k] = DEFAULTS[k]; });
    if (!String(o.siteName).trim()) o.siteName = DEFAULTS.siteName;
    o.presenceIdleMin = Math.min(120, Math.max(1, Math.round(+o.presenceIdleMin) || 5));
    // the earlier default slogan gives way to the official one (an edited slogan is kept)
    if (o.slogan === "تنظيم أفضل، إنجاز أكبر") o.slogan = DEFAULTS.slogan;
    o.home = { ...DEFAULTS.home, ...((s && s.home) || {}) };
    if (!o.font) o.font = DEFAULTS.font;
    if (!["12", "24"].includes(String(o.timeFormat))) o.timeFormat = DEFAULTS.timeFormat; else o.timeFormat = String(o.timeFormat);
    if (!["latn", "arab"].includes(o.digits)) o.digits = DEFAULTS.digits;
    if (!["gregory", "islamic"].includes(o.calendar)) o.calendar = DEFAULTS.calendar;
    if (typeof o.favTimes !== "string") o.favTimes = DEFAULTS.favTimes;
    if (!RADIUS[o.radius]) o.radius = DEFAULTS.radius;
    if (o.startPage === "governance/hr") o.startPage = "hr/letters";
    return o;
  }
  function loadFont(name){
    const id = "font-" + name.replace(/\W+/g, "-");
    if (document.getElementById(id)) return;
    const l = document.createElement("link"); l.rel = "stylesheet"; l.id = id;
    l.href = `https://fonts.googleapis.com/css2?family=${name.replace(/ /g, "+")}:wght@${FONTS[name]}&display=swap`;
    document.head.append(l);
  }
  function apply(raw){
    const s = merge(raw);
    const st = document.documentElement.style;
    st.setProperty("--a1", s.a1); st.setProperty("--a2", s.a2); st.setProperty("--a3", s.a3 || s.a1);
    [["cLight", "--c-light"], ["cBgDark", "--c-bg-dark"], ["cBgLight", "--c-bg-light"], ["cSurface", "--c-surface"], ["cInk", "--c-ink"], ["cMuted", "--c-muted"], ["cLine", "--c-line"]].forEach(([k, v]) => st.setProperty(v, s[k]));
    const tc = document.querySelector('meta[name="theme-color"]'); if (tc) tc.content = s.a1;
    if (FONTS[s.font]) loadFont(s.font);
    st.setProperty("--font-ui", `"${s.font}",system-ui,-apple-system,"Segoe UI",Tahoma,sans-serif`);
    st.setProperty("--fs", s.fontSize + "px");
    const [r, rs, rc] = RADIUS[s.radius];
    st.setProperty("--r", r + "px"); st.setProperty("--r-sm", rs + "px"); st.setProperty("--r-card", rc + "px");
    let chosen = null; try { chosen = localStorage.getItem("app-theme") || localStorage.getItem("assoc-policies-theme"); } catch {}
    const theme = chosen || (s.theme !== "system" ? s.theme : null);
    if (theme) document.documentElement.setAttribute("data-theme", theme); else document.documentElement.removeAttribute("data-theme");
    window.siteSettings = s;
    if (document.readyState !== "loading") Brand.render();
    window.dispatchEvent(new CustomEvent("app:settings", { detail: s }));
    return s;
  }
  function cache(s){ try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }
  let cached = null; try { cached = JSON.parse(localStorage.getItem(KEY) || "null"); } catch {}
  if (/^https?:/.test(location.protocol)) document.documentElement.classList.add("gate-wait");
  /* ---------- BrandLogo: the one logo component. Any element with data-brand="icon|compact|horizontal|vertical|loader|footer|name" ----------
     The official logo files are used exactly as supplied (img/brand/nasaq-logo-light.svg / -dark.svg); CSS only frames them
     (the files carry wide empty margins) and sizes them, keeping their proportions. The light file shows in light themes,
     the dark one in dark themes (chosen by CSS, so it follows the system theme too). The square icon is taken from the logo
     for the folded sidebar and small places. An admin's uploaded logo (settings › الهوية) takes the logo's place. */
  const esc = t => String(t ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LOGO_V = "n2"; // bump when the logo files change, so no old copy is served from a cache
  const LOGO = { light: `/img/brand/nasaq-logo-light.svg?v=${LOGO_V}`, dark: `/img/brand/nasaq-logo-dark.svg?v=${LOGO_V}`, mark: `/img/brand/nasaq-mark.svg?v=${LOGO_V}` };
  // the square icon, drawn from the logo's own shapes and colors
  const MARK = `<rect class="m1" fill="#7b53a2" x="1770" y="470.531" width="489.928" height="489.928" rx="66.065"/><rect class="m2" fill="#542c80" x="2364.913" y="470.531" width="489.928" height="489.928" rx="66.065"/><rect class="m3" fill="#542c80" x="1770" y="1065.443" width="489.928" height="489.928" rx="66.065"/><rect class="m4" fill="#7b54a2" x="2364.913" y="1065.443" width="489.928" height="489.928" rx="66.065"/><path fill="#fff" d="M2680.171,1420.1c17.617.002,31.366-13.912,31.389-31.088l.099-76.307c.012-8.949,7.358-15.563,15.531-15.561,9.017.002,15.82,7.036,15.822,16.251l.013,74.9c.007,34.241-27.197,63.086-61.863,63.086h-158.466c-33.704.002-61.673-27.973-61.673-61.659v-158.534c0-33.437,27.509-61.551,60.875-61.611l80.061-.144c8.976-.016,15.682,7.324,15.647,15.755-.035,8.39-6.696,15.556-15.709,15.565l-78.474.08c-17.725.019-31.155,14.353-31.155,31.832v155.58c0,17.446,13.423,31.829,31.2,31.832L2680.171,1420.1Z"/><path fill="#fff" d="M2528.728,1290.89c-6.714-6.706-6.866-16.285-.826-22.639,6.031-6.345,16.088-6.624,22.502-.205l51.569,51.613,130.864-130.865c6.211-6.211,16.685-4.366,21.819,1.447,5.546,6.278,5.554,15.62-.722,21.896l-140.859,140.843c-6.199,6.198-16.06,6.118-22.168.017L2528.728,1290.89Z"/>`;
  const Brand = {
    s: () => window.siteSettings || merge(null),
    LOGO,
    // the Arabic name with its kashida (نَــسَــق); stored plainly (نَسَق)
    display(n){ n = String(n ?? Brand.s().siteName).trim(); return /^نَ?سَ?ق$/.test(n) ? "نَــسَــق" : n; },
    plain(n){ return String(n ?? Brand.s().siteName).replace(/ـ/g, "").trim(); },
    full(){ const s = Brand.s(); return s.siteNameEn ? `${Brand.plain()} | ${s.siteNameEn}` : Brand.plain(); },
    title(page){ return page ? `${page} · ${Brand.plain()}` : `${Brand.full()} — ${Brand.s().tagline}`; },
    // the square icon (folded sidebar, section loader, settings preview)
    icon(extra = ""){
      return `<svg class="bm ${extra}" viewBox="1770 470.531 1084.841 1084.84" aria-hidden="true" focusable="false">${MARK}</svg>`;
    },
    // the full logo (it already holds نَــسَــق and NASAQ, so no name is written beside it)
    logo(extra = ""){
      const s = Brand.s(), alt = esc(Brand.full());
      if (s.logo) return `<span class="bl bl-up ${extra}" role="img" aria-label="${alt}"><img class="bl-l" src="${esc(s.logo)}" alt=""><img class="bl-d" src="${esc(s.logoDark || s.logo)}" alt=""></span>`;
      return `<span class="bl ${extra}" role="img" aria-label="${alt}"><img class="bl-l" src="${LOGO.light}" alt="" decoding="async"><img class="bl-d" src="${LOGO.dark}" alt="" decoding="async"></span>`;
    },
    html(kind){
      const s = Brand.s();
      if (kind === "icon") return Brand.icon();
      if (kind === "name") return esc(Brand.display());
      // the official slogan, as text from the identity settings (never part of the logo file)
      if (kind === "slogan") return esc(s.slogan);
      if (kind === "compact") return `<span class="bx bx-c">${Brand.logo()}</span>`;
      if (kind === "horizontal") return `<span class="bx bx-h">${Brand.logo()}${Brand.icon()}</span>`;
      if (kind === "vertical") return `<span class="bx bx-v">${Brand.logo()}${s.tagline ? `<span class="bx-tag">${esc(s.tagline)}</span>` : ""}${s.slogan ? `<span class="bx-slo">${esc(s.slogan)}</span>` : ""}</span>`;
      if (kind === "loader") return `<span class="bx bx-load">${Brand.logo("bl-anim")}</span>`;
      if (kind === "footer") return `<div class="sf-b">${Brand.logo()}</div>${s.tagline ? `<p class="sf-t">${esc(s.tagline)}</p>` : ""}<p class="sf-c">${s.credit ? `تطوير وإدارة ${esc(s.credit)} · ` : ""}جميع الحقوق محفوظة © ${new Date().getFullYear()}</p>`;
      return "";
    },
    render(root = document){
      root.querySelectorAll("[data-brand]").forEach(el => { const h = Brand.html(el.dataset.brand); if (el._bx !== h){ el.innerHTML = h; el._bx = h; } });
      const s = Brand.s();
      document.querySelectorAll("[data-brand-label]").forEach(el => el.setAttribute("aria-label", Brand.plain()));
      const an = document.querySelector('meta[name="application-name"]'); if (an) an.content = Brand.full();
      const at = document.querySelector('meta[name="apple-mobile-web-app-title"]'); if (at) at.content = Brand.plain();
      // the tab icon: the admin's logo, otherwise the square icon taken from the logo
      const ic = document.querySelector('link[rel="icon"][type="image/svg+xml"]'); if (ic) ic.href = s.logo || LOGO.mark;
    },
  };
  window.Brand = Brand; window.BrandLogo = Brand;
  document.addEventListener("DOMContentLoaded", () => Brand.render());
  new MutationObserver(() => { if (document.readyState !== "loading") Brand.render(); }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  window.SiteSettings = { DEFAULTS, FONTS, RADIUS, merge, apply, cache, loadFont: n => { if (FONTS[n]) loadFont(n); } };
  apply(cached);
})();
