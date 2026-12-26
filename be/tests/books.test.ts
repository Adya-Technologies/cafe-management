import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import express from 'express';
import jwt from 'jsonwebtoken';
import { AddressInfo } from 'net';
import { AccountingService, addDays, cleanUp, makeCafe, OperationsService, prisma, ReportsService, syncBooks, today } from './helpers';
import accountingRoutes from '../src/modules/accounting/accounting.routes';

type Cafe = Awaited<ReturnType<typeof makeCafe>>;
let cafe: Cafe;
let other: Cafe;
let cash: string;
let bank: string;
const yesterday = addDays(today(), -1);

before(async () => {
    [cafe, other] = [await makeCafe(2), await makeCafe()];
    for (const each of [cafe, other]) await AccountingService.setup(each.scope, { startDate: addDays(today(), -30) });
    cash = (await cafe.account('CASH')).id;
    bank = (await cafe.account('BANK')).id;
});
after(cleanUp);

const money = (kind: string, amount: number, extra: object = {}) =>
    AccountingService.recordMoney(cafe.scope, { kind, amount, branchId: cafe.branchId, date: today(), accountId: cash, ...extra });

test('opening balances can be set and replaced', async () => {
    const set = (amount: number) => AccountingService.setOpeningBalances(cafe.scope, { branchId: cafe.branchId, balances: [{ accountId: cash, amount }] });
    await set(5000);
    await set(8000);
    assert.equal(await cafe.balance('CASH'), 8000);
    assert.equal(await cafe.balance('OPENING'), 8000);
    assert.equal((await AccountingService.openingBalances(cafe.scope, cafe.branchId))[0].amount, 8000);
});

test('every kind of money movement lands in the right accounts', async () => {
    await money('OWNER_IN', 1000);
    await money('OWNER_OUT', 200);
    await money('OTHER_INCOME', 300);
    await money('LOAN_IN', 5000);
    await money('LOAN_OUT', 600, { extra: 100 });
    await money('EQUIPMENT', 2000);
    await money('TRANSFER', 1000, { toAccountId: bank, extra: 10 });
    assert.equal(await cafe.balance('CASH'), 8000 + 1000 - 200 + 300 + 5000 - 600 - 2000 - 1000);
    assert.equal(await cafe.balance('BANK'), 990);
    assert.equal(await cafe.balance('LOAN'), 4500);
    const flow = await ReportsService.cashFlow(cafe.scope, addDays(today(), -31), today());
    assert.equal(flow.closing, 10500 + 990);
    const profit = await ReportsService.profitAndLoss(cafe.scope, today(), today());
    assert.equal(profit.current.netProfit, 300 - 100 - 10);
    const trial = await ReportsService.trialBalance(cafe.scope, today(), today());
    assert.equal(trial.totals.debit, trial.totals.credit);
    assert.equal(trial.totals.closingDebit, trial.totals.closingCredit);
    const ledger = await ReportsService.ledger(cafe.scope, cash, today(), today());
    assert.equal(ledger.rows.at(-1)!.balance, ledger.closing);
    assert.ok(await cafe.healthy());
});

test('bad input is refused', async () => {
    await assert.rejects(money('OWNER_IN', -5), /cannot be negative/);
    await assert.rejects(money('OWNER_IN', 1.234), /2 decimals/);
    await assert.rejects(money('OWNER_IN', 5, { date: addDays(today(), 1) }), /future/);
    await assert.rejects(money('OWNER_IN', 5, { date: addDays(today(), -31) }), /start on/);
    await assert.rejects(money('OWNER_IN', 5, { date: '2026-02-30' }), /valid date/);
    await assert.rejects(money('TRANSFER', 5, { toAccountId: cash }), /two different/);
    await assert.rejects(money('constructor', 5), /Choose what happened/);
    const journal = (lines: object[]) => AccountingService.createJournal(cafe.scope, { branchId: cafe.branchId, date: today(), memo: 'x', lines });
    await assert.rejects(journal([{ accountId: cash, debit: 10 }, { accountId: bank, credit: 9 }]), /differ by Rs. 1/);
    await assert.rejects(journal([{ accountId: (await cafe.account('STOCK')).id, debit: 10 }, { accountId: bank, credit: 10 }]), /follows your orders/);
});

test('journals can be reversed once', async () => {
    const start = await cafe.balance('CASH');
    const { id } = await AccountingService.createJournal(cafe.scope, { branchId: cafe.branchId, date: today(), memo: 'Fix', lines: [{ accountId: cash, debit: 10 }, { accountId: bank, credit: 10 }] });
    assert.equal(await cafe.balance('CASH'), start + 10);
    await AccountingService.reverse(cafe.scope, id);
    assert.equal(await cafe.balance('CASH'), start);
    await assert.rejects(AccountingService.reverse(cafe.scope, id), /already reversed/);
});

test('counting the drawer books the difference', async () => {
    const expected = await cafe.balance('CASH');
    const result = await AccountingService.countMoney(cafe.scope, { branchId: cafe.branchId, accountId: cash, counted: expected - 50 });
    assert.equal(result.difference, -50);
    assert.equal(await cafe.balance('CASH'), expected - 50);
    assert.equal(await cafe.balance('CASH_DIFFERENCE'), 50);
});

test('the database refuses unbalanced, changed or cross-cafe entries', async () => {
    const entry = (tenantId: string, lines: object[]) =>
        prisma.journalEntry.create({ data: { tenantId, branchId: cafe.branchId, number: 999_999, date: new Date(), type: 'MANUAL', memo: 'bad', lines: { create: lines as any } } });
    await assert.rejects(entry(cafe.tenantId, [{ accountId: cash, debit: 10 }]), /does not balance/);
    await assert.rejects(entry(cafe.tenantId, []), /does not balance/);
    const foreign = (await other.account('CASH')).id;
    await assert.rejects(entry(cafe.tenantId, [{ accountId: cash, debit: 10 }, { accountId: foreign, credit: 10 }]));
    const row = await prisma.journalEntry.findFirstOrThrow({ where: { tenantId: cafe.tenantId } });
    await assert.rejects(prisma.journalEntry.update({ where: { id: row.id }, data: { memo: 'changed' } }), /cannot be changed/);
    await assert.rejects(prisma.journalLine.updateMany({ where: { entryId: row.id }, data: { debit: 1 } }), /cannot be changed/);
    await assert.rejects(prisma.journalEntry.delete({ where: { id: row.id } }), /cannot be changed/);
});

test('one cafe can never see or touch another', async () => {
    assert.ok((await ReportsService.accounts(other.scope)).every((row) => row.balance === 0));
    await assert.rejects(ReportsService.ledger(other.scope, cash, yesterday, today()), /not found/);
    await assert.rejects(AccountingService.recordMoney(other.scope, { kind: 'OWNER_IN', amount: 1, branchId: other.branchId, date: today(), accountId: cash }), /not found/);
    await assert.rejects(AccountingService.recordMoney(other.scope, { kind: 'OWNER_IN', amount: 1, branchId: cafe.branchId, date: today(), accountId: cash }), /Branch not found/);
    await assert.rejects(AccountingService.updateAccount(other.scope, cash, { name: 'Mine' }), /not found/);
    const entry = await prisma.journalEntry.findFirstOrThrow({ where: { tenantId: cafe.tenantId, type: 'OWNER_IN' } });
    await assert.rejects(AccountingService.reverse(other.scope, entry.id), /not found/);
    assert.equal((await ReportsService.journal(other.scope, { page: 1 })).total, 0);
});

test('managers see only their branch and cannot change the books setup', async () => {
    const app = express().use(express.json()).use('/', accountingRoutes);
    const server = app.listen(0);
    try {
        const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        const call = async (role: string, path: string, method = 'GET', body?: object) => {
            const token = jwt.sign({ id: 'u', email: 'u', role, tenantId: cafe.tenantId, branchIds: [cafe.branches[1].id] }, process.env.JWT_SECRET!);
            const response = await fetch(url + path, { method, headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
            return { status: response.status, body: (await response.json()) as any };
        };
        assert.equal((await fetch(`${url}/overview`)).status, 401);
        assert.equal((await call('EMPLOYEE', '/overview')).status, 403);
        const overview = await call('MANAGER', '/overview');
        assert.equal(overview.status, 200);
        assert.ok(overview.body.money.every((row: any) => row.amount === 0), 'the other branch stays private');
        assert.equal((await call('MANAGER', `/overview?branchId=${cafe.branchId}`)).status, 403);
        assert.equal((await call('MANAGER', `/journal?branchId=${cafe.branchId}`)).status, 403);
        assert.equal((await call('MANAGER', '/money', 'POST', { kind: 'OWNER_OUT', amount: 1, branchId: cafe.branchId, date: today(), accountId: cash })).status, 403);
        for (const [path, method] of [['/setup', 'POST'], ['/settings', 'PUT'], ['/lock', 'PUT'], ['/accounts', 'POST'], ['/journal', 'POST'], ['/opening-balances', 'PUT']])
            assert.equal((await call('MANAGER', path, method, {})).status, 403, path);
        assert.equal((await call('ADMIN', `/reports/profit-loss?from=${yesterday}&to=${today()}`)).status, 200);
        assert.equal((await call('ADMIN', '/reports/profit-loss?from=nope&to=x')).status, 400);
    } finally {
        server.close();
    }
});

test('a closed period stays closed; late changes land after it', async () => {
    const { scope, branchId } = cafe;
    const row: any = await OperationsService.create('expenses', scope, { branchId, title: 'Bus', category: 'Transport', amount: 100, spentAt: new Date(Date.now() - 3 * 86_400_000).toISOString() });
    await AccountingService.lock(scope, { lockedThrough: yesterday });
    const asOfYesterday = async () => JSON.stringify(await ReportsService.trialBalance(scope, addDays(today(), -30), yesterday));
    const frozen = await asOfYesterday();
    await assert.rejects(money('OWNER_IN', 5, { date: yesterday }), /closed up to/);
    await OperationsService.remove('expenses', scope, row.id);
    await syncBooks(cafe.tenantId);
    assert.equal(await asOfYesterday(), frozen);
    const reversal = await prisma.journalEntry.findFirstOrThrow({ where: { tenantId: cafe.tenantId, type: 'EXPENSE', reversesId: { not: null } } });
    assert.equal(reversal.date.toISOString().slice(0, 10), today());
    await assert.rejects(AccountingService.updateSettings(scope, { startDate: addDays(today(), -60) }), /Reopen/);
    await AccountingService.lock(scope, { lockedThrough: null });
    await AccountingService.updateSettings(scope, { startDate: addDays(today(), -60) });
    assert.ok(await cafe.healthy());
});
