/* Saudi banks by IBAN bank code, and Saudi IBAN checks. Everything runs in the browser: an IBAN is never sent anywhere.
   A Saudi IBAN is 24 characters: SA + 2 check digits + a 2-digit bank code + an 18-character account number.
   The codes below are the ones two independent published tables agree on (ksaexpats.com «Saudi IBAN Lookup» and
   microtec.com.sa «Saudi IBAN Checker», the latter stating it was checked against SAMA's licensed-banks list), reviewed
   December 2026. Codes either table did not list (digital banks among them) are left out until confirmed: an unknown
   code lets the person pick the bank by hand. To update: edit this list only.
   status: active · merged (legacy code of a bank that merged; old accounts may still carry it) · central */
(() => {
  const BANKS = [
    { code: "01", ar: "البنك المركزي السعودي (ساما)", en: "Saudi Central Bank (SAMA)", status: "central" },
    { code: "05", ar: "مصرف الإنماء", en: "Alinma Bank", status: "active" },
    { code: "10", ar: "البنك الأهلي السعودي", en: "Saudi National Bank (SNB)", status: "active" },
    { code: "15", ar: "بنك البلاد", en: "Bank AlBilad", status: "active" },
    { code: "20", ar: "بنك الرياض", en: "Riyad Bank", status: "active" },
    { code: "30", ar: "البنك العربي الوطني", en: "Arab National Bank (ANB)", status: "active" },
    { code: "40", ar: "مجموعة سامبا المالية (اندمجت في البنك الأهلي السعودي)", en: "Samba Financial Group (merged into SNB)", status: "merged" },
    { code: "45", ar: "البنك السعودي الأول (ساب)", en: "Saudi Awwal Bank (SAB)", status: "active" },
    { code: "50", ar: "البنك الأول (اندمج في البنك السعودي الأول)", en: "Alawwal Bank (merged into SAB)", status: "merged" },
    { code: "55", ar: "البنك السعودي الفرنسي", en: "Banque Saudi Fransi", status: "active" },
    { code: "60", ar: "بنك الجزيرة", en: "Bank AlJazira", status: "active" },
    { code: "65", ar: "البنك السعودي للاستثمار", en: "Saudi Investment Bank (SAIB)", status: "active" },
    { code: "71", ar: "بنك البحرين الوطني", en: "National Bank of Bahrain", status: "active" },
    { code: "75", ar: "بنك الكويت الوطني", en: "National Bank of Kuwait", status: "active" },
    { code: "76", ar: "بنك مسقط", en: "Bank Muscat", status: "active" },
    { code: "80", ar: "مصرف الراجحي", en: "Al Rajhi Bank", status: "active" },
    { code: "81", ar: "دويتشه بنك", en: "Deutsche Bank", status: "active" },
    { code: "82", ar: "بنك باكستان الوطني", en: "National Bank of Pakistan", status: "active" },
    { code: "83", ar: "بنك الدولة الهندي", en: "State Bank of India", status: "active" },
    { code: "84", ar: "بنك زراعات التركي", en: "T.C. Ziraat Bankasi", status: "active" },
    { code: "86", ar: "جي بي مورغان تشيس", en: "J.P. Morgan Chase", status: "active" },
    { code: "87", ar: "البنك الصناعي والتجاري الصيني", en: "Industrial and Commercial Bank of China (ICBC)", status: "active" },
    { code: "90", ar: "بنك الخليج الدولي", en: "Gulf International Bank (GIB)", status: "active" },
    { code: "95", ar: "بنك الإمارات دبي الوطني", en: "Emirates NBD", status: "active" },
    { code: "98", ar: "بي إن بي باريبا", en: "BNP Paribas", status: "active" },
  ];
  const BY = new Map(BANKS.map(b => [b.code, b]));
  // Arabic-Indic and Persian digits → 0-9; spaces and separators out; upper case
  const DIG = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9", "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };
  const normalize = raw => String(raw ?? "").replace(/[٠-٩۰-۹]/g, d => DIG[d]).replace(/[\s‎‏ \-_.]/g, "").toUpperCase();
  const group = iban => normalize(iban).replace(/(.{4})(?=.)/g, "$1 ");
  // ISO 13616 MOD-97: move the first four characters to the end, letters → 10..35, the number mod 97 must be 1
  function mod97(iban){
    const s = iban.slice(4) + iban.slice(0, 4);
    let r = 0;
    for (const ch of s){ const v = /[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch; for (const d of v) r = (r * 10 + (+d)) % 97; }
    return r === 1;
  }
  /* state: empty · bad-prefix · bad-chars · partial (still typing) · too-long · bad-checksum · ok
     The bank is known as soon as the 6th character is typed, before the IBAN is complete. */
  function check(raw){
    const iban = normalize(raw);
    if (!iban) return { iban, state: "empty", code: "", bank: null };
    if (iban.length < 2) return { iban, state: "SA".startsWith(iban) ? "partial" : "bad-prefix", code: "", bank: null };
    if (iban.slice(0, 2) !== "SA") return { iban, state: "bad-prefix", code: "", bank: null };
    // SA, 2 check digits and the 2-digit bank code are digits; the account part may hold letters
    if (!/^SA(\d{0,4}|\d{4}[0-9A-Z]*)$/.test(iban)) return { iban, state: "bad-chars", code: "", bank: null };
    const code = iban.length >= 6 ? iban.slice(4, 6) : "", bank = code ? BY.get(code) || null : null;
    if (iban.length < 24) return { iban, state: "partial", code, bank };
    if (iban.length > 24) return { iban, state: "too-long", code, bank };
    return { iban, state: mod97(iban) ? "ok" : "bad-checksum", code, bank };
  }
  window.SaBanks = { list: () => BANKS.slice(), byCode: c => BY.get(String(c)) || null, normalize, group, check, mod97 };
})();
