import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { AccountingService, addDays, cleanUp, dayStart, makeCafe, OperationsService, OrderService, prisma, ReportsService, syncBooks, today } from './helpers';

type Cafe = Awaited<ReturnType<typeof makeCafe>>;
let cafe: Cafe;
const scopeOf = (c: Cafe) => ({ tenantId: c.tenantId });

before(async () => {
    cafe = await makeCafe();
    // An unpaid order from before the books begin, and one fully finished back then.
    const old = dayStart(addDays(today(), -40));
    await cafe.order({ status: 'COMPLETED', completedAt: old });
    await cafe.order({ status: 'COMPLETED', completedAt: old, paidAt: old });
    await AccountingService.setup(cafe.scope, { startDate: addDays(today(), -30), vatFrom: today(), panNumber: '123456789' });
});
after(cleanUp);

test('bills left unpaid from before the start are owed to us but are not income', async () => {
    assert.equal(await cafe.balance('RECEIVABLE'), 113);
    assert.equal(await cafe.balance('SALES'), 0);
    assert.equal(await cafe.balance('OPENING'), 113);
});

test('VAT applies only from the registration day', async () => {
    const day = new Date(dayStart(addDays(today(), -1)).getTime() + 3_600_000);
    await cafe.order({ status: 'COMPLETED', completedAt: day, paidAt: day });
    assert.equal(await cafe.balance('SALES'), 113);
    assert.equal(await cafe.balance('VAT_OUT'), 0);
    assert.equal(await cafe.balance('CASH'), 113);
});

test('serving, paying and undoing a payment', async () => {
    const order = await cafe.order({ status: 'READY', subtotalAmount: 226, totalAmount: 203.4, discountPercentage: 10, discountAmount: 22.6 });
    await OrderService.updateOrderStatus(order.id, 'COMPLETED', 'tester', cafe.tenantId);
    // 203.40 includes 23.40 VAT; 226 is 200 before VAT; so sales 200, discount 20.
    assert.equal(await cafe.balance('VAT_OUT'), 23.4);
    assert.equal(await cafe.balance('SALES'), 313);
    assert.equal(await cafe.balance('DISCOUNT'), -20);
    assert.equal(await cafe.balance('RECEIVABLE'), 316.4);

    await OrderService.setPayment(order.id, { method: 'ESEWA', userId: 'tester' }, scopeOf(cafe));
    assert.equal(await cafe.balance('ESEWA'), 203.4);
    assert.equal(await cafe.balance('RECEIVABLE'), 113);

    await OrderService.setPayment(order.id, null, scopeOf(cafe));
    assert.equal(await cafe.balance('ESEWA'), 0);
    assert.equal(await cafe.balance('RECEIVABLE'), 316.4);
    const trail = await prisma.journalEntry.count({ where: { tenantId: cafe.tenantId, type: 'PAYMENT', sourceId: order.id } });
    assert.equal(trail, 2, 'the payment and its reversal both stay on record');
    assert.ok(await cafe.healthy());

    const vat = await ReportsService.vat(cafe.scope, today(), today());
    assert.deepEqual([vat.totals.sales, vat.totals.output], [180, 23.4]);
});

test('paid before serving is a sale once, and cancelling after a refund removes it', async () => {
    const sales = await cafe.balance('SALES');
    const order = await cafe.order({ status: 'PENDING' });
    await OrderService.setPayment(order.id, { method: 'CASH_PAYMENT', userId: 'tester' }, scopeOf(cafe));
    assert.equal(await cafe.balance('SALES'), sales + 100);
    await OrderService.setPayment(order.id, null, scopeOf(cafe));
    await OrderService.requestCancellation(order.id, 'tester', cafe.tenantId);
    assert.equal(await cafe.balance('SALES'), sales);
    assert.ok(await cafe.healthy());
});

test('free orders and odd paisa still balance', async () => {
    await cafe.order({ status: 'COMPLETED', completedAt: new Date(), totalAmount: 0, discountAmount: 113, discountPercentage: 100 });
    for (const [subtotal, total] of [[0.01, 0.01], [99.99, 99.98], [333.33, 299.997], [7, 6.65]])
        await cafe.order({ status: 'COMPLETED', completedAt: new Date(), subtotalAmount: subtotal, totalAmount: total, discountAmount: subtotal - total });
    assert.ok(await cafe.healthy());
});

test('writing off a bill, then being paid after all', async () => {
    const order = await cafe.order({ status: 'COMPLETED', completedAt: new Date() });
    const owed = await cafe.balance('RECEIVABLE');
    await AccountingService.writeOff(cafe.scope, order.id);
    assert.equal(await cafe.balance('BAD_DEBT'), 113);
    assert.ok(await cafe.healthy());
    await assert.rejects(AccountingService.writeOff(cafe.scope, order.id), /already written off/);
    await OrderService.setPayment(order.id, { method: 'CASH_PAYMENT', userId: 'tester' }, scopeOf(cafe));
    assert.equal(await cafe.balance('BAD_DEBT'), 0);
    assert.equal(await cafe.balance('RECEIVABLE'), Math.round((owed - 113) * 100) / 100);
    assert.ok(await cafe.healthy());
});

test('syncing again, in full or twice at once, posts nothing new', async () => {
    await syncBooks(cafe.tenantId);
    const count = () => prisma.journalEntry.count({ where: { tenantId: cafe.tenantId } });
    const start = await count();
    await Promise.all([syncBooks(cafe.tenantId, true), syncBooks(cafe.tenantId, true)]);
    assert.equal(await count(), start);
    const numbers = await prisma.journalEntry.findMany({ where: { tenantId: cafe.tenantId }, select: { number: true }, orderBy: { number: 'asc' } });
    assert.deepEqual(numbers.map((row) => row.number), numbers.map((_, index) => index + 1), 'numbers have no gaps');
});

test('a sale uses up stock at cost', async () => {
    const { branchId, scope, dish } = cafe;
    const item: any = await OperationsService.create('inventory', scope, { branchId, name: 'Flour', unit: 'kg', quantity: 10, unitCost: 50 });
    await OperationsService.create('recipes', scope, { branchId, menuItemId: dish.id, ingredients: [{ inventoryItemId: item.id, quantity: 250, unit: 'gram' }] });
    const order = await cafe.order({ status: 'READY' });
    await OrderService.updateOrderStatus(order.id, 'COMPLETED', 'tester', cafe.tenantId);
    assert.equal(await cafe.balance('COGS'), 12.5);
    assert.equal(await cafe.balance('STOCK'), 487.5);
    assert.ok(await cafe.healthy());
});
