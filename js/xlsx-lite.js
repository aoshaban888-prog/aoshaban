/* Excel files without a library: window.XLSX.read(file) and window.XLSX.write(sheets, fileName).
   read(file)  → Promise<[{ name, rows: [[cell, …], …], merges: [{ r0, c0, r1, c1 }], hidden }]>  (.xlsx and .csv; dates come back as "YYYY-MM-DD", numbers as numbers)
   write([{ name, rows, rtl, widths }], fileName) downloads a real .xlsx (bold first row, right-to-left sheets for Arabic).
   The zip is read with the browser's own DecompressionStream and written uncompressed ("stored"), which Excel opens as usual. */
(() => {
  const enc = new TextEncoder(), dec = new TextDecoder();

  /* ---------- zip ---------- */
  const u16 = (b, o) => b[o] | (b[o + 1] << 8), u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  async function inflate(data){
    const s = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return new Uint8Array(await new Response(s).arrayBuffer());
  }
  async function unzip(buf){
    const b = new Uint8Array(buf); let e = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) if (u32(b, i) === 0x06054b50){ e = i; break; }
    if (e < 0) throw new Error("not_zip");
    const n = u16(b, e + 10); let p = u32(b, e + 16); const out = {};
    for (let i = 0; i < n; i++){
      if (u32(b, p) !== 0x02014b50) break;
      const method = u16(b, p + 10), csize = u32(b, p + 20), nl = u16(b, p + 28), xl = u16(b, p + 30), cl = u16(b, p + 32), lo = u32(b, p + 42);
      const name = dec.decode(b.subarray(p + 46, p + 46 + nl));
      const start = lo + 30 + u16(b, lo + 26) + u16(b, lo + 28), raw = b.subarray(start, start + csize);
      out[name] = { method, raw };
      p += 46 + nl + xl + cl;
    }
    return {
      has: k => !!out[k],
      text: async k => { const f = out[k]; if (!f) return null; return dec.decode(f.method === 8 ? await inflate(f.raw) : f.raw); },
    };
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = d => { let c = 0xffffffff; for (let i = 0; i < d.length; i++) c = CRC[(c ^ d[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  function zip(files){ // [{ name, data: Uint8Array }] stored, no compression
    const parts = [], central = []; let off = 0;
    const w16 = (a, v) => a.push(v & 255, (v >>> 8) & 255), w32 = (a, v) => a.push(v & 255, (v >>> 8) & 255, (v >>> 16) & 255, (v >>> 24) & 255);
    files.forEach(f => {
      const nm = enc.encode(f.name), c = crc32(f.data), h = [];
      w32(h, 0x04034b50); w16(h, 20); w16(h, 0x0800); w16(h, 0); w16(h, 0); w16(h, 0x21); w32(h, c); w32(h, f.data.length); w32(h, f.data.length); w16(h, nm.length); w16(h, 0);
      parts.push(new Uint8Array(h), nm, f.data);
      const ch = []; w32(ch, 0x02014b50); w16(ch, 20); w16(ch, 20); w16(ch, 0x0800); w16(ch, 0); w16(ch, 0); w16(ch, 0x21); w32(ch, c); w32(ch, f.data.length); w32(ch, f.data.length);
      w16(ch, nm.length); w16(ch, 0); w16(ch, 0); w16(ch, 0); w16(ch, 0); w32(ch, 0); w32(ch, off);
      central.push(new Uint8Array(ch), nm); off += h.length + nm.length + f.data.length;
    });
    const csize = central.reduce((s, x) => s + x.length, 0), e = [];
    w32(e, 0x06054b50); w16(e, 0); w16(e, 0); w16(e, files.length); w16(e, files.length); w32(e, csize); w32(e, off); w16(e, 0);
    return new Blob([...parts, ...central, new Uint8Array(e)], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  }

  /* ---------- read ---------- */
  const unx = s => String(s).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, "&");
  const tOf = x => [...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => unx(m[1])).join("");
  const colN = s => { let n = 0; for (const ch of s) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
  const serialDay = v => { const d = new Date(Math.round((v - 25569) * 864e5)); return isNaN(d) ? "" : d.toISOString().slice(0, 10); };
  async function readXlsx(buf){
    const z = await unzip(buf);
    const wb = await z.text("xl/workbook.xml"); if (!wb) throw new Error("not_xlsx");
    const rels = (await z.text("xl/_rels/workbook.xml.rels")) || "";
    const relMap = Object.fromEntries([...rels.matchAll(/<Relationship\b[^>]*>/g)].map(m => [(/Id="([^"]+)"/.exec(m[0]) || [])[1], (/Target="([^"]+)"/.exec(m[0]) || [])[1]]));
    const ss = [...(((await z.text("xl/sharedStrings.xml")) || "").matchAll(/<si>([\s\S]*?)<\/si>/g))].map(m => tOf(m[1]));
    const st = (await z.text("xl/styles.xml")) || "";
    const custom = Object.fromEntries([...st.matchAll(/<numFmt\b[^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)].map(m => [m[1], unx(m[2])]));
    const xfs = ((/<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(st) || [])[1] || "").match(/<xf\b[^>]*\/?>/g) || [];
    const isDateFmt = id => (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || (custom[id] && /[dmy]/i.test(custom[id].replace(/"[^"]*"|\[[^\]]*\]/g, "")) && !/0\.0|#/.test(custom[id]));
    const dateStyle = xfs.map(x => isDateFmt(+((/numFmtId="(\d+)"/.exec(x) || [])[1] || 0)));
    const out = [];
    for (const m of wb.matchAll(/<sheet\b[^>]*>/g)){
      const name = unx((/name="([^"]*)"/.exec(m[0]) || [])[1] || ""), rid = (/r:id="([^"]+)"/.exec(m[0]) || /\bid="([^"]+)"/.exec(m[0]) || [])[1];
      let target = relMap[rid] || ""; target = target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, "");
      const x = await z.text(target); if (!x) continue;
      const rows = [];
      for (const r of x.matchAll(/<row\b([^>]*)>([\s\S]*?)<\/row>|<row\b([^>]*)\/>/g)){
        const ri = +((/\br="(\d+)"/.exec(r[1] || r[3] || "") || [])[1] || rows.length + 1) - 1, row = [];
        for (const c of (r[2] || "").matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)){
          const a = c[1], body = c[2] || "", ref = (/\br="([A-Z]+)\d+"/.exec(a) || [])[1], t = (/\bt="(\w+)"/.exec(a) || [])[1], s = +((/\bs="(\d+)"/.exec(a) || [])[1] || 0);
          const v = (/<v>([\s\S]*?)<\/v>/.exec(body) || [])[1];
          let val = "";
          if (t === "s") val = ss[+v] ?? ""; else if (t === "inlineStr") val = tOf(body); else if (t === "str") val = v != null ? unx(v) : ""; else if (t === "b") val = v === "1";
          else if (v != null){ const n = +v; val = dateStyle[s] && n > 0 && n < 2958466 ? serialDay(n) : n; }
          row[ref ? colN(ref) : row.length] = val;
        }
        rows[ri] = Array.from(row, v => v ?? "");
      }
      const merges = [...x.matchAll(/<mergeCell\b[^>]*ref="([A-Z]+)(\d+):([A-Z]+)(\d+)"/g)].map(g => ({ c0: colN(g[1]), r0: +g[2] - 1, c1: colN(g[3]), r1: +g[4] - 1 }));
      out.push({ name, rows: Array.from(rows, r => r || []), merges, hidden: /\bstate="(hidden|veryHidden)"/.test(m[0]) });
    }
    return out;
  }
  function readCsv(text){
    text = text.replace(/^﻿/, ""); const sep = (text.split("\n")[0].match(/;/g) || []).length > (text.split("\n")[0].match(/,/g) || []).length ? ";" : text.includes("\t") && !text.includes(",") ? "\t" : ",";
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++){
      const ch = text[i];
      if (q){ if (ch === '"'){ if (text[i + 1] === '"'){ cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"') q = true; else if (ch === sep){ row.push(cur); cur = ""; } else if (ch === "\n"){ row.push(cur.replace(/\r$/, "")); rows.push(row); row = []; cur = ""; } else cur += ch;
    }
    if (cur || row.length){ row.push(cur); rows.push(row); }
    return [{ name: "CSV", rows }];
  }
  async function read(file){
    const n = (file.name || "").toLowerCase();
    if (n.endsWith(".csv") || n.endsWith(".txt")) return readCsv(await file.text());
    if (n.endsWith(".xls") && !n.endsWith(".xlsx")) throw new Error("old_xls");
    return readXlsx(await file.arrayBuffer());
  }

  /* ---------- write ---------- */
  const xe = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  const colL = i => { let s = ""; i++; while (i){ const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
  function sheetXml(sh){
    const rows = sh.rows || [], w = sh.widths || (rows[0] || []).map((_, i) => Math.min(48, Math.max(10, ...rows.slice(0, 200).map(r => String(r[i] ?? "").length + 2))));
    const body = rows.map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => {
      const ref = colL(ci) + (ri + 1), st = ri === 0 ? ' s="1"' : "";
      if (typeof v === "number" && Number.isFinite(v)) return `<c r="${ref}"${ri === 0 ? st : ' s="2"'}><v>${v}</v></c>`;
      if (v === "" || v == null) return ri === 0 ? `<c r="${ref}"${st}/>` : "";
      return `<c r="${ref}" t="inlineStr"${st}><is><t xml:space="preserve">${xe(v)}</t></is></c>`;
    }).join("")}</row>`).join("");
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"${sh.rtl !== false ? ' rightToLeft="1"' : ""}><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${w.map((x, i) => `<col min="${i + 1}" max="${i + 1}" width="${x}" customWidth="1"/>`).join("")}</cols><sheetData>${body}</sheetData>${rows.length > 1 && rows[0].length ? `<autoFilter ref="A1:${colL(rows[0].length - 1)}${rows.length}"/>` : ""}</worksheet>`;
  }
  function write(sheets, fileName){
    const names = sheets.map((s, i) => (String(s.name || "Sheet" + (i + 1)).replace(/[\\/?*[\]:]/g, " ").slice(0, 31).trim() || "Sheet" + (i + 1)));
    const f = (name, s) => ({ name, data: enc.encode(s) });
    const files = [
      f("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`),
      f("_rels/.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
      f("xl/workbook.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${names.map((n, i) => `<sheet name="${xe(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join("")}</sheets></workbook>`),
      f("xl/_rels/workbook.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join("")}<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
      f("xl/styles.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF542580"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"><color rgb="FFD0D0D0"/></left><right style="thin"><color rgb="FFD0D0D0"/></right><top style="thin"><color rgb="FFD0D0D0"/></top><bottom style="thin"><color rgb="FFD0D0D0"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="3" borderId="1" applyNumberFormat="1" applyBorder="1"/></cellXfs></styleSheet>`),
      ...sheets.map((s, i) => f(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(s))),
    ];
    const a = document.createElement("a"); a.href = URL.createObjectURL(zip(files)); a.download = /\.xlsx$/i.test(fileName) ? fileName : fileName + ".xlsx";
    document.body.append(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }

  window.XLSX = { read, write, _zip: zip, _readXlsx: readXlsx };
})();
