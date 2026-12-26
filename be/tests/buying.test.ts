import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { AccountingService, addDays, cleanUp, makeCafe, OperationsService, prisma, ReportsService, today } from './helpers';

let cafe: Awaited<ReturnType<typeof makeCafe>>;
let item: any;
let supplier: any;

before(async () => {
    cafe = await makeCafe();
    await AccountingService.setup(cafe.scope, { startDate: addDays(today(), -30), vatFrom: addDays(today(), -30), panNumber: '123456789' });
    const { scope, branchId } = cafe;
    supplier = await OperationsService.create('suppliers', scope, { branchId, name: 'Dairy' });
    item = await OperationsService.create('inventory', scope, { branchId, name: 'Milk', unit: 'litre', quantity: 10, unitCost: 100 });
});
after(cleanUp);

const buy = async (data: object) => {
    const row: any = await OperationsService.create('purchases', cafe.scope, { branchId: cafe.branchId, inventoryItemId: item.id, purchaseDate: new Date().toISOString(), ...data });
    return OperationsService.setPurchaseStatus(cafe.scope, row.id, 'RECEIVED');
};

test('buying on credit averages the cost and owes the supplier', async () => {
    await buy({ supplierId: supplier.id, quantity: 30, unitCost: 120, vatAmount: 468 });
    const stock = await prisma.inventoryItem.findUniqueOrThrow({ where: { id: item.id } });
    assert.equal(Number(stock.unitCost), 115); // (10 x 100 + 30 x 120) / 40
    assert.equal(await cafe.balance('STOCK'), 4600);
    assert.equal(await cafe.balance('VAT_IN'), 468);
    assert.equal(await cafe.balance('PAYABLE'), 4068);
    assert.ok(await cafe.healthy());
});

test('paying a supplier in part, then too much', async () => {
    const cash = await cafe.account('CASH');
    const pay = (amount: number) => AccountingService.recordMoney(cafe.scope, { kind: 'SUPPLIER_PAYMENT', branchId: cafe.branchId, date: today(), amount, accountId: cash.id, supplierId: supplier.id });
    await pay(1000);
    let owed = await ReportsService.payables(cafe.scope);
    assert.deepEqual([owed.rows[0].name, owed.rows[0].owed, owed.total], ['Dairy', 3068, 3068]);
    await pay(3100);
    owed = await ReportsService.payables(cafe.scope);
    assert.equal(owed.total, -32);
    assert.equal(await cafe.balance('PAYABLE'), -32);
});

test('a price that does not divide evenly keeps stock and books equal', async () => {
    await buy({ paymentMethod: 'CASH_PAYMENT', quantity: 0.333, unitCost: 77.77 });
    await buy({ paymentMethod: 'FONEPAY', quantity: 7, unitCost: 33.33 });
    assert.ok(await cafe.healthy());
    await assert.rejects(buy({ quantity: 1, unitCost: 1 }), /how it was paid/);
    await assert.rejects(buy({ supplierId: supplier.id, quantity: 1, unitCost: 100, vatAmount: 50 }), /more than 13%/);
});

test('correcting stock by hand is a loss or a gain', async () => {
    const before = await cafe.balance('STOCK');
    const loss = await cafe.balance('STOCK_LOSS');
    await OperationsService.update('inventory', cafe.scope, item.id, { quantity: 1 });
    const now = await cafe.balance('STOCK');
    assert.equal(Math.round(((await cafe.balance('STOCK_LOSS')) - loss) * 100), Math.round((before - now) * 100));
    assert.ok(await cafe.healthy());
});

test('expenses can be added, corrected and deleted', async () => {
    const { scope, branchId } = cafe;
    const cash = await cafe.balance('CASH');
    const row: any = await OperationsService.create('expenses', scope, { branchId, title: 'Shop rent', category: 'Rent', amount: 1130, vatAmount: 130, spentAt: new Date().toISOString() });
    const rent = async () => {
        await cafe.balance('CASH');
        return (await ReportsService.accounts(scope)).find((account) => account.category === 'Rent')!.balance;
    };
    assert.equal(await rent(), 1000);
    assert.equal(await cafe.balance('CASH'), cash - 1130);
    await OperationsService.update('expenses', scope, row.id, { amount: 2260, vatAmount: 260 });
    assert.equal(await rent(), 2000);
    await OperationsService.remove('expenses', scope, row.id);
    assert.equal(await rent(), 0);
    assert.equal(await cafe.balance('CASH'), cash);
    assert.ok(await cafe.healthy());
});

test('a supplier with history cannot be deleted', async () => {
    await assert.rejects(prisma.supplier.delete({ where: { id: supplier.id } }));
});
