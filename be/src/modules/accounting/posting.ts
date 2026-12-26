import { randomUUID } from 'crypto';
import { Account, AccountingSettings, Prisma } from '@prisma/client';
import prisma from '../../config/database';
import {
    AccountingError, addDays, businessDay, dateToDay, dayStart, dayToDate, hash, METHOD_ACCOUNT, today, toPaisa, toRupees, vatInside,
} from './accounting.common';

/**
 * How the books are kept
 * ----------------------
 * Orders, purchases, expenses and stock changes stay the single source of truth. For each one this file
 * works out the entry it should have, and compares that with the entry it does have. When they differ the
 * old entry is reversed and a new one posted, so running it twice changes nothing and nothing is ever
 * edited. Sales never wait for it: it runs afterwards, and again before anything in the books is shown.
 */

type Tx = Prisma.TransactionClient;

export interface PostLine {
    /** A system key such as 'CASH', or an account id. */
    account: string;
    /** Paisa: above zero is a debit, below zero a credit. */
    amount: number;
    supplierId?: string | null;
}

export interface Posting {
    date: string;
    branchId: string;
    memo: string;
    lines: PostLine[];
    createdBy?: string | null;
}

/** The one entry a source should have. `posting: null` means it should have none. */
interface Slot {
    type: string;
    sourceId: string;
    posting: Posting | null;
}

const CHUNK = 200;
/** Rows are stamped before their transaction commits, so look back a little further than the last run. */
const OVERLAP_MS = 5 * 60_000;
const TX_OPTIONS = { maxWait: 20_000, timeout: 30_000 };

const withLines = { lines: true } as const;

export class Books {
    private byKey = new Map<string, Account>();
    private byId = new Map<string, Account>();
    private byCategory = new Map<string, Account>();
    private nextNumber: number;
    private entries: Prisma.JournalEntryCreateManyInput[] = [];
    private lines: Prisma.JournalLineCreateManyInput[] = [];

    private constructor(readonly tx: Tx, readonly settings: AccountingSettings, accounts: Account[]) {
        this.nextNumber = settings.nextNumber;
        for (const account of accounts) {
            this.byId.set(account.id, account);
            if (account.systemKey) this.byKey.set(account.systemKey, account);
            if (account.category) this.byCategory.set(account.category, account);
        }
    }

    /** Runs `work` as the only writer of this cafe's books, then saves everything it posted. */
    static async write<T>(tenantId: string, work: (books: Books) => Promise<T>): Promise<T> {
        return prisma.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`books:${tenantId}`}))`;
            const settings = await tx.accountingSettings.findUnique({ where: { tenantId } });
            if (!settings) throw new AccountingError('Set up accounting first', 409);
            const books = new Books(tx, settings, await tx.account.findMany({ where: { tenantId } }));
            const result = await work(books);
            await books.save();
            return result;
        }, TX_OPTIONS);
    }

    get tenantId() {
        return this.settings.tenantId;
    }
    get startDay() {
        return dateToDay(this.settings.startDate);
    }
    get lockedThrough() {
        return this.settings.lockedThrough && dateToDay(this.settings.lockedThrough);
    }

    account(idOrKey: string): Account {
        const account = this.byKey.get(idOrKey) ?? this.byId.get(idOrKey);
        if (!account) throw new AccountingError('Account not found', 404);
        return account;
    }
    expenseAccount(category: string) {
        return (this.byCategory.get(category) ?? this.account('OTHER_EXPENSE')).id;
    }
    isVatDay(day: string) {
        return Boolean(this.settings.vatFrom && day >= dateToDay(this.settings.vatFrom));
    }

    isOpen(day: string) {
        return day >= this.startDay && !(this.lockedThrough && day <= this.lockedThrough);
    }
    /** For days a person picks. */
    assertOpen(day: string) {
        if (day > today()) throw new AccountingError('The date cannot be in the future');
        if (day < this.startDay) throw new AccountingError(`Your books start on ${this.startDay}, so choose a later date`);
        if (!this.isOpen(day)) throw new AccountingError(`The books are closed up to ${this.lockedThrough}. Choose a later date`);
    }
    /** A change to a closed period is booked on the first day after it. */
    private openDay(day: string) {
        return this.isOpen(day) ? day : addDays(this.lockedThrough ?? this.startDay, this.lockedThrough ? 1 : 0);
    }

    /** Merges lines on the same account and drops empty ones. Null when nothing is left. */
    private tidy(lines: PostLine[]) {
        const merged = new Map<string, { accountId: string; supplierId: string | null; amount: number }>();
        for (const { account, amount, supplierId } of lines) {
            const accountId = this.account(account).id;
            const key = `${accountId}|${supplierId ?? ''}`;
            const line = merged.get(key) ?? { accountId, supplierId: supplierId ?? null, amount: 0 };
            line.amount += amount;
            merged.set(key, line);
        }
        const kept = [...merged.entries()].filter(([, line]) => line.amount !== 0).sort(([a], [b]) => (a < b ? -1 : 1)).map(([, line]) => line);
        if (kept.reduce((sum, line) => sum + line.amount, 0) !== 0) throw new Error('Entry does not balance');
        return kept.length ? kept : null;
    }

    private add(entry: Omit<Prisma.JournalEntryCreateManyInput, 'tenantId' | 'number' | 'id'>, lines: Omit<Prisma.JournalLineCreateManyInput, 'entryId' | 'tenantId'>[]) {
        const id = randomUUID();
        this.entries.push({ ...entry, id, tenantId: this.tenantId, number: this.nextNumber++ });
        for (const line of lines) this.lines.push({ ...line, entryId: id, tenantId: this.tenantId });
        return id;
    }

    /** Posts a one-off entry and returns its id. */
    post(type: string, posting: Posting, sourceId: string | null = null) {
        const lines = this.tidy(posting.lines);
        if (!lines) throw new AccountingError('Enter an amount');
        return this.add(
            {
                type,
                sourceId,
                branchId: posting.branchId,
                date: dayToDate(this.openDay(posting.date)),
                memo: posting.memo.slice(0, 500),
                createdBy: posting.createdBy ?? null,
                fingerprint: this.fingerprint(posting.date, posting.branchId, lines),
            },
            lines.map(({ accountId, supplierId, amount }) => ({
                accountId,
                supplierId,
                debit: toRupees(Math.max(amount, 0)),
                credit: toRupees(Math.max(-amount, 0)),
            }))
        );
    }

    private fingerprint(date: string, branchId: string, lines: { accountId: string; supplierId: string | null; amount: number }[]) {
        return hash([date, branchId, lines.map((line) => [line.accountId, line.supplierId, line.amount])]);
    }

    /** Cancels an entry with its mirror image, on the same day when that is still open. */
    reverse(entry: Prisma.JournalEntryGetPayload<{ include: typeof withLines }>, reason: string, createdBy: string | null = null) {
        return this.add(
            {
                type: entry.type,
                sourceId: entry.sourceId,
                branchId: entry.branchId,
                date: dayToDate(this.openDay(dateToDay(entry.date))),
                memo: `${reason} #${entry.number}: ${entry.memo}`.slice(0, 500),
                reversesId: entry.id,
                createdBy,
            },
            entry.lines.map(({ accountId, supplierId, debit, credit }) => ({ accountId, supplierId, debit: credit, credit: debit }))
        );
    }

    /** Makes each source have exactly the entry it should have. */
    async settle(slots: Slot[]) {
        if (!slots.length) return;
        const live = await this.tx.journalEntry.findMany({
            where: {
                tenantId: this.tenantId,
                type: { in: [...new Set(slots.map((slot) => slot.type))] },
                sourceId: { in: [...new Set(slots.map((slot) => slot.sourceId))] },
                reversesId: null,
                reversedBy: { is: null },
            },
            include: withLines,
        });
        const current = new Map(live.map((entry) => [`${entry.type}:${entry.sourceId}`, entry]));
        for (const { type, sourceId, posting } of slots) {
            const entry = current.get(`${type}:${sourceId}`);
            const lines = posting && this.tidy(posting.lines);
            if (entry && lines && entry.fingerprint === this.fingerprint(posting!.date, posting!.branchId, lines)) continue;
            if (entry) this.reverse(entry, lines ? 'Corrected' : 'Cancelled', posting?.createdBy ?? null);
            if (lines) this.post(type, posting!, sourceId);
        }
    }

    private async save() {
        if (!this.entries.length) return;
        await this.tx.journalEntry.createMany({ data: this.entries });
        await this.tx.journalLine.createMany({ data: this.lines });
        await this.tx.accountingSettings.update({ where: { tenantId: this.tenantId }, data: { nextNumber: this.nextNumber } });
    }
}

// ---- What each kind of source should look like in the books ----

async function settleOrders(books: Books, ids: string[]) {
    const orders = await books.tx.order.findMany({
        where: { id: { in: ids }, tenantId: books.tenantId },
        select: {
            id: true, branchId: true, status: true, tokenNumber: true, customerName: true, subtotalAmount: true, totalAmount: true,
            createdAt: true, completedAt: true, completedBy: true, paidAt: true, paidBy: true, paymentMethod: true,
        },
    });
    const slots: Slot[] = [];
    for (const order of orders) {
        const { branchId } = order;
        const total = toPaisa(order.totalAmount);
        const name = `Order #${order.tokenNumber ?? order.id.slice(-6).toUpperCase()}${order.customerName ? `, ${order.customerName}` : ''}`;
        const servedOn = order.status === 'COMPLETED' ? businessDay(order.completedAt ?? order.createdAt) : null;
        const paidOn = order.status !== 'CANCELLED' && order.paidAt ? businessDay(order.paidAt) : null;
        // It is a sale once the food is served or the money is in, whichever comes first.
        const soldOn = [servedOn, paidOn].filter((day): day is string => Boolean(day)).sort()[0] ?? null;

        let sale: Posting | null = null;
        if (soldOn && soldOn >= books.startDay) {
            const vat = books.isVatDay(soldOn) ? vatInside(total) : 0;
            const net = total - vat;
            const subtotal = toPaisa(order.subtotalAmount);
            const gross = subtotal === total ? net : Math.max(net, books.isVatDay(soldOn) ? subtotal - vatInside(subtotal) : subtotal);
            sale = {
                date: soldOn, branchId, memo: name, createdBy: order.completedBy ?? order.paidBy,
                lines: [
                    { account: 'RECEIVABLE', amount: total },
                    { account: 'DISCOUNT', amount: gross - net },
                    { account: 'SALES', amount: -gross },
                    { account: 'VAT_OUT', amount: -vat },
                ],
            };
        } else if (soldOn && (!paidOn || paidOn >= books.startDay)) {
            // Sold before the books began but still unpaid then: an opening balance, not income.
            sale = {
                date: books.startDay, branchId, memo: `${name}, unpaid from before the books began`,
                lines: [{ account: 'RECEIVABLE', amount: total }, { account: 'OPENING', amount: -total }],
            };
        }
        slots.push({ type: 'SALE', sourceId: order.id, posting: sale });
        slots.push({
            type: 'PAYMENT',
            sourceId: order.id,
            posting: paidOn && paidOn >= books.startDay
                ? {
                      date: paidOn, branchId, memo: `Payment for ${name}`, createdBy: order.paidBy,
                      lines: [{ account: METHOD_ACCOUNT[order.paymentMethod], amount: total }, { account: 'RECEIVABLE', amount: -total }],
                  }
                : null,
        });
        // A customer who pays after all undoes the write-off.
        if (order.paidAt) slots.push({ type: 'WRITE_OFF', sourceId: order.id, posting: null });
    }
    await books.settle(slots);
}

async function settleExpenses(books: Books, ids: string[]) {
    const expenses = await books.tx.expense.findMany({ where: { id: { in: ids }, tenantId: books.tenantId } });
    const found = new Map(expenses.map((expense) => [expense.id, expense]));
    await books.settle(
        ids.map((sourceId): Slot => {
            const expense = found.get(sourceId);
            const date = expense && businessDay(expense.spentAt);
            if (!expense || !date || date < books.startDay) return { type: 'EXPENSE', sourceId, posting: null };
            const amount = toPaisa(expense.amount);
            const vat = books.isVatDay(date) ? toPaisa(expense.vatAmount) : 0;
            return {
                type: 'EXPENSE',
                sourceId,
                posting: {
                    date, branchId: expense.branchId, memo: `${expense.title}${expense.billNumber ? `, bill ${expense.billNumber}` : ''}`,
                    lines: [
                        { account: books.expenseAccount(expense.category), amount: amount - vat },
                        { account: 'VAT_IN', amount: vat },
                        { account: METHOD_ACCOUNT[expense.paymentMethod], amount: -amount },
                    ],
                },
            };
        })
    );
}

async function settlePurchases(books: Books, ids: string[]) {
    const purchases = await books.tx.purchase.findMany({
        where: { id: { in: ids }, tenantId: books.tenantId },
        include: { supplier: { select: { name: true, panNumber: true } }, inventoryItem: { select: { name: true } } },
    });
    const moves = await books.tx.stockMovement.groupBy({
        by: ['sourceId'],
        where: { tenantId: books.tenantId, source: 'PURCHASE', sourceId: { in: ids } },
        _sum: { value: true },
    });
    const stocked = new Map(moves.map((move) => [move.sourceId, toPaisa(move._sum.value ?? 0)]));
    await books.settle(
        purchases.map((purchase): Slot => {
            const date = purchase.status === 'RECEIVED' ? businessDay(purchase.receivedAt ?? purchase.updatedAt) : null;
            if (!date || date < books.startDay) return { type: 'PURCHASE', sourceId: purchase.id, posting: null };
            const goods = toPaisa(purchase.quantity.mul(purchase.unitCost));
            const vat = toPaisa(purchase.vatAmount);
            const claimable = books.isVatDay(date) ? vat : 0;
            const stock = stocked.get(purchase.id);
            const details = [purchase.supplier?.name, purchase.billNumber && `bill ${purchase.billNumber}`, purchase.supplier?.panNumber && `PAN ${purchase.supplier.panNumber}`];
            return {
                type: 'PURCHASE',
                sourceId: purchase.id,
                posting: {
                    date, branchId: purchase.branchId, memo: [purchase.inventoryItem.name, ...details].filter(Boolean).join(', '),
                    lines: [
                        // Received before stock values were tracked: treated as used up straight away.
                        { account: stock === undefined ? 'COGS' : 'STOCK', amount: stock ?? goods },
                        { account: 'STOCK_LOSS', amount: goods - (stock ?? goods) },
                        { account: 'VAT_IN', amount: claimable },
                        { account: 'COGS', amount: vat - claimable },
                        purchase.paymentMethod
                            ? { account: METHOD_ACCOUNT[purchase.paymentMethod], amount: -(goods + vat) }
                            : { account: 'PAYABLE', amount: -(goods + vat), supplierId: purchase.supplierId },
                    ],
                },
            };
        })
    );
}

/** Stock used by orders, and stock added, corrected or removed by hand. Purchases are settled above. */
async function settleStock(books: Books, ids: string[]) {
    const moves = await books.tx.stockMovement.findMany({ where: { id: { in: ids }, tenantId: books.tenantId } });
    const orderIds = [...new Set(moves.filter((move) => move.source === 'SALE' && move.sourceId).map((move) => move.sourceId as string))];
    const used = orderIds.length
        ? await books.tx.stockMovement.findMany({ where: { tenantId: books.tenantId, source: 'SALE', sourceId: { in: orderIds } }, orderBy: { createdAt: 'asc' } })
        : [];
    const byOrder = new Map<string, typeof used>();
    for (const move of used) byOrder.set(move.sourceId!, [...(byOrder.get(move.sourceId!) ?? []), move]);

    const slots: Slot[] = [...byOrder].map(([sourceId, rows]) => {
        const date = businessDay(rows[0].createdAt);
        const cost = -rows.reduce((sum, row) => sum + toPaisa(row.value), 0);
        const lines = [{ account: 'COGS', amount: cost }, { account: 'STOCK', amount: -cost }];
        const posting = { date, branchId: rows[0].branchId, memo: `Ingredients used: ${rows.map((row) => row.itemName).join(', ')}`, lines };
        return { type: 'COST', sourceId, posting: date < books.startDay ? null : posting };
    });
    for (const move of moves) {
        if (move.source === 'SALE' || move.source === 'PURCHASE') continue;
        const date = businessDay(move.createdAt);
        const value = toPaisa(move.value);
        const opening = move.source === 'OPENING';
        slots.push({
            type: 'STOCK',
            sourceId: move.id,
            posting: date < books.startDay
                ? null
                : {
                      date, branchId: move.branchId, memo: `${opening ? 'Stock already in hand' : 'Stock corrected'}: ${move.itemName}`,
                      lines: [{ account: 'STOCK', amount: value }, { account: opening ? 'OPENING' : 'STOCK_LOSS', amount: -value }],
                  },
        });
    }
    await books.settle(slots);
}

/** Stock on the shelves when the books begin is worked out from the movements before that day. */
async function settleOpeningStock(books: Books, branchIds: string[]) {
    const before = await books.tx.stockMovement.groupBy({
        by: ['branchId'],
        where: { tenantId: books.tenantId, createdAt: { lt: dayStart(books.startDay) } },
        _sum: { value: true },
    });
    const values = new Map(before.map((row) => [row.branchId, toPaisa(row._sum.value ?? 0)]));
    await books.settle(
        branchIds.map((branchId): Slot => {
            const value = values.get(branchId) ?? 0;
            return {
                type: 'OPENING_STOCK',
                sourceId: branchId,
                posting: { date: books.startDay, branchId, memo: 'Stock in hand when the books began', lines: [{ account: 'STOCK', amount: value }, { account: 'OPENING', amount: -value }] },
            };
        })
    );
}

// ---- Keeping up with the rest of the app ----

const SETTLERS = { order: settleOrders, purchase: settlePurchases, expense: settleExpenses, stock: settleStock, branch: settleOpeningStock };

interface Change {
    kind: keyof typeof SETTLERS;
    id: string;
    /** When it last changed. */
    stamp: string;
}

/** Changes this process has settled already, so looking back over the overlap costs nothing. */
const settled = new Map<string, Map<string, number>>();
const keyOf = ({ kind, id, stamp }: Change) => `${kind}:${id}:${stamp}`;

/** Brings a cafe's books up to date. `full` looks at everything again, for when the start date or VAT changes. */
export async function syncBooks(tenantId: string, full = false) {
    const settings = await prisma.accountingSettings.findUnique({ where: { tenantId } });
    if (!settings) return false;
    const startedAt = Date.now();
    const everything = full || !settings.syncedTo;
    const since = everything ? new Date(0) : new Date(settings.syncedTo!.getTime() - OVERLAP_MS);

    const changes = await prisma.$queryRaw<Change[]>`
        SELECT kind, id, stamp FROM (
            SELECT 1 AS step, 'order' AS kind, "id", "updatedAt"::text AS stamp, "createdAt" FROM "Order" WHERE "tenantId" = ${tenantId} AND "updatedAt" >= ${since}
            UNION ALL
            SELECT 2, 'purchase', "id", "updatedAt"::text, "createdAt" FROM "Purchase" WHERE "tenantId" = ${tenantId} AND "updatedAt" >= ${since}
            UNION ALL
            SELECT 3, 'expense', "id", "updatedAt"::text, "createdAt" FROM "Expense" WHERE "tenantId" = ${tenantId} AND "updatedAt" >= ${since}
            UNION ALL
            SELECT 4, 'expense', e."sourceId", 'deleted', e."createdAt" FROM "JournalEntry" e
            WHERE e."tenantId" = ${tenantId} AND e."type" = 'EXPENSE' AND e."reversesId" IS NULL
              AND NOT EXISTS (SELECT 1 FROM "Expense" x WHERE x."id" = e."sourceId")
              AND NOT EXISTS (SELECT 1 FROM "JournalEntry" r WHERE r."reversesId" = e."id")
            UNION ALL
            SELECT 5, 'stock', "id", '', "createdAt" FROM "StockMovement" WHERE "tenantId" = ${tenantId} AND "createdAt" >= ${since}
            UNION ALL
            SELECT 6, 'branch', "id", '', "createdAt" FROM "Branch" WHERE "tenantId" = ${tenantId} AND ${everything}
        ) AS changes ORDER BY step, "createdAt", id`;

    const done = (!everything && settled.get(tenantId)) || new Map<string, number>();
    const todo = changes.filter((change) => !done.has(keyOf(change)));
    for (let start = 0; start < todo.length; start += CHUNK) {
        const chunk = todo.slice(start, start + CHUNK);
        await Books.write(tenantId, async (books) => {
            for (const kind of new Set(chunk.map((change) => change.kind)))
                await SETTLERS[kind](books, chunk.filter((change) => change.kind === kind).map((change) => change.id));
        });
    }

    // Forget what has moved out of the overlap, so this never grows.
    const recent = new Map([...done].filter(([, at]) => startedAt - at < 2 * OVERLAP_MS));
    for (const change of changes) if (change.stamp !== 'deleted') recent.set(keyOf(change), done.get(keyOf(change)) ?? startedAt);
    if (!everything) settled.set(tenantId, recent);

    // Only when nobody asked for a full run in the meantime (that clears syncedTo).
    if (everything || todo.length || startedAt - settings.syncedTo!.getTime() > 60_000)
        await prisma.accountingSettings.updateMany({ where: { tenantId, syncedTo: settings.syncedTo }, data: { syncedTo: new Date(startedAt) } });
    return true;
}

/** Fire and forget after a sale, payment or expense. The next look at the books catches up on anything missed. */
export function syncBooksSoon(tenantId: string) {
    void syncBooks(tenantId).catch((error) => console.error('[books] could not post yet:', error instanceof Error ? error.message : error));
}
