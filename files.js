/* Two small file makers with no dependencies:
   Code128.svg(text)          a scannable barcode picture
   Xlsx.make(sheetName, rows) an Excel workbook as bytes */
(function () {
  // ---------- Code 128 (set B, with set C for long runs of digits)
  const W = '212222222122222221121223121322131222122213122312132212221213221312231212112232122132122231113222123122123221223211221132221231213212223112312131311222321122321221312212322112322211212123212321232121111323131123131321112313132113132311211313231113231311112133112331132131113123113321133121313121211331231131213113213311213131311123311321331121312113312311332111314111221411431111111224111422121124121421141122141221112214112412122114122411142112142211241211221114413111241112134111111242121142121241114212124112124211411212421112421211212141214121412121111143111341131141114113114311411113411311113141114131311141411131211412211214211232'.match(/.{6}/g);
  function svg(text) {
    const c = []; let i = 0, set = '';
    while (i < text.length) {
      const run = (text.slice(i).match(/^\d+/) || [''])[0].length;
      if (set !== 'C' && run >= 4 && run % 2 === 0 || set === 'C' && run >= 2) {
        if (set !== 'C') { c.push(set ? 99 : 105); set = 'C'; }
        c.push(+text.substr(i, 2)); i += 2;
      } else { if (set !== 'B') { c.push(set ? 100 : 104); set = 'B'; } c.push(text.charCodeAt(i) - 32); i++; }
    }
    c.push(c.reduce((a, v, k) => a + v * Math.max(1, k), 0) % 103);
    let x = 10, d = '';
    for (const p of [...c.map(v => W[v]), '2331112']) [...p].forEach((w, k) => { if (k % 2 === 0) d += `M${x} 0h${w}v40h-${w}z`; x += +w; });
    return `<svg class="bc" viewBox="0 0 ${x + 10} 40" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="Barcode ${text.replace(/[<>&"]/g, '')}"><path fill="#fff" d="M0 0h${x + 10}v40H0z"/><path d="${d}"/></svg>`;
  }
  window.Code128 = { svg };

  // ---------- Excel
  const enc = new TextEncoder(), T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; });
  const crc = b => { let c = -1; for (const v of b) c = T[(c ^ v) & 255] ^ c >>> 8; return ~c >>> 0; };
  function zip(files) {
    const out = [], dir = []; let at = 0;
    const put = (a, b) => { a.push(b); return b.length; };
    const num = (...v) => { const b = []; for (const [n, size] of v) for (let i = 0; i < size; i++) b.push(Math.floor(n / 256 ** i) & 255); return new Uint8Array(b); };
    for (const [name, text] of files) {
      const n = enc.encode(name), d = enc.encode(text), head = [[20, 2], [0x800, 2], [0, 2], [0, 2], [0x21, 2], [crc(d), 4], [d.length, 4], [d.length, 4], [n.length, 2], [0, 2]], start = at;
      at += put(out, num([0x04034b50, 4], ...head)) + put(out, n) + put(out, d);
      put(dir, num([0x02014b50, 4], [20, 2], ...head, [0, 2], [0, 2], [0, 2], [0, 4], [start, 4])); put(dir, n);
    }
    const size = dir.reduce((a, b) => a + b.length, 0);
    const all = [...out, ...dir, num([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [at, 4], [0, 2])];
    const buf = new Uint8Array(all.reduce((a, b) => a + b.length, 0)); let p = 0; for (const b of all) { buf.set(b, p); p += b.length; } return buf;
  }
  const x = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const col = i => i < 26 ? String.fromCharCode(65 + i) : 'A' + String.fromCharCode(39 + i);
  // Styles: 0 plain, 1 title, 2 heading, 3 text, 4 whole number, 5 one decimal, 6 date, 7 red, 8 green, 9 orange, 10 grey, 11 bold number
  const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="d\\ mmm\\ yyyy"/></numFmts><fonts count="5"><font><sz val="11"/><name val="Arial"/></font><font><b/><sz val="16"/><color rgb="FF333333"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Arial"/></font><font><b/><sz val="11"/><color rgb="FF333333"/><name val="Arial"/></font><font><sz val="11"/><color rgb="FF333333"/><name val="Arial"/></font></fonts><fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${['333333', 'C62828', '0B7A3B', 'F57C00', 'E0DEDE'].map(c => `<fill><patternFill patternType="solid"><fgColor rgb="FF${c}"/></patternFill></fill>`).join('')}</fills><borders count="2"><border/><border><left/><right/><top/><bottom style="thin"><color rgb="FFDDDDDD"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="12">${[[0, 0, 0, 0], [0, 1, 0, 0], [0, 2, 2, 0, 'center'], [0, 4, 0, 1, 'left'], [3, 4, 0, 1], [165, 4, 0, 1], [164, 4, 0, 1, 'left'], [0, 2, 3, 1, 'center'], [0, 2, 4, 1, 'center'], [0, 3, 5, 1, 'center'], [0, 3, 6, 1, 'center'], [3, 3, 0, 1]].map(([n, f, fi, b, h]) => `<xf numFmtId="${n}" fontId="${f}" fillId="${fi}" borderId="${b}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center"${h ? ` horizontal="${h}"` : ''}${f === 2 && fi === 2 ? ' wrapText="1"' : ''}/></xf>`).join('')}</cellXfs></styleSheet>`.replace('<numFmts count="1">', '<numFmts count="2"><numFmt numFmtId="165" formatCode="#,##0.0"/>');
  // rows: arrays of [value, style]; headRow: index of the heading row; widths: column widths
  function make(name, rows, widths, headRow) {
    const body = rows.map((r, i) => `<row r="${i + 1}"${i === headRow ? ' ht="50" customHeight="1"' : i === 0 ? ' ht="26" customHeight="1"' : ''}>${r.map((c, j) => { if (!c) return ''; const [v, s] = c, ref = `r="${col(j)}${i + 1}" s="${s || 0}"`; return v === '' || v == null ? `<c ${ref}/>` : typeof v === 'number' ? `<c ${ref}><v>${v}</v></c>` : `<c ${ref} t="inlineStr"><is><t xml:space="preserve">${x(v)}</t></is></c>`; }).join('')}</row>`).join('');
    const h = headRow + 1, H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', NS = 'http://schemas.openxmlformats.org/', R = NS + 'officeDocument/2006/relationships', last = col(widths.length - 1), ref = `$A$${h}:$${last}$${rows.length}`;
    return zip([
      ['[Content_Types].xml', `${H}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`],
      ['_rels/.rels', `${H}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
      ['xl/workbook.xml', `${H}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${R}"><sheets><sheet name="${x(name)}" sheetId="1" r:id="rId1"/></sheets><definedNames><definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">'${x(name)}'!${ref}</definedName><definedName name="_xlnm.Print_Titles" localSheetId="0">'${x(name)}'!$${h}:$${h}</definedName></definedNames></workbook>`],
      ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${R}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
      ['xl/styles.xml', STYLES],
      ['xl/worksheets/sheet1.xml', `${H}<worksheet xmlns="${NS}spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane xSplit="1" ySplit="${h}" topLeftCell="B${h + 1}" activePane="bottomRight" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${body}</sheetData><autoFilter ref="${ref.replace(/\$/g, '')}"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`]
    ]);
  }
  window.Xlsx = { make, TYPE: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
})();
