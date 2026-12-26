import { Account, Prisma } from '@prisma/client';
import prisma from '../../config/database';
import {
    AccountingError, APP_ONLY_ACCOUNTS, BookScope, businessDay, dateToDay, dayToDate, parseAmount, parseDay, parseText, STANDARD_ACCOUNTS, today, toPaisa, toRupees, vatInside,
} from './accounting.common';
import { Books, PostLine, syncBooks } from './posting';

type Body = Record<string, unknown>;

const id = (raw: unknown) => (typeof raw === 'string' ? raw : '');

/** Money movements people record by name, without having to know debits and credits. */
const MONEY_KINDS = {
    SUPPLIER_PAYMENT: 'Paid supplier',
    TRANSFER: 'Moved money',
    OWNER_IN: 'Owner put money in',
    OWNER_OUT: 'Owner took money out',
    OTHER_INCOME: 'Other income',
    EQUIPMENT: 'Bought equipment',
    LOAN_IN: 'Loan received',
    LOAN_OUT: 'Loan repayment',
    VAT_PAYMENT: 'VAT paid to tax office',
} as const;
type MoneyKind = keyof typeof MONEY_KINDS;
const MONEY_IN: MoneyKind[] = ['OWNER_IN', 'OTHER_INCOME', 'LOAN_IN'];

/** Entries made by hand, which can be reversed by hand. The rest follow their order, purchase or expense. */
const REVERSIBLE = [...Object.keys(MONEY_KINDS), 'MANUAL', 'CASH_COUNT', 'WRITE_OFF'];

export class AccountingService {
    /** Checks that a branch belongs to this cafe and that this person may use it. */
    static async branch(scope: BookScope, raw: unknown) {
        const branchId = id(raw);
        if (!branchId) throw new AccountingError('Select a branch first');
        if (scope.allowedBranchIds && !scope.allowedBranchIds.includes(branchId)) throw new AccountingError('Forbidden: Not your branch', 403);
        const branch = await prisma.branch.findFirst({ where: { id: branchId, tenantId: scope.tenantId }, select: { id: true } });
        if (!branch) throw new AccountingError('Branch not found', 404);
        return branch.id;
    }

    /** What to print on a customer's bill about tax, or null when there is nothing to say. */
    static async billTax(order: { tenantId: string; totalAmount: Prisma.Decimal; completedAt: Date | null; paidAt: Date | null }) {
        const settings = await prisma.accountingSettings.findUnique({ where: { tenantId: order.tenantId } });
        if (!settings?.panNumber) return null;
        const moments = [order.completedAt, order.paidAt].filter((moment): moment is Date => Boolean(moment)).map((moment) => businessDay(moment));
        const soldOn = moments.sort()[0] ?? today();
        const hasVat = settings.vatFrom && soldOn >= dateToDay(settings.vatFrom);
        return { panNumber: settings.panNumber, vat: hasVat ? toRupees(vatInside(toPaisa(order.totalAmount))) : null };
    }

    // ---- Setup and settings ----

    static async settings(scope: BookScope) {
        const row = await prisma.accountingSettings.findUnique({ where: { tenantId: scope.tenantId } });
        if (!row) {
            const first = await prisma.order.aggregate({ where: { tenantId: scope.tenantId }, _min: { createdAt: true } });
            return { ready: false as const, today: today(), firstOrderAt: first._min.createdAt };
        }
        return {
            ready: true as const,
            today: today(),
            startDate: dateToDay(row.startDate),
            vatFrom: row.vatFrom && dateToDay(row.vatFrom),
            panNumber: row.panNumber,
            fiscalMonth: row.fiscalMonth,
            fiscalDay: row.fiscalDay,
            lockedThrough: row.lockedThrough && dateToDay(row.lockedThrough),
        };
    }

    private static details(body: Body) {
        const panNumber = parseText(body.panNumber, 'PAN/VAT number', { max: 20 });
        if (panNumber && !/^\d{9}$/.test(panNumber)) throw new AccountingError('A PAN/VAT number has 9 digits');
        const vatFrom = body.vatFrom ? parseDay(body.vatFrom, 'VAT date') : null;
        if (vatFrom && !panNumber) throw new AccountingError('Enter your PAN/VAT number');
        const fiscalMonth = Number(body.fiscalMonth ?? 7);
        const fiscalDay = Number(body.fiscalDay ?? 17);
        if (!Number.isInteger(fiscalMonth) || fiscalMonth < 1 || fiscalMonth > 12 || !Number.isInteger(fiscalDay) || fiscalDay < 1 || fiscalDay > 28)
            throw new AccountingError('The financial year start is not valid');
        return { panNumber: panNumber || null, vatFrom: vatFrom && dayToDate(vatFrom), fiscalMonth, fiscalDay };
    }

    static async setup(scope: BookScope, body: Body) {
        const { tenantId } = scope;
        const startDate = parseDay(body.startDate, 'Start date');
        if (startDate > today()) throw new AccountingError('The start date cannot be in the future');
        const details = this.details(body);
        try {
            await prisma.$transaction([
                prisma.accountingSettings.create({ data: { tenantId, startDate: dayToDate(startDate), ...details } }),
                prisma.account.createMany({ data: STANDARD_ACCOUNTS.map((account) => ({ ...account, tenantId })) }),
            ]);
        } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
                throw new AccountingError('Accounting is already set up', 409);
            throw error;
        }
        await syncBooks(tenantId, true);
        return this.settings(scope);
    }

    static async updateSettings(scope: BookScope, body: Body) {
        const details = this.details(body);
        const startDate = parseDay(body.startDate, 'Start date');
        const changed = await Books.write(scope.tenantId, async (books) => {
            const oldVat = books.settings.vatFrom && dateToDay(books.settings.vatFrom);
            const newVat = details.vatFrom && dateToDay(details.vatFrom);
            const { lockedThrough, startDay } = books;
            if (startDate > startDay) throw new AccountingError('The start date can only be moved earlier');
            const repost = startDate !== startDay || oldVat !== newVat;
            if (repost && lockedThrough) {
                const vatTouchesClosed = oldVat !== newVat && [oldVat, newVat].some((day) => day && day <= lockedThrough);
                if (startDate !== startDay || vatTouchesClosed)
                    throw new AccountingError(`The books are closed up to ${lockedThrough}. Reopen them before changing this`);
            }
            await books.tx.accountingSettings.update({
                where: { tenantId: scope.tenantId },
                data: { ...details, startDate: dayToDate(startDate), ...(repost && { syncedTo: null }) },
            });
            return repost;
        });
        if (changed) await syncBooks(scope.tenantId, true);
        return this.settings(scope);
    }

    /** Closes the books up to a day, or reopens them with null. */
    static async lock(scope: BookScope, body: Body) {
        const day = body.lockedThrough ? parseDay(body.lockedThrough, 'Closing date') : null;
        if (day && day >= today()) throw new AccountingError('Choose a day before today');
        await syncBooks(scope.tenantId);
        await Books.write(scope.tenantId, async (books) => {
            if (day && day < books.startDay) throw new AccountingError(`Your books start on ${books.startDay}`);
            await books.tx.accountingSettings.update({ where: { tenantId: scope.tenantId }, data: { lockedThrough: day && dayToDate(day) } });
        });
        return this.settings(scope);
    }

    // ---- Chart of accounts ----

    static async createAccount(scope: BookScope, body: Body) {
        const name = parseText(body.name, 'Name', { required: true, max: 80 });
        const code = parseText(body.code, 'Code', { required: true, max: 10 });
        if (!/^\d{3,10}$/.test(code)) throw new AccountingError('The code must be 3 to 10 digits');
        const type = String(body.type) as Account['type'];
        if (!['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'].includes(type)) throw new AccountingError('Choose the kind of account');
        const same = await prisma.account.findFirst({
            where: { tenantId: scope.tenantId, OR: [{ code }, { name: { equals: name, mode: 'insensitive' } }, { category: name }] },
        });
        if (same) throw new AccountingError(same.code === code ? `Code ${code} is already used by ${same.name}` : `There is already an account called ${same.name}`, 409);
        return prisma.account.create({
            data: {
                tenantId: scope.tenantId, code, name, type,
                isMoney: type === 'ASSET' && body.isMoney === true,
                // New expense accounts can be picked on the Expenses page straight away.
                category: type === 'EXPENSE' ? name : null,
            },
        });
    }

    static async updateAccount(scope: BookScope, accountId: string, body: Body) {
        const account = await prisma.account.findFirst({ where: { id: accountId, tenantId: scope.tenantId } });
        if (!account) throw new AccountingError('Account not found', 404);
        const data: Prisma.AccountUpdateInput = {};
        if (body.name !== undefined) {
            data.name = parseText(body.name, 'Name', { required: true, max: 80 });
            const same = await prisma.account.findFirst({
                where: { tenantId: scope.tenantId, id: { not: accountId }, name: { equals: data.name, mode: 'insensitive' } },
            });
            if (same) throw new AccountingError(`There is already an account called ${same.name}`, 409);
        }
        if (body.isActive !== undefined) {
            if (typeof body.isActive !== 'boolean') throw new AccountingError('Active must be true or false');
            if (!body.isActive) {
                if (account.systemKey) throw new AccountingError('The app posts to this account, so it cannot be hidden');
                const sum = await prisma.journalLine.aggregate({ where: { accountId, tenantId: scope.tenantId }, _sum: { debit: true, credit: true } });
                if (!new Prisma.Decimal(sum._sum.debit ?? 0).equals(sum._sum.credit ?? 0))
                    throw new AccountingError('This account still has a balance. Move it to another account first');
            }
            data.isActive = body.isActive;
        }
        return prisma.account.update({ where: { id: accountId }, data });
    }

    static async expenseCategories(scope: BookScope) {
        return prisma.account.findMany({
            where: { tenantId: scope.tenantId, category: { not: null }, isActive: true },
            select: { category: true, name: true },
            orderBy: { code: 'asc' },
        });
    }

    // ---- Entries ----

    private static moneyAccount(books: Books, raw: unknown, label: string) {
        if (!id(raw)) throw new AccountingError(`Choose ${label}`);
        const account = books.account(id(raw));
        if (!account.isMoney || !account.isActive) throw new AccountingError(`${account.name} is not a cash, bank or wallet account`);
        return account;
    }

    private static async supplier(books: Books, raw: unknown, branchId: string) {
        const supplier = await books.tx.supplier.findFirst({ where: { id: id(raw), tenantId: books.tenantId, branchId } });
        if (!supplier) throw new AccountingError('Supplier not found in this branch', 404);
        return supplier;
    }

    static async recordMoney(scope: BookScope, body: Body) {
        const kind = String(body.kind) as MoneyKind;
        if (!Object.prototype.hasOwnProperty.call(MONEY_KINDS, kind)) throw new AccountingError('Choose what happened');
        const branchId = await this.branch(scope, body.branchId);
        const date = parseDay(body.date);
        const amount = parseAmount(body.amount);
        const extra = body.extra ? parseAmount(body.extra, kind === 'TRANSFER' ? 'Fee' : 'Interest', { zero: true }) : 0;
        if (extra && !['TRANSFER', 'LOAN_OUT'].includes(kind)) throw new AccountingError('This cannot have a fee or interest');
        if (extra > amount) throw new AccountingError(kind === 'TRANSFER' ? 'The fee is more than the amount' : 'The interest is more than the amount');
        const note = parseText(body.note, 'Note');

        const entryId = await Books.write(scope.tenantId, async (books) => {
            books.assertOpen(date);
            const money = this.moneyAccount(books, body.accountId, MONEY_IN.includes(kind) ? 'where the money went' : 'where the money came from');
            let memo: string = MONEY_KINDS[kind];
            const out = (account: string, supplierId?: string): PostLine[] => [{ account, amount, supplierId }, { account: money.id, amount: -amount }];
            const into = (account: string): PostLine[] => [{ account: money.id, amount }, { account, amount: -amount }];
            let lines: PostLine[];
            switch (kind) {
                case 'SUPPLIER_PAYMENT': {
                    const supplier = body.supplierId ? await this.supplier(books, body.supplierId, branchId) : null;
                    memo = supplier ? `Paid ${supplier.name}` : 'Paid for purchases without a supplier';
                    lines = out('PAYABLE', supplier?.id);
                    break;
                }
                case 'TRANSFER': {
                    const target = this.moneyAccount(books, body.toAccountId, 'where the money went');
                    if (target.id === money.id) throw new AccountingError('Choose two different accounts');
                    memo = `${money.name} to ${target.name}`;
                    lines = [{ account: target.id, amount: amount - extra }, { account: 'FEES', amount: extra }, { account: money.id, amount: -amount }];
                    break;
                }
                case 'LOAN_OUT':
                    lines = [{ account: 'LOAN', amount: amount - extra }, { account: 'INTEREST', amount: extra }, { account: money.id, amount: -amount }];
                    break;
                case 'OWNER_IN': lines = into('CAPITAL'); break;
                case 'OWNER_OUT': lines = out('DRAWINGS'); break;
                case 'OTHER_INCOME': lines = into('OTHER_INCOME'); break;
                case 'EQUIPMENT': lines = out('EQUIPMENT'); break;
                case 'LOAN_IN': lines = into('LOAN'); break;
                case 'VAT_PAYMENT': lines = out('VAT_OUT'); break;
            }
            return books.post(kind, { date, branchId, lines, memo: note ? `${memo}: ${note}` : memo, createdBy: scope.userId });
        });
        return { id: entryId };
    }

    static async createJournal(scope: BookScope, body: Body) {
        const branchId = await this.branch(scope, body.branchId);
        const date = parseDay(body.date);
        const memo = parseText(body.memo, 'Description', { required: true });
        if (!Array.isArray(body.lines) || body.lines.length < 2 || body.lines.length > 50) throw new AccountingError('Add at least two lines');
        const rows = body.lines.map((line: Body) => {
            const debit = parseAmount(line?.debit || 0, 'Debit', { zero: true });
            const credit = parseAmount(line?.credit || 0, 'Credit', { zero: true });
            if (Boolean(debit) === Boolean(credit)) throw new AccountingError('Each line needs either a debit or a credit');
            return { accountId: id(line.accountId), supplierId: id(line.supplierId) || null, amount: debit - credit };
        });
        const difference = rows.reduce((sum, row) => sum + row.amount, 0);
        if (difference) throw new AccountingError(`Debits and credits differ by Rs. ${toRupees(Math.abs(difference))}`);

        const entryId = await Books.write(scope.tenantId, async (books) => {
            books.assertOpen(date);
            const lines: PostLine[] = [];
            for (const row of rows) {
                const account = books.account(row.accountId);
                if (!account.isActive) throw new AccountingError(`${account.name} is hidden`);
                if (account.systemKey && APP_ONLY_ACCOUNTS.includes(account.systemKey))
                    throw new AccountingError(`${account.name} follows your orders and stock, so it cannot be changed by hand`);
                if (row.supplierId && account.systemKey !== 'PAYABLE') throw new AccountingError('Only lines on "We owe suppliers" can name a supplier');
                if (row.supplierId) await this.supplier(books, row.supplierId, branchId);
                lines.push({ account: account.id, amount: row.amount, supplierId: row.supplierId });
            }
            return books.post('MANUAL', { date, branchId, memo, lines, createdBy: scope.userId });
        });
        return { id: entryId };
    }

    static async reverse(scope: BookScope, entryId: string) {
        return Books.write(scope.tenantId, async (books) => {
            const entry = await books.tx.journalEntry.findFirst({
                where: { id: entryId, tenantId: scope.tenantId },
                include: { lines: true, reversedBy: { select: { id: true } } },
            });
            if (!entry) throw new AccountingError('Entry not found', 404);
            if (entry.reversesId || entry.reversedBy) throw new AccountingError('This entry is already reversed', 409);
            if (!REVERSIBLE.includes(entry.type))
                throw new AccountingError('This entry follows an order, purchase, expense or stock item. Correct it there and the books will follow');
            return { id: books.reverse(entry, 'Reversed', scope.userId) };
        });
    }

    // ---- Counting the money ----

    static async countMoney(scope: BookScope, body: Body) {
        const branchId = await this.branch(scope, body.branchId);
        const counted = parseAmount(body.counted, 'Counted amount', { zero: true });
        const note = parseText(body.note, 'Note');
        await syncBooks(scope.tenantId);
        return Books.write(scope.tenantId, async (books) => {
            const account = this.moneyAccount(books, body.accountId, 'what you counted');
            const sum = await books.tx.journalLine.aggregate({
                where: { tenantId: scope.tenantId, accountId: account.id, entry: { branchId } },
                _sum: { debit: true, credit: true },
            });
            const expected = toPaisa(sum._sum.debit ?? 0) - toPaisa(sum._sum.credit ?? 0);
            const difference = counted - expected;
            await books.tx.cashCount.create({
                data: {
                    tenantId: scope.tenantId, branchId, accountId: account.id, date: dayToDate(today()),
                    expected: toRupees(expected), counted: toRupees(counted), note: note || null, createdBy: scope.userId,
                },
            });
            if (difference)
                books.post('CASH_COUNT', {
                    date: today(), branchId, createdBy: scope.userId,
                    memo: `${account.name} counted, ${difference > 0 ? 'more' : 'less'} than expected${note ? `: ${note}` : ''}`,
                    lines: [{ account: account.id, amount: difference }, { account: 'CASH_DIFFERENCE', amount: -difference }],
                });
            return { expected: toRupees(expected), counted: toRupees(counted), difference: toRupees(difference) };
        });
    }

    // ---- Opening balances ----

    static async openingBalances(scope: BookScope, rawBranch: unknown) {
        const branchId = await this.branch(scope, rawBranch);
        const entry = await prisma.journalEntry.findFirst({
            where: { tenantId: scope.tenantId, type: 'OPENING', sourceId: branchId, reversesId: null, reversedBy: { is: null } },
            include: { lines: { include: { account: { select: { type: true, systemKey: true } } } } },
        });
        return (entry?.lines ?? [])
            .filter((line) => line.account.systemKey !== 'OPENING')
            .map((line) => {
                const debit = toPaisa(line.debit) - toPaisa(line.credit);
                return { accountId: line.accountId, supplierId: line.supplierId, amount: toRupees(line.account.type === 'ASSET' ? debit : -debit) };
            });
    }

    static async setOpeningBalances(scope: BookScope, body: Body) {
        const branchId = await this.branch(scope, body.branchId);
        if (!Array.isArray(body.balances) || body.balances.length > 300) throw new AccountingError('Balances must be a list');
        const rows = body.balances.map((row: Body) => ({
            accountId: id(row?.accountId),
            supplierId: id(row?.supplierId) || null,
            amount: parseAmount(row?.amount || 0, 'Balance', { zero: true, negative: true }),
        }));
        await Books.write(scope.tenantId, async (books) => {
            if (books.lockedThrough) throw new AccountingError(`The books are closed up to ${books.lockedThrough}. Reopen them before changing opening balances`);
            const lines: PostLine[] = [];
            for (const row of rows) {
                const account = books.account(row.accountId);
                if (!['ASSET', 'LIABILITY', 'EQUITY'].includes(account.type) || APP_ONLY_ACCOUNTS.includes(account.systemKey ?? '') || account.systemKey === 'OPENING')
                    throw new AccountingError(`${account.name} cannot have an opening balance here`);
                if (row.supplierId) {
                    if (account.systemKey !== 'PAYABLE') throw new AccountingError('Only what you owe suppliers can name a supplier');
                    await this.supplier(books, row.supplierId, branchId);
                }
                const amount = account.type === 'ASSET' ? row.amount : -row.amount;
                lines.push({ account: account.id, amount, supplierId: row.supplierId }, { account: 'OPENING', amount: -amount });
            }
            await books.settle([
                { type: 'OPENING', sourceId: branchId, posting: { date: books.startDay, branchId, memo: 'Opening balances', lines, createdBy: scope.userId } },
            ]);
        });
        return this.openingBalances(scope, branchId);
    }

    // ---- Bills that will never be paid ----

    static async writeOff(scope: BookScope, orderId: string) {
        await syncBooks(scope.tenantId);
        return Books.write(scope.tenantId, async (books) => {
            const order = await books.tx.order.findFirst({
                where: {
                    id: orderId, tenantId: scope.tenantId, status: 'COMPLETED', paidAt: null,
                    ...(scope.allowedBranchIds && { branchId: { in: scope.allowedBranchIds } }),
                },
            });
            if (!order) throw new AccountingError('This order is not waiting for payment', 404);
            const done = await books.tx.journalEntry.findFirst({
                where: { tenantId: scope.tenantId, type: 'WRITE_OFF', sourceId: orderId, reversesId: null, reversedBy: { is: null } },
            });
            if (done) throw new AccountingError('This order is already written off', 409);
            const amount = toPaisa(order.totalAmount);
            return {
                id: books.post(
                    'WRITE_OFF',
                    {
                        date: today(), branchId: order.branchId, createdBy: scope.userId,
                        memo: `Never paid: order #${order.tokenNumber ?? order.id.slice(-6).toUpperCase()}${order.customerName ? `, ${order.customerName}` : ''}`,
                        lines: [{ account: 'BAD_DEBT', amount }, { account: 'RECEIVABLE', amount: -amount }],
                    },
                    orderId
                ),
            };
        });
    }
}
