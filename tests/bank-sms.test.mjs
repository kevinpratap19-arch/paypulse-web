// Bank messages: reading, what is left out, confirm screen, missing payments. Run: node tests/bank-sms.test.mjs
// Every message, name, number and UPI ID here is invented.
import { phone, test, eq, ok, done, settle } from './harness.mjs';
const TODAY = '2026-12-22', tmb = (dir, amt, when, vpa, ref, bal) => `Your A/c No.XXXX0000 is ${dir}ed with Rs.${amt} on ${when} and YESB A/c linked to ${vpa} is ${dir === 'debit' ? 'credit' : 'debit'}ed (UPI Ref No.${ref}).Current AVBL bal is Rs.${bal} - TMB`;
const D1 = tmb('debit', '299.00', '20-12-2026 10:18 PM', 'jio.demo@examplebank', '600000000001', '5000.00'), C1 = tmb('credit', '300.00', '21-12-2026 09:05 AM', 'ravi.demo@okexample', '600000000002', '5300.00');
const parse = (p, t, m) => p.evaluate(([t, m]) => { const r = PayPulse.sms.parse(t, m || {}); return r.ok ? { dir: r.dir, amount: r.amount, date: r.date, time: r.time, bank: r.bank, acc: r.acc, ref: r.realRef ? r.ref : '', bal: r.balance, name: r.who.name, mode: r.mode } : r.why; }, [t, m]);
const NATIVE = msgs => `window.__q = ${JSON.stringify(msgs)}; window.PayPulseNative = { getBankMessages: () => JSON.stringify(window.__q), removeBankMessages: j => { const d = JSON.parse(j); window.__q = window.__q.filter(m => !d.includes(m.id)); }, confirmPageHealthy() {}, syncState() {}, getInfo: () => JSON.stringify({ versionName: '3.1.0', page: { build: 202612220000 } }) };`;
const paste = async (p, text) => { await p.evaluate(() => PayPulse.smsUi.openPaste()); await p.fill('#smsPasteText', text); await p.click('#smsPasteForm button'); await p.waitForSelector('#smsList', { state: 'attached' }); };
const txs = p => p.evaluate(() => PayPulse.state.transactions.map(t => [t.kind, t.amount, t.category, t.merchant, t.paymentMode, t.date, t.time]));

const one = await phone({ today: TODAY }), P = one.page;
await test('TMB: money out and money in', async () => {
  eq(await parse(P, D1), { dir: 'OUT', amount: 299, date: '2026-12-20', time: '22:18', bank: 'TMB', acc: '0000', ref: '600000000001', bal: 5000, name: 'Jio', mode: 'UPI' });
  eq(await parse(P, C1), { dir: 'IN', amount: 300, date: '2026-12-21', time: '09:05', bank: 'TMB', acc: '0000', ref: '600000000002', bal: 5300, name: 'Ravi Demo', mode: 'UPI' });
  eq((await parse(P, tmb('debit', '1,23,456.50', '01-12-2026 12:05 AM', 'q12345678@ybl', '600000000003', '2,00,000.75'))), { dir: 'OUT', amount: 123456.5, date: '2026-12-01', time: '00:05', bank: 'TMB', acc: '0000', ref: '600000000003', bal: 200000.75, name: 'q12345678@ybl', mode: 'UPI' });
});
await test('Common Kotak, Axis and other wordings', async () => {
  const all = [
    ['Sent Rs.150.00 from Kotak Bank AC X1111 to teastall.demo@okexample on 20-12-26.UPI Ref 600000000011. Not you, https://example.in/x', { dir: 'OUT', amount: 150, date: '2026-12-20', time: '12:00', bank: 'Kotak', acc: '1111', ref: '600000000011', bal: null, name: 'Teastall Demo', mode: 'UPI' }],
    ['Received Rs.2,500.00 in your Kotak Bank AC X1111 from asha.demo@okexample on 20-12-26.UPI Ref:600000000012.', { dir: 'IN', amount: 2500, date: '2026-12-20', time: '12:00', bank: 'Kotak', acc: '1111', ref: '600000000012', bal: null, name: 'Asha Demo', mode: 'UPI' }],
    ['INR 640.00 debited\nA/c no. XX2222\n20-12-26, 10:18:05\nUPI/P2M/600000000013/DEMO STORES\nNot you? SMS BLOCKUPI Cust ID to 910000000000\nAxis Bank', { dir: 'OUT', amount: 640, date: '2026-12-20', time: '10:18', bank: 'Axis', acc: '2222', ref: '600000000013', bal: null, name: 'Demo Stores', mode: 'UPI' }],
    ['INR 900.00 credited to A/c no. XX2222 on 20-12-26 at 10:18:05 IST. Info - UPI/P2A/600000000014/ASHA DEMO. Axis Bank', { dir: 'IN', amount: 900, date: '2026-12-20', time: '10:18', bank: 'Axis', acc: '2222', ref: '600000000014', bal: null, name: 'Asha Demo', mode: 'UPI' }],
    ['Spent INR 1,249.00 on Axis Bank Card no. XX3333 on 20-Dec-26 19:40:11 at Demo Mart. Avl Limit: INR 50,000.00', { dir: 'OUT', amount: 1249, date: '2026-12-20', time: '19:40', bank: 'Axis', acc: '3333', ref: '', bal: null, name: 'Demo Mart', mode: 'Card' }],
    ['Spent INR 26\nAxis Bank Card no. XX3333\n20-12-26 08:48:01 IST\nDEMOTEASTALL\nNot you? SMS BLOCK 3333 to 910000000000', { dir: 'OUT', amount: 26, date: '2026-12-20', time: '08:48', bank: 'Axis', acc: '3333', ref: '', bal: null, name: 'Demoteastall', mode: 'Card' }],
    ['Spent INR 1,249.50\nAxis Bank Card no. XX3333\n20-12-26 08:48:01 IST\nDEMO MART 24\nAvl Limit: INR 50,000.00\nNot you? SMS BLOCK 3333 to 910000000000', { dir: 'OUT', amount: 1249.5, date: '2026-12-20', time: '08:48', bank: 'Axis', acc: '3333', ref: '', bal: null, name: 'Demo Mart 24', mode: 'Card' }],
    ['Spent INR 500\nAxis Bank Card no. XX3333\n20-12-26 08:48:01 IST\nSWIGGY\nNot you? SMS BLOCK 3333 to 910000000000', { dir: 'OUT', amount: 500, date: '2026-12-20', time: '08:48', bank: 'Axis', acc: '3333', ref: '', bal: null, name: 'Swiggy', mode: 'Card' }],
    ['ICICI Bank Acct XX444 debited for Rs 598.10 on 20-Dec-26; Demo Pizza credited. UPI:600000000015-ICICI Bank.', { dir: 'OUT', amount: 598.1, date: '2026-12-20', time: '12:00', bank: 'ICICI', acc: '444', ref: '600000000015', bal: null, name: '', mode: 'UPI' }],
    ['Rs.2000 withdrawn from A/c XX2222 at DEMO ATM on 20-12-2026 08:01. Avl Bal Rs.12,000.50. Never share OTP or PIN with anyone. - Axis Bank', { dir: 'OUT', amount: 2000, date: '2026-12-20', time: '08:01', bank: 'Axis', acc: '2222', ref: '', bal: 12000.5, name: 'Cash withdrawal', mode: 'Cash' }],
    ['Dear Customer, Rs.450 credited to your A/c XX1111 on 20/12/2026 towards refund from DEMO SHOP. Bal: INR 900.00. Kotak Bank', { dir: 'IN', amount: 450, date: '2026-12-20', time: '12:00', bank: 'Kotak', acc: '1111', ref: '', bal: 900, name: 'Demo Shop', mode: 'Bank' }]
  ]; const bad = []; for (const [t, w] of all) { const g = await parse(P, t); if (JSON.stringify(g) !== JSON.stringify(w)) bad.push(JSON.stringify(g) + '\n   want ' + JSON.stringify(w)); } if (bad.length) throw new Error(bad.join('\n'));
});
await test('OTPs, offers, future and failed payments are never entries', async () => {
  const all = [['482913 is your OTP for a payment of Rs.500.00 at DEMO on card XX1111. Do not share it. - Kotak Bank', 'otp'], ['OTP is 482913 for Rs 500 to be debited from A/c XX2222. Axis Bank', 'otp'], ['Your one time password for login: 482913', 'otp'], ['Congratulations! You have received a pre-approved loan of Rs.5,00,000. Apply now', 'offer'], ['Get Rs.200 cashback credited to A/c XX1111 when you spend Rs.2000. Offer ends today', 'offer'], ['Rs.499.00 will be debited from your A/c XX2222 on 25-12-2026 for DEMO TV autopay', 'later'], ['demo@okexample has requested Rs.700 from you on GPay', 'later'], ['Your card bill: total due Rs.4,000, due date 28-12-2026', 'later'], ['Rs.300 debited from A/c XX2222 on 20-12-26 failed. UPI Ref 600000000021', 'failed'], ['Your parcel arrives today between 4 and 6', 'unknown']];
  const bad = []; for (const [t, w] of all) { const g = await parse(P, t); if (g !== w) bad.push(`${t.slice(0, 40)}: ${JSON.stringify(g)}, want ${w}`); } if (bad.length) throw new Error(bad.join('\n'));
  ok(await parse(P, 'EMI of Rs.5000.00 due on 05-12-2026 has been debited from A/c XX2222 on 05-12-2026. Axis Bank') !== 'later', 'paid EMI skipped');
});
await test('Several messages copied together are taken apart', async () => {
  const n = (t) => P.evaluate(t => PayPulse.sms.split(t).map(x => { const r = PayPulse.sms.parse(x); return r.ok ? r.amount : r.why; }), t);
  eq(await n(D1 + '\n' + C1), [299, 300]); eq(await n(D1 + C1), [299, 300]); eq(await n(D1 + '\n\n482913 is your OTP for Rs.500\n\n' + C1), [299, 'otp', 300]); eq(await n('INR 640.00 debited\n\nA/c no. XX2222\n20-12-26, 10:18:05\nUPI/P2M/600000000013/DEMO STORES\n\nAxis Bank'), [640]); eq(await n('Dear Customer, your A/c XX1111 is debited with Rs.20.00 on 20-12-2026. Ref 600000000031'), [20]);
});
await test('Paste, confirm, save: a shop is ticked, a person has to be answered', async () => {
  await paste(P, D1 + '\n' + C1); eq(await P.textContent('#smsSaveBtn'), '✓ Save 1 entry'); ok(await P.isDisabled('[data-sms-pick="0"]'), 'credit without an answer can be ticked');
  await P.selectOption('[data-sms-f="kind"][data-i="0"]', 'INCOME'); await P.click('#smsSaveBtn'); await settle(P);
  eq(await txs(P), [['RECEIVED', 300, 'Salary & Income', 'Ravi Demo', 'UPI', '2026-12-21', '09:05'], ['SPENT', 299, 'Bills & Utilities', 'Jio', 'UPI', '2026-12-20', '22:18']]);
  await paste(P, D1 + '\n' + C1); eq(await P.textContent('#smsSaveBtn'), 'OK, nothing new'); await P.click('#smsSaveBtn'); eq((await txs(P)).length, 2, 'saved twice');
});
await test('Message text and card details are not stored', async () => { const s = await P.evaluate(async () => (await PayPulse.db.run('kv', 'readonly', s => s.getAll())).join('')); ok(s.includes('600000000001'), 'reference missing'); ok(!/Current AVBL|linked to/.test(s), 'message text stored'); });
await test('Undo brings back exactly what was there', async () => { await paste(P, tmb('debit', '50.00', '21-12-2026 11:00 AM', 'shop.demo@okexample', '600000000004', '5250.00')); await P.click('#smsSaveBtn'); eq((await txs(P)).length, 3); await P.evaluate(() => _undo()).catch(() => P.click('#toastUndoBtn', { timeout: 1500 })); eq((await txs(P)).length, 2); });
await one.close();

await test('Axis card: two equal payments stay two, the shop is remembered, the same SMS is not saved twice', async () => {
  const c = t => `Spent INR 26\nAxis Bank Card no. XX3333\n20-12-26 ${t} IST\nDEMOTEASTALL\nNot you? SMS BLOCK 3333 to 910000000000`, d = await phone({ today: TODAY }), p = d.page;
  await paste(p, c('08:48:01') + '\n' + c('17:02:10')); eq(await p.evaluate(() => PayPulse.smsUi.cur.items.length), 2); await p.selectOption('[data-sms-f="category"][data-i="0"]', 'Food & Dining'); await p.selectOption('[data-sms-f="category"][data-i="1"]', 'Food & Dining'); await p.click('#smsSaveBtn');
  eq((await txs(p)).map(t => [t[0], t[1], t[2], t[4], t[6]]), [['SPENT', 26, 'Food & Dining', 'Card', '17:02'], ['SPENT', 26, 'Food & Dining', 'Card', '08:48']]);
  await paste(p, c('08:48:01')); ok(/Already in PayPulse/.test(await p.textContent('#smsList')), 'twice'); await p.evaluate(() => PayPulse.ui.closeTopSheet());
  await paste(p, c('19:30:00')); eq(await p.evaluate(() => { const x = PayPulse.smsUi.cur.items[0]; return [x.category, x.hint]; }), ['Food & Dining', 'Same as last time']); await d.close();
});

await test('Name and category given once are remembered, also after a restart', async () => {
  const d = await phone({ today: TODAY }); let p = d.page; await paste(p, tmb('debit', '40.00', '20-12-2026 08:00 AM', 'q10203040@ybl', '600000000041', '900.00'));
  await p.fill('[data-sms-f="name"]', 'Corner Tea'); await p.selectOption('[data-sms-f="category"]', 'Food & Dining'); await p.click('#smsSaveBtn'); await settle(p); await p.close(); p = await d.open();
  await paste(p, tmb('debit', '25.00', '21-12-2026 08:00 AM', 'q10203040@ybl', '600000000042', '875.00')); eq(await p.evaluate(() => { const x = PayPulse.smsUi.cur.items[0]; return [x.name, x.category, x.hint, x.pick]; }), ['Corner Tea', 'Food & Dining', 'Same as last time', true]); await d.close();
});
await test('Typed by hand before the SMS: not added twice, also not by the statement later', async () => {
  const d = await phone({ today: TODAY }), p = d.page; await p.evaluate(() => PayPulse.transactions.add({ kind: 'SPENT', amount: 299, date: '2026-12-20', category: 'Bills & Utilities', purpose: 'Recharge' }));
  await paste(p, D1); ok(/already typed/.test(await p.textContent('#smsList')), 'not recognised'); await p.click('#smsSaveBtn');
  eq(await p.evaluate(() => [PayPulse.state.transactions.length, PayPulse.statements.prepare([{ date: '2026-12-20', desc: 'UPI/600000000001/DR/JIO', amount: 299, kind: 'SPENT', balance: null }])[0].note]), [1, 'Already in PayPulse']); await d.close();
});
await test('Statement after SMS entries: all recognised by reference number', async () => {
  const d = await phone({ today: TODAY }), p = d.page; await paste(p, D1); await p.click('#smsSaveBtn');
  eq(await p.evaluate(() => PayPulse.statements.prepare([{ date: '2026-12-21', desc: 'UPI-600000000001-JIO', amount: 299, kind: 'SPENT' }, { date: '2026-12-21', desc: 'UPI-600000000099-JIO', amount: 299, kind: 'SPENT' }]).map(x => x.pick)), [false, true]); await d.close();
});
await test('Paid back: settles what is owed, only the rest lowers spending; once', async () => {
  const d = await phone({ today: TODAY }), p = d.page; await p.evaluate(() => PayPulse.transactions.add({ kind: 'LENT', amount: 200, date: '2026-12-10', personName: 'Ravi', category: 'Other' }));
  await paste(p, C1); eq(await p.evaluate(() => { const x = PayPulse.smsUi.cur.items[0]; return [x.kind, x.person]; }), ['BACK', 'Ravi']); await p.click('#smsSaveBtn');
  eq(await p.evaluate(() => [PayPulse.calculations.computeMoneyOwed().totalOwed, PayPulse.state.transactions.filter(t => t.kind === 'RECEIVED').map(t => [t.amount, t.isRefund])]), [0, [[100, true]]]); await paste(p, C1); ok(/Already in PayPulse/.test(await p.textContent('#smsList')), 'asked again'); await d.close();
});
await test('Between your own accounts: one transfer, together or one after the other', async () => {
  const out = tmb('debit', '5000.00', '20-12-2026 10:00 AM', 'me.demo@okexample', '600000000051', '1000.00'), inn = 'Received Rs.5000.00 in your Kotak Bank AC X1111 from me.demo@okexample on 20-12-26.UPI Ref:600000000051.';
  for (const steps of [[out + '\n' + inn], [out, inn], [inn, out]]) { const d = await phone({ today: TODAY }), p = d.page; for (const s of steps) { await paste(p, s); if (await p.evaluate(() => PayPulse.smsUi.cur.items[0].kind === '')) await p.selectOption('[data-sms-f="kind"]', 'INCOME'); await p.click('#smsSaveBtn'); } eq((await txs(p)).map(t => [t[0], t[1]]), [['TRANSFER', 5000]], `${steps.length} step(s)`); await d.close(); }
});
await test('Salary set in Plan is not counted a second time', async () => { const d = await phone({ today: TODAY }), p = d.page; await p.evaluate(() => { PayPulse.state.settings.fixedIncomeAmount = 40000; }); await paste(p, tmb('credit', '40000.00', '01-12-2026 09:00 AM', 'payroll.demo@examplebank', '600000000061', '45000.00')); ok(/salary is already set/.test(await p.textContent('#smsList')), 'no note'); eq(await p.evaluate(() => PayPulse.smsUi.cur.items[0].pick), false); await d.close(); });

const later = tmb('debit', '100.00', '22-12-2026 09:00 AM', 'shop.demo@okexample', '600000000071', '4560.00'); // 5300 - 100 = 5200, so 640 left silently
await test('Missing payments: found from the balance, filled in step by step, then gone', async () => {
  const d = await phone({ today: TODAY }), p = d.page; await paste(p, C1 + '\n' + later); await p.selectOption('[data-sms-f="kind"][data-i="1"]', 'INCOME');
  ok(/₹640 left TMB 0000 without a message/.test(await p.textContent('#smsList')), await p.textContent('#smsList')); await p.click('#smsSaveBtn'); ok(/₹640 moved without a message/.test(await p.textContent('#bankBanner')), 'no banner');
  await p.click('#bankBannerBtn'); await p.click('[data-gap-type]'); await p.waitForTimeout(100); eq(await p.evaluate(() => [document.getElementById('txAmountRaw').value, document.getElementById('txDateInput').value, document.elementFromPoint(200, 500).closest('.sheet-backdrop').id]), ['640', '2026-12-22', 'universalAddSheet']);
  await p.evaluate(() => { PayPulse.ui.setKeypadValue('240'); document.getElementById('universalTxForm').requestSubmit(); }); ok(/₹400 left/.test(await p.textContent('#smsList')), 'rest not shown: ' + await p.textContent('#smsList'));
  await p.click('[data-gap-total]'); await settle(p); eq(await p.evaluate(() => [PayPulse.sms.gaps().length, PayPulse.state.transactions.filter(t => t.gapKey).map(t => t.amount).sort()]), [0, [240, 400]]); ok(await p.isHidden('#bankBanner'), 'banner stays');
  await p.close(); const q = await d.open(); eq(await q.evaluate(() => PayPulse.sms.gaps().length), 0, 'after restart'); await d.close();
});
await test('Missing payments: no false alarms', async () => {
  const d = await phone({ today: TODAY }), p = d.page, g = (msgs, typed = []) => p.evaluate(([m, t]) => { PayPulse.state.settings.bankTrail = []; PayPulse.state.transactions = t.map(x => PayPulse.transactions.normalize(x)); PayPulse.sms.remember(m.map(x => PayPulse.sms.point(PayPulse.sms.parse(x)))); return PayPulse.sms.gaps().map(x => x.amount); }, [msgs, typed]);
  const a = tmb('debit', '10.00', '20-12-2026 10:00 AM', 'a.demo@okexample', '600000000081', '90.00'), b = tmb('debit', '20.00', '20-12-2026 10:00 AM', 'a.demo@okexample', '600000000082', '70.00'), c = tmb('credit', '5.00', '20-12-2026 10:00 AM', 'a.demo@okexample', '600000000083', '75.00');
  for (const o of [[a, b, c], [c, b, a], [b, a, c], [c, a, b]]) eq(await g(o), [], 'same minute, order ' + o.map(x => x.match(/Rs\.(\d+)/)[1]));
  eq(await g([C1, later]), [640]); eq(await g([C1, later, tmb('debit', '640.00', '21-12-2026 05:00 PM', 'b.demo@okexample', '600000000084', '4660.00')]), [], 'late message fills it');
  eq(await g([C1, later], [{ kind: 'SPENT', amount: 600, date: '2026-12-21', paymentMode: 'UPI' }, { kind: 'SPENT', amount: 40, date: '2026-12-22', paymentMode: 'UPI' }, { kind: 'SPENT', amount: 77, date: '2026-12-22', paymentMode: 'UPI' }]), [], 'typed entries explain it'); eq(await g([C1, later], [{ kind: 'SPENT', amount: 640, date: '2026-12-21', paymentMode: 'Cash' }]), [640], 'cash does not');
  await d.close();
});
await test('Messages waiting on the phone: banner, opening from a share, answered ones leave the queue', async () => {
  const d = await phone({ today: TODAY, init: NATIVE([{ id: 'a', text: D1, from: '', at: 0 }, { id: 'b', text: C1, from: '', at: 0 }, { id: 'c', text: '482913 is your OTP for Rs.500', from: '', at: 0 }]) }), p = d.page;
  ok(/3 bank messages to check/.test(await p.textContent('#bankBanner')), 'no banner'); await p.evaluate(() => PayPulseOnNative('OPEN', 'bank')); eq(await p.evaluate(() => window.__q.map(m => m.id)), ['a', 'b'], 'OTP kept');
  await p.click('#smsSaveBtn'); eq(await p.evaluate(() => window.__q.map(m => m.id)), ['b']); ok(await p.isVisible('[data-sms-f="kind"]'), 'open question closed'); await p.evaluate(() => PayPulse.ui.closeTopSheet()); ok(/1 bank message to check/.test(await p.textContent('#bankBanner')), 'forgotten');
  await p.evaluate(() => PayPulseOnNative('OPEN', 'bank')); await p.selectOption('[data-sms-f="kind"]', 'INCOME'); await p.click('#smsSaveBtn'); eq(await p.evaluate(() => window.__q.length), 0); eq((await txs(p)).length, 2); await d.close();
});
await test('A message from outside cannot put code into the page', async () => { const d = await phone({ today: TODAY }), p = d.page; await paste(p, 'Rs.10 debited from A/c XX1111 on 20-12-26 to <img src=x onerror=window.__x=1> UPI Ref 600000000091 "><script>window.__x=1</script>'); await p.waitForTimeout(150); eq(await p.evaluate(() => [window.__x, document.querySelectorAll('#smsList img, #smsList script').length]), [undefined, 0].map(x => x ?? null)); await d.close(); });
await done('Bank messages');
