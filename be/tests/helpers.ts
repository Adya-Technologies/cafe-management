import 'dotenv/config';
import { randomUUID } from 'crypto';
import prisma from '../src/config/database';
import { STANDARD_ACCOUNTS, today, addDays, dayStart } from '../src/modules/accounting/accounting.common';
import { AccountingService } from '../src/modules/accounting/accounting.service';
import { syncBooks } from '../src/modules/accounting/posting';
import { ReportsService } from '../src/modules/accounting/reports.service';
import { OperationsService } from '../src/modules/operations/operations.service';
import { OrderService } from '../src/modules/order/order.service';

/**
 * These tests use whatever database DATABASE_URL names. They only ever touch the cafes they
 * create here, and remove those again at the end.
 */
export { prisma, today, addDays, dayStart, STANDARD_ACCOUNTS, AccountingService, ReportsService, OperationsService, OrderService, syncBooks };

const created: string[] = [];

export async function makeCafe(branches = 1) {
    const slug = `accounting-test-${randomUUID()}`;
    const tenant = await prisma.tenant.create({
        data: { name: slug, slug, branches: { create: Array.from({ length: branches }, (_, i) => ({ name: `Branch ${i + 1}`, location: 'Test' })) } },
        include: { branches: true },
    });
    created.push(tenant.id);
    const tenantId = tenant.id;
    const branchId = tenant.branches[0].id;
    const scope = { tenantId, userId: 'tester' };
    const dish = await prisma.menuItem.create({ data: { tenantId, branchId, name: 'Momo', price: 113 } });

    /** Balance in rupees of a system account (positive in its natural direction). */
    const balance = async (key: string, branch?: string) => {
        await syncBooks(tenantId);
        return (await ReportsService.accounts({ ...scope, branchId: branch })).find((row) => row.systemKey === key)!.balance;
    };
    const account = (key: string) => prisma.account.findFirstOrThrow({ where: { tenantId, systemKey: key } });
    const order = (data: object = {}) =>
        prisma.order.create({
            data: { tenantId, branchId, subtotalAmount: 113, totalAmount: 113, orderItems: { create: [{ menuItemId: dish.id, quantity: 1, price: 113 }] }, ...data },
        });
    /** Debits = credits, and the balance sheet, stock and customer totals all agree. */
    const healthy = async () => {
        await syncBooks(tenantId);
        const { checks } = await ReportsService.overview(scope);
        const sheet = await ReportsService.balanceSheet(scope, today());
        return checks.balanced && checks.stockMatches && checks.customersMatch && sheet.balanced;
    };
    return { tenantId, branchId, branches: tenant.branches, scope, dish, balance, account, order, healthy };
}

export async function cleanUp() {
    for (const id of created) {
        await prisma.$transaction(
            async (tx) => {
                await tx.$executeRaw`SET CONSTRAINTS ALL DEFERRED`;
                await tx.recipe.deleteMany({ where: { tenantId: id } });
                await tx.order.deleteMany({ where: { tenantId: id } });
                await tx.tenant.delete({ where: { id } });
            },
            { maxWait: 20_000, timeout: 20_000 }
        );
        const left = await prisma.journalEntry.count({ where: { tenantId: id } });
        if (left) throw new Error(`Test cafe ${id} left ${left} entries behind`);
    }
    await prisma.$disconnect();
}
