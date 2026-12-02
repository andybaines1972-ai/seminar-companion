/* Seminar Companion: session notes as a Word file (.docx).
   Builds the Word XML and a plain (uncompressed) zip in the browser, so no extra library is needed.
   Use: NotesDocx.build(data) -> Blob, where data = { title, code, when, summary[], terms{}, groups[], checks[], lines[], offset } */
(function (root) {
"use strict";

const STATUS_WORD = { waiting: "Not yet answered", room: "Put to the room", answered: "Answered" };
const x = s => String(s ?? "")
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, "")
  .replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

/* ---------- Word XML pieces ---------- */
const run = (t, o = {}) => `<w:r>${(o.b || o.i || o.c) ? `<w:rPr>${o.b ? "<w:b/>" : ""}${o.i ? "<w:i/>" : ""}${o.c ? `<w:color w:val="${o.c}"/>` : ""}</w:rPr>` : ""}<w:t xml:space="preserve">${x(t)}</w:t></w:r>`;
const tab = `<w:r><w:tab/></w:r>`;
const brk = `<w:r><w:br/></w:r>`;
const para = (runs, style) => `<w:p>${style ? `<w:pPr><w:pStyle w:val="${style}"/></w:pPr>` : ""}${runs}</w:p>`;
const heading = t => para(run(t), "Heading1");
const cell = (runs, w, head) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${head ? `<w:shd w:val="clear" w:color="auto" w:fill="E9EEF5"/>` : ""}</w:tcPr><w:p><w:pPr><w:spacing w:after="0"/></w:pPr>${runs}</w:p></w:tc>`;
function table(widths, head, rows){
  const total = widths.reduce((a, b) => a + b, 0);
  return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${total}" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr>`
    + `<w:tblGrid>${widths.map(w => `<w:gridCol w:w="${w}"/>`).join("")}</w:tblGrid>`
    + `<w:tr><w:trPr><w:tblHeader/></w:trPr>${head.map((t, k) => cell(run(t, { b: true }), widths[k], true)).join("")}</w:tr>`
    + rows.map(r => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((runs, k) => cell(runs, widths[k])).join("")}</w:tr>`).join("")
    + `</w:tbl>` + para("", "Gap");
}

function documentXml(d){
  let b = para(run(d.title), "Title")
        + para(run(`Session notes from Seminar Companion · ${d.when} · code ${d.code}`), "Meta");

  if (d.stats && d.stats.length){
    b += heading("At a glance");
    b += table([6638, 3000], ["Measure", "Figure"], d.stats.map(([k, v]) => [run(k), run(v)]));
  }
  if (d.feedback){
    b += heading("Learner feedback");
    if (!d.feedback.n) b += para(run("Feedback was requested but no one responded."));
    else {
      b += para(run(`${d.feedback.n} ${d.feedback.n === 1 ? "response" : "responses"}.`));
      b += d.feedback.questions.map(([q, opts], qi) => para(run(q, { b: true }), "KeepNext")
        + table([7638, 2000], ["Answer", "Learners"], opts.map((o, oi) => [run(o), run(String(d.feedback.counts[qi][oi]))]))).join("");
      if (d.feedback.comments.length){
        b += para(run("Comments", { b: true }), "KeepNext");
        b += d.feedback.comments.map(c => para(run("•") + tab + run(c), "ListItem")).join("");
      }
    }
  }

  b += heading("What we covered");
  b += d.summary.length
    ? d.summary.map((s, k) => para(run(`${k + 1}.`, { b: true }) + tab + run(s), "ListItem")).join("")
    : para(run("No points were pinned."));

  const termKeys = Object.keys(d.terms || {});
  if (termKeys.length){
    b += heading("Key terms");
    b += termKeys.map(t => para(run("•") + tab + run(t, { b: true }) + (d.terms[t] ? run(": " + d.terms[t]) : ""), "ListItem")).join("");
  }

  b += heading("Learners' questions");
  b += d.groups.length
    ? table([6238, 1100, 2300], ["Question", "Asked", "Outcome"], d.groups.map(g => [
        run(g.items[0].text) + (g.items.length > 1 ? brk + run("Also: " + g.items.slice(1).map(q => "“" + q.text + "”").join("; "), { i: true, c: "4A5873" }) : ""),
        run(g.items.length + "×"),
        run(STATUS_WORD[g.status] || "")
      ]))
    : para(run("No questions were asked."));

  b += heading("Quick checks");
  b += d.checks.length
    ? d.checks.map(c => c.items.map((it, qi) => {
        const n = c.tally[qi].reduce((a, v) => a + v, 0);
        const pc = n ? Math.round(100 * c.tally[qi][it.a] / n) : 0;
        return para(run(it.q, { b: true }) + run(` (${n} ${n === 1 ? "answer" : "answers"}${n ? ", " + pc + "% correct" : ""})`), "KeepNext")
          + table([7638, 2000], ["Option", "Answers"], it.o.map((o, oi) => [
              oi === it.a ? run(o + "  ✓ correct", { b: true, c: "2F7D3B" }) : run(o),
              run(String(c.tally[qi][oi]))
            ]));
      }).join("")).join("")
    : para(run("No quick checks were released."));

  if (d.withTranscript){                       // optional: off by default, ticked under Session notes
    b += heading("Transcript");
    if (d.lines.length){
      if (d.offset) b += para(run(`The first ${d.offset} lines were before the tutor page was last refreshed and aren't included.`), "Meta");
      b += table([1300, 8338], ["Time", "What was said"], d.lines.map(l => [run(l[0] || "", { c: "4A5873" }), run(l[2])]));
    } else b += para(run("Nothing was captured."));
  }

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>`
    + `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${b}`
    + `<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>`
    + `</w:body></w:document>`;
}

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-GB"/></w:rPr></w:rPrDefault>
<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="60"/></w:pPr><w:rPr><w:b/><w:color w:val="182341"/><w:sz w:val="40"/><w:szCs w:val="40"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="12" w:space="2" w:color="FECE35"/></w:pBdr><w:spacing w:before="320" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:color w:val="182341"/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Meta"><w:name w:val="Meta"/><w:basedOn w:val="Normal"/><w:rPr><w:color w:val="4A5873"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListItem"><w:name w:val="List Item"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="60"/><w:ind w:left="360" w:hanging="360"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="KeepNext"><w:name w:val="Keep With Next"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="120" w:after="60"/></w:pPr></w:style>
<w:style w:type="paragraph" w:styleId="Gap"><w:name w:val="Gap"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:rPr><w:sz w:val="12"/><w:szCs w:val="12"/></w:rPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="C9D0DE"/><w:left w:val="single" w:sz="4" w:space="0" w:color="C9D0DE"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="C9D0DE"/><w:right w:val="single" w:sz="4" w:space="0" w:color="C9D0DE"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="C9D0DE"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="C9D0DE"/></w:tblBorders><w:tblCellMar><w:top w:w="57" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="57" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
</w:styles>`;

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`;
const DOC_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
const coreXml = d => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${x(d.title)}: session notes</dc:title><dc:creator>Seminar Companion</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</dcterms:created></cp:coreProperties>`;

/* ---------- plain zip (stored, no compression) ---------- */
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8){ let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zip(files){
  const enc = new TextEncoder(), parts = [], central = [];
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0;
  for (const f of files){
    const name = enc.encode(f.name), data = enc.encode(f.text), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
    h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true); h.setUint32(14, crc, true);
    h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
    c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true); c.setUint32(16, crc, true);
    c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true);
    c.setUint16(30, 0, true); c.setUint16(32, 0, true); c.setUint16(34, 0, true); c.setUint16(36, 0, true); c.setUint32(38, 0, true); c.setUint32(42, offset, true);
    central.push(new Uint8Array(c.buffer), name);
    offset += 30 + name.length + data.length;
  }
  const cdSize = central.reduce((n, p) => n + p.length, 0);
  const e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(4, 0, true); e.setUint16(6, 0, true);
  e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
  e.setUint32(12, cdSize, true); e.setUint32(16, offset, true); e.setUint16(20, 0, true);
  return [...parts, ...central, new Uint8Array(e.buffer)];
}

root.NotesDocx = {
  files(d){
    return [
      { name: "[Content_Types].xml", text: CONTENT_TYPES },
      { name: "_rels/.rels", text: ROOT_RELS },
      { name: "docProps/core.xml", text: coreXml(d) },
      { name: "word/_rels/document.xml.rels", text: DOC_RELS },
      { name: "word/styles.xml", text: STYLES },
      { name: "word/document.xml", text: documentXml(d) }
    ];
  },
  zip,
  build(d){
    return new Blob(zip(this.files(d)), { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
  }
};
})(typeof window !== "undefined" ? window : globalThis);
