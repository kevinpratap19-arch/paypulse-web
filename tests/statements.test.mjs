// Bank statements in the layouts Indian banks use. Run: node tests/statements.test.mjs
import { deflateRawSync } from 'zlib';
import { phone, test, eq, ok, done, settle } from './harness.mjs';
const { page: p } = await phone({ today: '2026-12-24' });
const E = [['2026-12-01', 'SPENT', 250], ['2026-12-01', 'RECEIVED', 52000], ['2026-12-05', 'SPENT', 20], ['2026-12-05', 'SPENT', 20], ['2026-12-12', 'SPENT', 2000], ['2026-12-13', 'SPENT', 1499.5], ['2026-12-23', 'RECEIVED', 499]];
// All sample statements are made here by code from invented entries, so there are no sample files to store
const N = ['UPI-SWIGGY-LUNCH', 'NEFT CR-ACME SOFTWARE-SALARY NOV', 'UPI-RAMESH TEA STALL', 'UPI-RAMESH TEA STALL', 'ATM WDL-COIMBATORE', 'POS AMAZON PAY INDIA', 'UPI-AMAZON-REFUND'];
const pdf = (() => {
  const at = (x, y, s) => `BT 1 0 0 1 ${x} ${y} Tm (${s}) Tj ET\n`; let y = 780, bal = 10000;
  let s = 'BT /F1 8 Tf ET\n' + ['Date', 'Narration', 'Withdrawal', 'Deposit', 'Balance'].map((h, i) => at([40, 100, 380, 450, 520][i], y, h)).join('') + at(100, y -= 14, 'Opening Balance') + at(520, y, '10,000.00');
  E.forEach(([d, k, a], i) => { y -= 30; bal += k === 'SPENT' ? -a : a; s += at(40, y, `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(2, 4)}`) + at(100, y, N[i]) + at(k === 'SPENT' ? 380 : 450, y, a.toLocaleString('en-IN', { minimumFractionDigits: 2 })) + at(520, y, bal.toLocaleString('en-IN', { minimumFractionDigits: 2 })); });
  return `%PDF-1.4\n1 0 obj\n<</Type/Catalog/Pages 2 0 R>>\nendobj\n2 0 obj\n<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n3 0 obj\n<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R>>\nendobj\n4 0 obj\n<</Length ${s.length}>>\nstream\n${s}\nendstream\nendobj\ntrailer\n<</Root 1 0 R>>\n%%EOF`;
})();
const LONG = ['UPI-SWIGGY-swiggy@axisbank-UTIB0000100-633512345678-LUNCH', 'NEFT CR-CITI0000001-ACME SOFTWARE PVT LTD-SALARY NOV', 'UPI-RAMESH TEA STALL-q123@ybl-YESB0YBLUPI-633900000001-UPI', 'UPI-RAMESH TEA STALL-q123@ybl-YESB0YBLUPI-633900000002-UPI', 'ATM WDL-S1ANCH12-COIMBATORE', 'POS 4567XXXX1234 AMAZON PAY INDIA', 'UPI-AMAZON-REFUND-amazon@apl-UTIB0000100-6340'];
let run = 10000; const ROWS = E.map(([d, k, a], i) => ({ iso: d, dmy: `${d.slice(8)}/${d.slice(5, 7)}/${d.slice(2, 4)}`, text: LONG[i], out: k === 'SPENT' ? a : null, in: k === 'SPENT' ? null : a, bal: run = Math.round((run + (k === 'SPENT' ? -a : a)) * 100) / 100 }));
const day = iso => ({ date: Date.parse(iso) / 864e5 + 25569 }), inr = n => n === null ? '' : n.toLocaleString('en-IN', { minimumFractionDigits: 2 });
const HDFC = [['HDFC BANK Ltd.'], ['Account No : 50100XXXX'], [], ['Date', 'Narration', 'Chq./Ref.No.', 'Value Dt', 'Withdrawal Amt.', 'Deposit Amt.', 'Closing Balance'], Array(7).fill('********'), ...ROWS.map((r, i) => [r.dmy, r.text, '0000' + i, r.dmy, r.out, r.in, r.bal]), Array(7).fill('********'), ['STATEMENT SUMMARY :-']];
const ICICI = [[null, 'DETAILED STATEMENT'], [], [null, 'S No.', 'Value Date', 'Transaction Date', 'Cheque Number', 'Transaction Remarks', 'Withdrawal Amount (INR )', 'Deposit Amount (INR )', 'Balance (INR )'], ...[...ROWS].reverse().map((r, i) => [null, i + 1, day(r.iso), day(r.iso), '-', r.text, r.out || 0, r.in || 0, r.bal])];
const texts = rows => [...new Set(rows.flat().filter(v => typeof v === 'string'))];
// Excel 2007+ (.xlsx): a zip of XML parts
function xlsx(rows) {
  const sst = texts(rows), esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;'), ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
  const cell = (v, r, c) => { if (v === null || v === undefined) return ''; const ref = String.fromCharCode(65 + c) + (r + 1); return typeof v === 'string' ? `<c r="${ref}" t="s"><v>${sst.indexOf(v)}</v></c>` : v.date ? `<c r="${ref}" s="1"><v>${v.date}</v></c>` : `<c r="${ref}"><v>${v}</v></c>`; };
  const parts = {
    '[Content_Types].xml': `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${ct}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}styles+xml"/><Override PartName="/xl/sharedStrings.xml" ContentType="${ct}sharedStrings+xml"/></Types>`,
    '_rels/.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `<workbook ${ns} xmlns:r="${rel}"><sheets><sheet name="Sheet1" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/><Relationship Id="rId3" Type="${rel}/sharedStrings" Target="sharedStrings.xml"/></Relationships>`,
    'xl/styles.xml': `<styleSheet ${ns}><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="1"><font/></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0"/><xf numFmtId="164" applyNumberFormat="1"/></cellXfs></styleSheet>`,
    'xl/sharedStrings.xml': `<sst ${ns} count="${sst.length}" uniqueCount="${sst.length}">${sst.map(s => `<si><t>${esc(s)}</t></si>`).join('')}</sst>`,
    'xl/worksheets/sheet1.xml': `<worksheet ${ns}><sheetData>${rows.map((r, i) => `<row r="${i + 1}">${r.map((v, c) => cell(v, i, c)).join('')}</row>`).join('')}</sheetData></worksheet>`
  };
  const crc = b => { let c = -1; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0); } return ~c >>> 0; };
  const files = [], dir = []; let at = 0;
  for (const [name, xml] of Object.entries(parts)) {
    const raw = Buffer.from('<?xml version="1.0" encoding="UTF-8"?>' + xml), z = deflateRawSync(raw), n = Buffer.from(name), h = Buffer.alloc(30), d = Buffer.alloc(46);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(8, 8); h.writeUInt16LE(0x5C21, 12); h.writeUInt32LE(crc(raw), 14); h.writeUInt32LE(z.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(n.length, 26);
    d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(20, 4); h.copy(d, 6, 4, 30); d.writeUInt32LE(at, 42);
    files.push(h, n, z); dir.push(d, n); at += 30 + n.length + z.length;
  }
  const cd = Buffer.concat(dir), end = Buffer.alloc(22), k = Object.keys(parts).length; end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(k, 8); end.writeUInt16LE(k, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(at, 16);
  return Buffer.concat([...files, cd, end]);
}
// Excel 97-2003 (.xls): records inside a small file system
function xls(rows) {
  const u16 = (...v) => { const b = Buffer.alloc(2 * v.length); v.forEach((x, i) => b.writeUInt16LE(x, 2 * i)); return b; }, u32 = (...v) => { const b = Buffer.alloc(4 * v.length); v.forEach((x, i) => b.writeUInt32LE(x >>> 0, 4 * i)); return b; }, f64 = v => { const b = Buffer.alloc(8); b.writeDoubleLE(v); return b; };
  const rec = (id, ...p) => { const b = Buffer.concat(p); return Buffer.concat([u16(id, b.length), b]); }, sst = texts(rows);
  const str = s => Buffer.concat([u16(s.length), Buffer.from([0]), Buffer.from(s, 'latin1')]), xf = (fmt, style) => rec(0xE0, u16(0, fmt, style ? 0xFFF5 : 1, 0x20, 0, 0, 0, 0, 0, 0x20C0));
  // the text table is cut in the middle of a text, as Excel does with long tables
  const half = Math.floor(sst.length / 2), s = sst[half], cut = 5, one = Buffer.concat([...sst.slice(0, half).map(str), u16(s.length), Buffer.from([0]), Buffer.from(s.slice(0, cut), 'latin1')]), two = Buffer.concat([Buffer.from([0]), Buffer.from(s.slice(cut), 'latin1'), ...sst.slice(half + 1).map(str)]);
  const font = rec(0x31, u16(200, 0, 0x7FFF, 400, 0), Buffer.from([0, 0, 0, 0, 5, 0]), Buffer.from('Arial'));
  const head = [rec(0x809, u16(0x600, 5, 0x0DBB, 0x07CC), u32(0x41, 6)), rec(0x42, u16(1200)), font, font, font, font, rec(0x41E, u16(164), str('dd/mm/yyyy')), ...Array(15).fill(xf(0, true)), xf(0), xf(164)];
  const tail = [rec(0xFC, u32(sst.length, sst.length), one), rec(0x3C, two), rec(0x0A)], sheet = p => rec(0x85, u32(p), Buffer.from([0, 0, 6, 0]), Buffer.from('Sheet1'));
  const start = Buffer.concat([...head, sheet(0), ...tail]).length;
  const body = rows.flatMap((r, i) => r.flatMap((v, c) => v === null || v === undefined ? [] : [typeof v === 'string' ? rec(0xFD, u16(i, c, 15), u32(sst.indexOf(v))) : rec(0x203, u16(i, c, v.date ? 16 : 15), f64(v.date || v))]));
  let wb = Buffer.concat([...head, sheet(start), ...tail, rec(0x809, u16(0x600, 0x10, 0x0DBB, 0x07CC), u32(0x41, 6)), rec(0x200, u32(0, rows.length), u16(0, 10, 0)), ...body, rec(0x0A)]);
  const size = Math.max(4096, wb.length), n = Math.ceil(size / 512); wb = Buffer.concat([wb, Buffer.alloc(n * 512 - wb.length)]);
  const fat = [0xFFFFFFFD, 0xFFFFFFFE, ...Array.from({ length: n }, (_, i) => i === n - 1 ? 0xFFFFFFFE : i + 3)]; while (fat.length < 128) fat.push(0xFFFFFFFF);
  const entry = (name, type, child, first, len) => { const b = Buffer.alloc(128), w = Buffer.from(name + '\0', 'utf16le'); w.copy(b); b.writeUInt16LE(w.length, 64); b[66] = type; b[67] = 1; u32(0xFFFFFFFF, 0xFFFFFFFF, child).copy(b, 68); b.writeUInt32LE(first, 116); b.writeUInt32LE(len, 120); return b; };
  const empty = () => { const b = Buffer.alloc(128); u32(0xFFFFFFFF, 0xFFFFFFFF, 0xFFFFFFFF).copy(b, 68); return b; };
  const h = Buffer.concat([Buffer.from([0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1]), Buffer.alloc(16), u16(0x3E, 3, 0xFFFE, 9, 6, 0, 0, 0), u32(0, 1, 1, 0, 4096, 0xFFFFFFFE, 0, 0xFFFFFFFE, 0, 0, ...Array(108).fill(0xFFFFFFFF))]);
  return Buffer.concat([h, u32(...fat), entry('Root Entry', 5, 1, 0xFFFFFFFE, 0), entry('Workbook', 2, 0xFFFFFFFF, 2, size), empty(), empty(), wb]);
}
const long = iso => `${Number(iso.slice(8))} Dec 2026`;
const plain = n => n === null ? '' : n.toFixed(2);
const csv = 'HDFC BANK Ltd.\nStatement of account,,,\nFrom : 01/12/2026 To : 31/12/2026\n\n' + HDFC[3].join(',') + '\n' + ROWS.map((r, i) => [r.dmy, r.text, i, r.dmy, plain(r.out), plain(r.in), plain(r.bal)].join(',')).join('\n') + '\n\nSTATEMENT SUMMARY :-\nOpening Balance,Dr Count,Cr Count,Debits,Credits,Closing Bal\n10000.00,5,2,3789.50,52499.00,58709.50\n';
const MADE = {
  'hdfc.csv': csv, 'broken.csv': csv.replace(',2000.00,,', ',200.00,,'), 'notes.csv': 'hello,world\nfoo,bar\n',
  'drcr.csv': 'Transaction Date;Particulars;Amount(INR);DR/CR;Balance(INR)\n' + ROWS.map(r => [r.dmy.slice(0, 6) + '20' + r.dmy.slice(6), r.text, inr(r.out ?? r.in), r.out ? 'DR' : 'CR', inr(r.bal)].join(';')).join('\n'),
  'hdfc.xlsx': xlsx(HDFC), 'icici.xlsx': xlsx(ICICI), 'hdfc.xls': xls(HDFC), 'icici.xls': xls(ICICI),
  // SBI: tab-separated text with the ending .xls; other banks: a web page with the ending .xls
  'sbi.xls': 'Account Name\t:\tMR X\n\nTxn Date\tValue Date\tDescription\tRef No./Cheque No.\t        Debit\tCredit\tBalance\n' + ROWS.map(r => [long(r.iso), long(r.iso), r.text, '', inr(r.out), inr(r.in), inr(r.bal)].join('\t')).join('\n') + '\n**This is a computer generated statement and does not require a signature.\n',
  'web.xls': `<html><table><tr><td>Statement</td></tr></table><table><tr><th>Date</th><th>Details</th><th>Amount</th></tr>${ROWS.map(r => `<tr><td>${r.dmy}</td><td>${r.text.slice(0, 20)}</td><td>${inr(r.out ?? r.in)} ${r.out ? 'Dr' : 'Cr'}</td></tr><tr><td></td><td>${r.text.slice(20)}</td><td></td></tr>`).join('')}</table></html>`,
  'hdfc.pdf': pdf, 'locked.pdf': pdf.replace('/Root 1 0 R', '/Root 1 0 R/Encrypt 5 0 R') };
const sample = f => ({ name: f, mimeType: 'application/octet-stream', buffer: Buffer.isBuffer(MADE[f]) ? MADE[f] : Buffer.from(MADE[f], 'latin1') });
if (process.env.KEEP_SAMPLES) { const fs = await import('fs'); for (const f in MADE) fs.writeFileSync(`${process.env.KEEP_SAMPLES}/${f}`, sample(f).buffer); }
const pick = async f => {
  await p.evaluate(() => { while (PayPulse.ui.closeTopSheet()); PayPulse.statementUi.cur = null; });
  await p.setInputFiles('#statementFileInput', sample(f)); await p.waitForFunction(() => document.querySelector('#secondarySheetBackdrop.open'));
  return p.evaluate(() => { const c = PayPulse.statementUi.cur; return c && { rows: c.items.map(x => [x.date, x.kind, x.amount]), names: c.items.map(x => x.merchant), check: c.res.checked, bad: c.res.bad.length, text: document.getElementById('secondarySheetCard').textContent }; });
};
for (const f of ['hdfc.csv', 'hdfc.xlsx', 'hdfc.xls', 'icici.xlsx', 'icici.xls', 'sbi.xls', 'drcr.csv', 'web.xls', 'hdfc.pdf']) await test(`${f}: every entry, right date, amount and direction`, async () => {
  const r = await pick(f); ok(r, 'not read: ' + await p.textContent('#secondarySheetCard')); if (f.startsWith('icici')) r.rows.reverse();
  eq(r.rows, E); if (!['web.xls', 'hdfc.pdf'].includes(f)) eq(r.check, { ok: 6, of: 6 }, 'balance check'); eq(r.bad, 0, 'unread rows');
});
await test('Finds the shop name', async () => { const r = await pick('hdfc.csv'); eq([r.names[0], r.names[2], r.names[5]], ['Swiggy', 'Ramesh Tea Stall', 'Amazon']); });
await test('Warns when the balance does not add up', async () => { const r = await pick('broken.csv'); ok(r.check.ok < r.check.of && /don't add up/.test(r.text), JSON.stringify(r.check)); });
await test('Password PDF and other files: clear message, nothing changed', async () => {
  for (const [f, re] of [['locked.pdf', /password/], ['notes.csv', /No table/]]) { await pick(f); ok(re.test(await p.textContent('#secondarySheetCard')), f); }
  eq(await p.evaluate(() => PayPulse.state.transactions.length), 0);
});
await test('Import, both identical teas kept, undo, import again', async () => {
  await pick('hdfc.csv'); await p.click('#stmtImportBtn'); eq(await p.evaluate(() => PayPulse.state.transactions.length), 7);
  eq(await p.evaluate(() => PayPulse.state.transactions.filter(t => t.purpose === 'Food Delivery' || t.merchant === 'Swiggy').map(t => t.category)), ['Food & Dining']);
  await p.click('#toastUndoBtn'); eq(await p.evaluate(() => PayPulse.state.transactions.length), 0);
  await pick('hdfc.csv'); await p.click('#stmtImportBtn'); await settle(p);
});
await test('Same statement again (other format): everything unticked', async () => { for (const f of ['hdfc.csv', 'hdfc.xls']) { await pick(f); eq(await p.evaluate(() => PayPulse.statementUi.cur.items.filter(x => x.pick).length), 0, f); } });
await test('Entry typed by hand and the fixed salary are not counted twice', async () => {
  await p.evaluate(() => { const S = PayPulse.state; S.transactions = []; S.settings.fixedIncomeAmount = 52000; PayPulse.transactions.add({ kind: 'SPENT', amount: 250, date: '2026-12-01', category: 'Food & Dining', purpose: 'Lunch' }); });
  await pick('hdfc.csv'); eq(await p.evaluate(() => PayPulse.statementUi.cur.items.map(x => x.pick)), [false, false, true, true, true, true, true]);
});
await test('Dates', async () => eq(await p.evaluate(() => ['05/12/26', '23/12/26', '5-Dec-26', '05 Dec 2026', '05.12.2026', '2026-12-05', '31/02/26', 'Total', '12/23/2026', '05/12/2026 14:22'].map(d => PayPulse.statements.parseDate(d))), ['2026-12-05', '2026-12-23', '2026-12-05', '2026-12-05', '2026-12-05', '2026-12-05', '', '', '2026-12-23', '2026-12-05']));
await test('Amounts', async () => eq(await p.evaluate(() => ['1,23,456.50', '₹500', '(250.00)', '250.00 Dr', '20 Cr', '-9', 'abc', '05/12/26', ''].map(d => PayPulse.statements.parseAmount(d)?.value ?? null)), [123456.5, 500, -250, -250, 20, -9, null, null, null]));
await done('Statements');
