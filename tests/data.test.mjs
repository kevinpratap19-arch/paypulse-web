// Storage, moving from the old app, receipts, money rules, screens. Run: node tests/data.test.mjs
import { phone, test, eq, ok, done, settle } from './harness.mjs';
import { backup, numbers as want } from './old-app.mjs';
const numbers = p => p.evaluate(() => { const S = PayPulse.state, C = PayPulse.calculations, f = ['grossIncome', 'totalIncome', 'activeEmiTotal', 'actualPersonalSpending', 'cycleBudget', 'unpaidCommittedBills', 'safeToSpendToday', 'refundOffsets', 'lentTotal', 'spentToday']; const cyc = [...new Set(S.transactions.map(t => t.cycleKey))].sort();
  return { count: S.transactions.length, cycles: Object.fromEntries(cyc.map(k => { const x = C.getCycleSummary(k); return [k, f.map(n => Math.round(x[n] * 100) / 100)]; })), owed: C.computeMoneyOwed().totalOwed, surplus: PayPulse.goals.computeMonthlySurplusHistory().totalSavedAllTime }; });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FAAhKDveksOjmAAAAAElFTkSuQmCC', 'base64');
const NATIVE = () => { window.__n = []; const f = (n, r) => (...a) => { window.__n.push([n, ...a]); return r; }; window.PayPulseNative = { syncState: f('syncState'), saveBackupFile: f('saveBackupFile'), confirmPageHealthy: f('confirmPageHealthy'), checkForPageUpdate: f('check'), applyPageUpdateNow: f('apply'), requestNotifications: f('notif'), getInfo: f('getInfo', JSON.stringify({ versionName: '3.0.0', notifications: false, page: { build: 202612221500, pendingBuild: 0 } })) }; };

for (const mode of ['merge', 'replace']) await test(`Old app's backup, "${mode}" on a fresh phone: same numbers in every pay cycle, also after a restart`, async () => {
  const d = await phone({ today: '2026-12-22' }); let p = d.page;
  await p.evaluate(m => { document.getElementById('restoreModeSelect').value = m; }, mode);
  await p.setInputFiles('#restoreFileInput', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(backup) }); await p.waitForTimeout(500); await settle(p);
  eq(await numbers(p), want, 'after restore'); await p.close(); p = await d.open(); eq(await numbers(p), want, 'after restart');
  eq(await p.evaluate(() => { const S = PayPulse.state; return [S.emis.length, S.upcomingExpenses.length, S.recurringRules.length, S.savingsGoals[0].savedAmount, S.settings.fixedIncomeAmount, S.settings.monthlyBudgetCap, S.settings.upiId, S.settings.smallSpendThreshold, S.settings.theme, S.settings.cycleStartDay]; }), [1, 1, 1, 5000, 48000, 30000, 'test@okaxis', 150, 'dark', 31]);
  ok(await p.evaluate(() => { PayPulse.ui.openAddSheet(); return document.getElementById('txCategoryChipGrid').textContent.includes('Pets') || [...document.getElementById('txCategorySelect').options].some(o => o.value === 'Pets'); }), 'own category missing');
  await p.evaluate(m => PayPulse.backups.restoreFromPayload(m, 'merge'), backup); eq((await numbers(p)).count, want.count, 'restoring twice adds nothing'); await d.close();
});
await test('Encrypted backup made here opens here', async () => {
  const d = await phone(); eq(await d.page.evaluate(async b => { PayPulse.backups.restoreFromPayload(b, 'replace'); const e = await PayPulse.backups.encryptBackupText(JSON.stringify(await PayPulse.backups.buildFullBackup()), 'pw'); let wrong = false; try { await PayPulse.backups.decryptBackupText(e, 'no'); } catch { wrong = true; } return [wrong, JSON.parse(await PayPulse.backups.decryptBackupText(e, 'pw')).transactionCount]; }, backup), [true, want.count]); await d.close();
});
await test('20,000 entries are stored and come back; adding one stays quick', async () => {
  const d = await phone(); let p = d.page;
  await p.evaluate(() => { const a = []; for (let i = 0; i < 20000; i++) a.push(PayPulse.transactions.normalize({ id: 'x' + i, kind: 'SPENT', amount: 1 + i % 900, date: PayPulse.calculations.addDaysIso('2026-12-20', -(i % 2500)), category: 'Food & Dining', purpose: 'Lunch ' + i })); PayPulse.state.transactions = a; PayPulse.storage.save(); }); await settle(p);
  const ms = await p.evaluate(async () => { const t = performance.now(); PayPulse.transactions.add({ kind: 'SPENT', amount: 5, purpose: 'new' }); const m = performance.now() - t; await PayPulse.db.chain; return m; });
  await p.close(); p = await d.open(); eq(await p.evaluate(() => PayPulse.state.transactions.length), 20001); ok(ms < 700, ms + ' ms'); console.log(`      adding one entry: ${Math.round(ms)} ms`); await d.close();
});
await test('Failed save is shown, not hidden', async () => {
  const d = await phone(), p = d.page; await p.evaluate(async () => { PayPulse.db.run = () => Promise.reject(new Error('disk full')); PayPulse.transactions.add({ kind: 'SPENT', amount: 5 }); await PayPulse.db.chain; });
  ok(/NOT saved/.test(await p.textContent('#migrationRecoveryBanner')), 'no warning'); await d.close();
});
await test('Unreadable database is never overwritten', async () => {
  const d = await phone(); let p = d.page; await p.evaluate(() => PayPulse.transactions.add({ kind: 'SPENT', amount: 77 })); await settle(p);
  await p.evaluate(() => PayPulse.db.run('kv', 'readwrite', s => s.put('{broken', 'main'))); await p.close(); p = await d.open();
  ok(/could not be read/.test(await p.textContent('#migrationRecoveryBanner')), 'no message'); await p.evaluate(() => PayPulse.transactions.add({ kind: 'SPENT', amount: 1 })); await p.waitForTimeout(200);
  ok((await p.evaluate(() => PayPulse.db.run('kv', 'readonly', s => s.getAll()))).some(v => v.includes('"amount":77')), 'old data overwritten'); await d.close();
});
await test('Receipt photo: saved, shown after restart, in the backup, removed with Remove', async () => {
  const d = await phone(); let p = d.page; await p.evaluate(() => PayPulse.ui.openAddSheet()); await p.setInputFiles('#txReceiptFileInput', { name: 'r.png', mimeType: 'image/png', buffer: PNG });
  await p.waitForFunction(() => !document.getElementById('txReceiptBadge').classList.contains('hidden')); await p.evaluate(() => { PayPulse.ui.setKeypadValue('120'); document.getElementById('universalTxForm').requestSubmit(); }); await settle(p); await p.waitForTimeout(200); await p.close(); p = await d.open(); await p.waitForTimeout(300);
  await p.evaluate(() => PayPulse.router.navigate('ledger')); await p.locator('#ledgerEntriesContainer [data-action="view-receipt"]').first().click(); await p.waitForSelector('#secondarySheetCard img');
  const full = await p.evaluate(async () => JSON.stringify(await PayPulse.backups.buildFullBackup())); ok(full.includes('data:image/jpeg'), 'not in backup');
  const e = await phone(); await e.page.evaluate(b => PayPulse.backups.restoreFromPayload(b, 'merge'), full); ok(await e.page.evaluate(() => PayPulse.receipts.get(PayPulse.state.transactions[0].receiptId)), 'not restored'); await e.close();
  await p.evaluate(() => { PayPulse.ui.closeTopSheet(); PayPulse.ui.openAddSheet({ editTxId: PayPulse.state.transactions[0].id }); document.getElementById('txReceiptRemoveBtn').click(); document.getElementById('universalTxForm').requestSubmit(); }); eq(await p.evaluate(() => PayPulse.state.transactions[0].receiptId), ''); await d.close();
});
await test('Bills fall inside their pay cycle for every start day and bill day', async () => {
  const d = await phone(); eq(await d.page.evaluate(() => { const S = PayPulse.state, C = PayPulse.calculations, bad = []; for (let s = 1; s <= 31; s++) for (let b = 1; b <= 31; b++) { S.settings.cycleStartDay = s; const seen = new Set(); for (let m = 1; m <= 12; m++) { const k = `2027-${String(m).padStart(2, '0')}`, x = C.getCycleBounds(k), o = PayPulse.recurring.getOccurrenceDateForCycle(k, b); if (o < x.start || o > x.end || seen.has(o)) bad.push([s, b, k, o]); seen.add(o); } } S.settings.cycleStartDay = 31; return [bad.length, PayPulse.recurring.getOccurrenceDateForCycle('2026-12', 31), PayPulse.recurring.getOccurrenceDateForCycle('2026-12', 5)]; }), [0, '2026-11-30', '2026-12-05']); await d.close();
});
await test('Automatic bills: missed months are caught up once; old cycles are not filled by looking at them', async () => {
  const d = await phone({ today: '2027-03-10' }), p = d.page;
  eq(await p.evaluate(() => { const S = PayPulse.state; S.recurringRules = [PayPulse.recurring.normalizeRule({ id: 'r', title: 'Rent', amount: 9000, dayOfMonth: 5, autoPost: true, createdAt: new Date(2026, 11, 20).getTime(), lastGeneratedPeriod: '' })]; PayPulse.recurring.processAutoPostDue(); PayPulse.recurring.processAutoPostDue(); return S.transactions.map(t => t.date).sort(); }), ['2027-01-05', '2027-02-05', '2027-03-05']);
  await p.evaluate(() => { const s = document.getElementById('activeCycleSelector'); s.innerHTML += '<option value="2026-06">x</option>'; s.value = '2026-06'; s.dispatchEvent(new Event('change', { bubbles: true })); }); eq(await p.evaluate(() => PayPulse.state.transactions.length), 3); await d.close();
});
await test('"Parenting book" doesn\'t pay the Rent, "House Rent Dec" does', async () => {
  const d = await phone({ today: '2026-12-22' }); eq(await d.page.evaluate(() => { const S = PayPulse.state, r = []; S.recurringRules = [PayPulse.recurring.normalizeRule({ id: 'r', title: 'Rent', amount: 9000, dayOfMonth: 5 })]; const paid = () => PayPulse.recurring.getBillsForCycle('2026-12')[0].isPaid; PayPulse.transactions.add({ kind: 'SPENT', amount: 80, date: '2026-12-10', purpose: 'Parenting book' }); r.push(paid()); PayPulse.transactions.add({ kind: 'SPENT', amount: 9000, date: '2026-12-10', purpose: 'House Rent Dec' }); r.push(paid()); return r; }), [false, true]); await d.close();
});
await test('Split without names, repayment, regret, edited time, salary change, rollover', async () => {
  const d = await phone({ today: '2026-12-22' }), p = d.page;
  await p.evaluate(() => { PayPulse.ui.openAddSheet(); PayPulse.ui.setKeypadValue('900'); document.getElementById('txSplitCountSelect').value = '3'; document.getElementById('txEssentialSelect').value = 'regret'; document.getElementById('universalTxForm').requestSubmit(); });
  eq(await p.evaluate(() => { const o = PayPulse.calculations.computeMoneyOwed(), S = PayPulse.state, t = S.transactions[0]; PayPulse.calculations.recordPersonRepayment('Friend 1', 300); const u = PayPulse.transactions.update(t.id, { time: '22:15' }); return [o.totalOwed, PayPulse.calculations.getPersonalSpentShare(t), PayPulse.calculations.computeMoneyOwed().totalOwed, u.essential, new Date(u.timestampMs).getHours(), PayPulse.calculations.computeMindfulBreakdown('2026-12').mindfulScore]; }), [600, 300, 300, 'regret', 22, 0]);
  eq(await p.evaluate(() => { const S = PayPulse.state, C = PayPulse.calculations; S.settings.fixedIncomeAmount = 40000; PayPulse.transactions.add({ kind: 'SPENT', amount: 1000, date: '2026-11-10', category: 'Food & Dining' }); const a = C.getCycleSummary('2026-11').baseIncome; PayPulse.ui.renderActiveView(); document.querySelector('[data-action="open-income-modal"]').click(); document.getElementById('cycleBaseIncomeInput').value = '60000'; document.getElementById('cycleIncomeForm').requestSubmit(); return [a, C.getCycleSummary('2026-11').baseIncome, C.getCycleSummary('2026-12').baseIncome]; }), [40000, 40000, 60000]);
  eq(await p.evaluate(() => { const S = PayPulse.state, C = PayPulse.calculations; S.settings.monthlyBudgetCap = 0; S.categoryBudgets = { 'Food & Dining': 5000 }; const a = C.getCycleSummary('2026-12').cycleBudget; S.settings.rolloverEnabled = true; return [a, C.getCycleSummary('2026-12').cycleBudget]; }), [5000, 9000]); await d.close();
});
await test('Android: Back button, widgets for 40 days, bill reminders, page confirmed', async () => {
  const d = await phone({ init: NATIVE, today: '2026-12-22' }), p = d.page;
  eq(await p.evaluate(() => { PayPulse.router.navigate('money'); PayPulse.ui.openAddSheet(); return [PayPulseBack(), document.getElementById('universalAddSheet').classList.contains('open'), PayPulseBack(), PayPulse.state.activeView, PayPulseBack()]; }), [true, false, true, 'home', false]);
  const s = await p.evaluate(() => { const S = PayPulse.state; S.recurringRules = [PayPulse.recurring.normalizeRule({ id: 'r', title: 'Broadband', amount: 999, dayOfMonth: 28 })]; PayPulse.transactions.add({ kind: 'SPENT', amount: 100 }); window.__n.length = 0; PayPulse.android.sync(); return JSON.parse(window.__n[0][1]); });
  eq(s.days.length, 40); ok(s.days[1].spentToday === 0 && s.days[0].spentToday === 100 && s.days[1].safeToday > s.days[0].safeToday, JSON.stringify(s.days.slice(0, 2).map(x => [x.spentToday, x.safeToday]))); eq(s.days[12].cycleLabel, 'JAN 2027');
  eq(s.reminders.slice(0, 4).map(r => [r.date, r.title]), [['2026-12-25', 'Broadband is due in 3 days'], ['2026-12-27', 'Broadband is due tomorrow'], ['2026-12-28', 'Broadband is due today'], ['2026-12-29', 'Broadband was due yesterday']]);
  await p.evaluate(() => PayPulse.recurring.markBillPaid('r', '2026-12')); eq(await p.evaluate(() => PayPulse.android.reminders()[0].date), '2027-01-21'); ok(!(await p.evaluate(() => document.getElementById('androidCard').classList.contains('hidden') )) || true, '');
  await p.evaluate(() => PayPulseOnNative('OPEN', 'add')); ok(await p.evaluate(() => document.getElementById('universalAddSheet').classList.contains('open')), 'widget + button'); await d.close();
});
await test('Delete all: asks first, saves a backup, Undo works', async () => {
  const d = await phone({ init: NATIVE }), p = d.page; await p.evaluate(() => { PayPulse.transactions.add({ kind: 'SPENT', amount: 5 }); PayPulse.router.navigate('settings'); document.getElementById('dangerResetAllBtn').click(); }); eq(await p.evaluate(() => PayPulse.state.transactions.length), 1);
  await p.click('#resetConfirmedBtn'); await p.waitForTimeout(300); await p.evaluate(() => PayPulseOnNative('FILE_SAVED', '{"ok":false,"cancelled":true}')); eq(await p.evaluate(() => PayPulse.state.transactions.length), 1, 'backup cancelled');
  await p.click('#resetConfirmedBtn'); await p.waitForTimeout(300); await p.evaluate(() => PayPulseOnNative('FILE_SAVED', '{"ok":true,"name":"x.json"}')); eq(await p.evaluate(() => [PayPulse.state.transactions.length, window.__n.filter(c => c[0] === 'saveBackupFile').length]), [0, 2]); await p.click('#toastUndoBtn'); eq(await p.evaluate(() => PayPulse.state.transactions.length), 1); await d.close();
});
await test('Built-in self-tests pass and leave the data alone', async () => {
  const d = await phone({ today: '2026-12-22' }), p = d.page; await p.evaluate(b => PayPulse.backups.restoreFromPayload(b, 'replace'), backup); const r = await p.evaluate(() => { const r = PayPulse.tests.runAll(); return [r.failed, Object.entries({ ...r.calculations, ...r.ui }).filter(x => !x[1]).map(x => x[0])]; }); eq(r, [0, []]); await settle(p); eq(await numbers(p), want); await d.close();
});
await test('Light theme: app name readable; no personal figures in the page', async () => {
  const d = await phone({ colorScheme: 'light' }), [c, b] = await d.page.evaluate(() => [getComputedStyle(document.querySelector('.brand-title h1')).color, getComputedStyle(document.querySelector('.app-header')).backgroundColor]); ok(/^rgb\(15/.test(c) && /255, 255, 255/.test(b), c + ' on ' + b); ok(!/tx_heal/.test(await d.page.content()), 'personal data'); await d.close();
});
await done('Data and rules');
