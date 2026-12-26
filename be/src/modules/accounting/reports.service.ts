import { AccountType, Prisma } from '@prisma/client';
import prisma from '../../config/database';
import { AccountingError, addDays, BookScope, businessDay, DAY_MS, dateToDay, dayToDate, today, toPaisa, toRupees, VAT_PERCENT } from './accounting.common';

export interface ReportScope extends BookScope {
    /** One branch, or undefined for all the person may see. */
    branchId?: string;
}

interface Balance {
    id: string;
    code: string;
    name: string;
    type: AccountType;
    systemKey: string | null;
    isMoney: boolean;
    isActive: boolean;
    costOfSales: boolean;
    category: string | null;
    debit: number;
    credit: number;
}

/** Entry types grouped into the lines of a cash flow statement. */
const CASH_FLOW: Record<string, [section: 'operating' | 'investing' | 'financing', label: string]> = {
    PAYMENT: ['operating', 'Received from customers'],
    PURCHASE: ['operating', 'Paid for stock on delivery'],
    SUPPLIER_PAYMENT: ['operating', 'Paid to suppliers'],
    EXPENSE: ['operating', 'Running costs paid'],
    OTHER_INCOME: ['operating', 'Other income'],
    VAT_PAYMENT: ['operating', 'VAT paid'],
    TRANSFER: ['operating', 'Bank and wallet fees'],
    CASH_COUNT: ['operating', 'Cash short or over'],
    MANUAL: ['operating', 'Manual entries'],
    EQUIPMENT: ['investing', 'Equipment bought'],
    OWNER_IN: ['financing', 'Put in by owner'],
    OWNER_OUT: ['financing', 'Taken out by owner'],
    LOAN_IN: ['financing', 'Loans received'],
    LOAN_OUT: ['financing', 'Loan repayments and interest'],
    OPENING: ['financing', 'Opening balances'],
};

const AGES = ['current', 'over30', 'over60', 'over90'] as const;
type Aging = Record<(typeof AGES)[number], number>;
const ageOf = (day: string): keyof Aging => {
    const days = (dayToDate(today()).getTime() - dayToDate(day).getTime()) / DAY_MS;
    return days > 90 ? 'over90' : days > 60 ? 'over60' : days > 30 ? 'over30' : 'current';
};
const noAging = (): Aging => ({ current: 0, over30: 0, over60: 0, over90: 0 });
const agingToRupees = (aging: Aging): Aging => Object.fromEntries(AGES.map((age) => [age, toRupees(aging[age])])) as unknown as Aging;

/** Income, liabilities and equity grow with credits; show them as positive numbers. */
const natural = (row: Pick<Balance, 'type' | 'debit' | 'credit'>) =>
    row.type === 'ASSET' || row.type === 'EXPENSE' ? row.debit - row.credit : row.credit - row.debit;

export class ReportsService {
    /** Every query on the ledger goes through here, so none can forget the cafe or the branch. */
    private static where(scope: ReportScope) {
        const { tenantId, branchId, allowedBranchIds } = scope;
        if (branchId && allowedBranchIds && !allowedBranchIds.includes(branchId)) throw new AccountingError('Forbidden: Not your branch', 403);
        const branches = branchId ? [branchId] : allowedBranchIds;
        if (!branches) return Prisma.sql`e."tenantId" = ${tenantId}`;
        if (!branches.length) return Prisma.sql`FALSE`;
        return Prisma.sql`e."tenantId" = ${tenantId} AND e."branchId" IN (${Prisma.join(branches)})`;
    }
    private static orderWhere({ tenantId, branchId, allowedBranchIds }: ReportScope) {
        return { tenantId, ...(branchId ? { branchId } : allowedBranchIds ? { branchId: { in: allowedBranchIds } } : {}) };
    }
    private static between(from?: string, to?: string) {
        return Prisma.sql`${from ? Prisma.sql`AND e."date" >= ${from}::date` : Prisma.empty} ${to ? Prisma.sql`AND e."date" <= ${to}::date` : Prisma.empty}`;
    }

    /** What moved on each account in a period, in paisa. */
    static async balances(scope: ReportScope, from?: string, to?: string): Promise<Balance[]> {
        const accounts = await prisma.account.findMany({ where: { tenantId: scope.tenantId }, orderBy: { code: 'asc' } });
        const sums = await prisma.$queryRaw<{ id: string; debit: Prisma.Decimal; credit: Prisma.Decimal }[]>`
            SELECT l."accountId" AS id, SUM(l."debit") AS debit, SUM(l."credit") AS credit
            FROM "JournalLine" l JOIN "JournalEntry" e ON e."id" = l."entryId"
            WHERE ${this.where(scope)} ${this.between(from, to)}
            GROUP BY l."accountId"`;
        const byId = new Map(sums.map((row) => [row.id, row]));
        return accounts.map(({ id, code, name, type, systemKey, isMoney, isActive, costOfSales, category }) => ({
            id, code, name, type, systemKey, isMoney, isActive, costOfSales, category,
            debit: toPaisa(byId.get(id)?.debit ?? 0),
            credit: toPaisa(byId.get(id)?.credit ?? 0),
        }));
    }

    private static async settings(tenantId: string) {
        const settings = await prisma.accountingSettings.findUnique({ where: { tenantId } });
        if (!settings) throw new AccountingError('Set up accounting first', 409);
        return settings;
    }

    /** First day of the financial year that contains `day`. */
    static async yearStart(tenantId: string, day: string) {
        const { fiscalMonth, fiscalDay } = await this.settings(tenantId);
        const suffix = `-${String(fiscalMonth).padStart(2, '0')}-${String(fiscalDay).padStart(2, '0')}`;
        const year = Number(day.slice(0, 4));
        const thisYear = `${year}${suffix}`;
        return day >= thisYear ? thisYear : `${year - 1}${suffix}`;
    }

    private static line = (row: Balance) => ({ id: row.id, code: row.code, name: row.name, amount: toRupees(natural(row)) });

    static async accounts(scope: ReportScope) {
        return (await this.balances(scope)).map(({ debit, credit, ...account }) => ({ ...account, balance: toRupees(natural({ ...account, debit, credit })) }));
    }

    static async trialBalance(scope: ReportScope, from: string, to: string) {
        const before = await this.balances(scope, undefined, addDays(from, -1));
        const during = await this.balances(scope, from, to);
        const rows = during
            .map((row, index) => {
                const opening = before[index].debit - before[index].credit;
                return { id: row.id, code: row.code, name: row.name, opening, debit: row.debit, credit: row.credit, closing: opening + row.debit - row.credit };
            })
            .filter((row) => row.opening || row.debit || row.credit);
        const sum = (pick: (row: (typeof rows)[number]) => number) => toRupees(rows.reduce((total, row) => total + pick(row), 0));
        return {
            rows: rows.map((row) => ({ ...row, opening: toRupees(row.opening), debit: toRupees(row.debit), credit: toRupees(row.credit), closing: toRupees(row.closing) })),
            totals: {
                debit: sum((row) => row.debit), credit: sum((row) => row.credit),
                closingDebit: sum((row) => Math.max(row.closing, 0)), closingCredit: sum((row) => Math.max(-row.closing, 0)),
            },
        };
    }

    private static profitOf(rows: Balance[]) {
        const pick = (match: (row: Balance) => boolean) => rows.filter((row) => match(row) && row.debit !== row.credit);
        const total = (list: Balance[]) => list.reduce((sum, row) => sum + natural(row), 0);
        const isSales = (row: Balance) => row.type === 'INCOME' && ['SALES', 'DISCOUNT'].includes(row.systemKey ?? '');
        const sales = pick(isSales);
        const otherIncome = pick((row) => row.type === 'INCOME' && !isSales(row));
        const costs = pick((row) => row.type === 'EXPENSE' && row.costOfSales);
        const expenses = pick((row) => row.type === 'EXPENSE' && !row.costOfSales);
        const grossProfit = total(sales) - total(costs);
        return {
            sales: sales.map(this.line), costs: costs.map(this.line), otherIncome: otherIncome.map(this.line), expenses: expenses.map(this.line),
            netSales: toRupees(total(sales)), costOfSales: toRupees(total(costs)), grossProfit: toRupees(grossProfit),
            totalOtherIncome: toRupees(total(otherIncome)), totalExpenses: toRupees(total(expenses)),
            netProfit: toRupees(grossProfit + total(otherIncome) - total(expenses)),
        };
    }

    static async profitAndLoss(scope: ReportScope, from: string, to: string) {
        const days = (dayToDate(to).getTime() - dayToDate(from).getTime()) / DAY_MS + 1;
        const previousFrom = addDays(from, -days);
        const previousTo = addDays(from, -1);
        return {
            current: this.profitOf(await this.balances(scope, from, to)),
            previous: { from: previousFrom, to: previousTo, ...this.profitOf(await this.balances(scope, previousFrom, previousTo)) },
        };
    }

    static async balanceSheet(scope: ReportScope, asOf: string) {
        const yearStart = await this.yearStart(scope.tenantId, asOf);
        const rows = await this.balances(scope, undefined, asOf);
        const thisYear = await this.balances(scope, yearStart, asOf);
        const section = (type: AccountType) => rows.filter((row) => row.type === type && row.debit !== row.credit);
        const total = (list: Balance[]) => list.reduce((sum, row) => sum + natural(row), 0);
        const profit = (list: Balance[]) => list.filter((row) => row.type === 'INCOME' || row.type === 'EXPENSE').reduce((sum, row) => sum + row.credit - row.debit, 0);
        const [assets, liabilities, equity] = [section('ASSET'), section('LIABILITY'), section('EQUITY')];
        const yearProfit = profit(thisYear);
        const earlierProfit = profit(rows) - yearProfit;
        const totalEquity = total(equity) + earlierProfit + yearProfit;
        return {
            yearStart,
            assets: assets.map(this.line), liabilities: liabilities.map(this.line), equity: equity.map(this.line),
            earlierProfit: toRupees(earlierProfit), yearProfit: toRupees(yearProfit),
            totalAssets: toRupees(total(assets)), totalLiabilities: toRupees(total(liabilities)), totalEquity: toRupees(totalEquity),
            balanced: total(assets) === total(liabilities) + totalEquity,
        };
    }

    static async cashFlow(scope: ReportScope, from: string, to: string) {
        const cash = (rows: Balance[]) => rows.filter((row) => row.isMoney).reduce((sum, row) => sum + row.debit - row.credit, 0);
        const opening = cash(await this.balances(scope, undefined, addDays(from, -1)));
        const groups = await prisma.$queryRaw<{ type: string; amount: Prisma.Decimal }[]>`
            SELECT e."type", SUM(l."debit" - l."credit") AS amount
            FROM "JournalLine" l JOIN "JournalEntry" e ON e."id" = l."entryId" JOIN "Account" a ON a."id" = l."accountId"
            WHERE ${this.where(scope)} ${this.between(from, to)} AND a."isMoney"
            GROUP BY e."type"`;
        const sections = { operating: [], investing: [], financing: [] } as Record<string, { label: string; amount: number }[]>;
        let change = 0;
        for (const group of groups) {
            const amount = toPaisa(group.amount);
            if (!amount) continue;
            change += amount;
            const [section, label] = CASH_FLOW[group.type] ?? ['operating', 'Other'];
            sections[section].push({ label, amount: toRupees(amount) });
        }
        for (const rows of Object.values(sections)) rows.sort((a, b) => b.amount - a.amount);
        return { opening: toRupees(opening), ...sections, change: toRupees(change), closing: toRupees(opening + change) };
    }

    /** Sales and purchase books for the VAT return. */
    static async vat(scope: ReportScope, from: string, to: string) {
        const entries = await prisma.$queryRaw<{ id: string; number: number; date: Date; memo: string; type: string; output: Prisma.Decimal; input: Prisma.Decimal; sales: Prisma.Decimal }[]>`
            SELECT e."id", e."number", e."date", e."memo", e."type",
                SUM(CASE WHEN a."systemKey" = 'VAT_OUT' THEN l."credit" - l."debit" ELSE 0 END) AS output,
                SUM(CASE WHEN a."systemKey" = 'VAT_IN' THEN l."debit" - l."credit" ELSE 0 END) AS input,
                SUM(CASE WHEN a."systemKey" IN ('SALES', 'DISCOUNT') THEN l."credit" - l."debit" ELSE 0 END) AS sales
            FROM "JournalLine" l JOIN "JournalEntry" e ON e."id" = l."entryId" JOIN "Account" a ON a."id" = l."accountId"
            WHERE ${this.where(scope)} ${this.between(from, to)} AND e."type" NOT IN ('VAT_PAYMENT', 'OPENING')
            GROUP BY e."id" HAVING bool_or(a."systemKey" IN ('VAT_OUT', 'VAT_IN'))
            ORDER BY e."date", e."number"`;
        const row = (entry: (typeof entries)[number], vat: number, taxable: number) => ({
            id: entry.id, number: entry.number, date: dateToDay(entry.date), memo: entry.memo, taxable: toRupees(taxable), vat: toRupees(vat),
        });
        const beforeVat = (vat: number) => Math.round((vat * 100) / VAT_PERCENT);
        const sales = entries.filter((entry) => toPaisa(entry.output)).map((entry) => {
            const vat = toPaisa(entry.output);
            return row(entry, vat, entry.type === 'SALE' ? toPaisa(entry.sales) : beforeVat(vat));
        });
        const purchases = entries.filter((entry) => toPaisa(entry.input)).map((entry) => row(entry, toPaisa(entry.input), beforeVat(toPaisa(entry.input))));
        const sum = (rows: { vat: number; taxable: number }[], key: 'vat' | 'taxable') => rows.reduce((total, entry) => total + toPaisa(entry[key]), 0);
        const { panNumber, vatFrom } = await this.settings(scope.tenantId);
        return {
            panNumber, vatFrom: vatFrom && dateToDay(vatFrom), sales, purchases,
            totals: {
                sales: toRupees(sum(sales, 'taxable')), output: toRupees(sum(sales, 'vat')),
                purchases: toRupees(sum(purchases, 'taxable')), input: toRupees(sum(purchases, 'vat')),
                due: toRupees(sum(sales, 'vat') - sum(purchases, 'vat')),
            },
        };
    }

    static async ledger(scope: ReportScope, accountId: string, from: string, to: string) {
        const account = await prisma.account.findFirst({ where: { id: accountId, tenantId: scope.tenantId }, select: { id: true, code: true, name: true, type: true } });
        if (!account) throw new AccountingError('Account not found', 404);
        const LIMIT = 1000;
        const net = async (a?: string, b?: string) => {
            const row = (await this.balances(scope, a, b)).find((entry) => entry.id === accountId)!;
            return natural(row);
        };
        const opening = await net(undefined, addDays(from, -1));
        const closing = opening + (await net(from, to));
        const rows = await prisma.$queryRaw<{ id: string; number: number; date: Date; memo: string; type: string; debit: Prisma.Decimal; credit: Prisma.Decimal }[]>`
            SELECT e."id", e."number", e."date", e."memo", e."type", SUM(l."debit") AS debit, SUM(l."credit") AS credit
            FROM "JournalLine" l JOIN "JournalEntry" e ON e."id" = l."entryId"
            WHERE ${this.where(scope)} ${this.between(from, to)} AND l."accountId" = ${accountId}
            GROUP BY e."id" ORDER BY e."date", e."number" LIMIT ${LIMIT + 1}`;
        let balance = opening;
        return {
            account, opening: toRupees(opening), closing: toRupees(closing), truncated: rows.length > LIMIT,
            rows: rows.slice(0, LIMIT).map((row) => {
                const [debit, credit] = [toPaisa(row.debit), toPaisa(row.credit)];
                balance += natural({ type: account.type, debit, credit });
                return { id: row.id, number: row.number, date: dateToDay(row.date), memo: row.memo, type: row.type, debit: toRupees(debit), credit: toRupees(credit), balance: toRupees(balance) };
            }),
        };
    }

    static async journal(scope: ReportScope, filters: { from?: string; to?: string; type?: string; search?: string; page: number }) {
        this.where(scope); // refuses a branch that is not theirs
        const PAGE = 50;
        const number = Number(filters.search?.replace(/^#/, ''));
        const where: Prisma.JournalEntryWhereInput = {
            ...this.orderWhere(scope),
            ...((filters.from || filters.to) && { date: { ...(filters.from && { gte: dayToDate(filters.from) }), ...(filters.to && { lte: dayToDate(filters.to) }) } }),
            ...(filters.type && { type: filters.type }),
            ...(filters.search && {
                OR: [{ memo: { contains: filters.search, mode: 'insensitive' } }, ...(Number.isInteger(number) && number > 0 && number < 2 ** 31 ? [{ number }] : [])],
            }),
        };
        const total = await prisma.journalEntry.count({ where });
        const entries = await prisma.journalEntry.findMany({
            where,
            include: {
                branch: { select: { name: true } },
                reverses: { select: { number: true } },
                reversedBy: { select: { number: true } },
                lines: { include: { account: { select: { code: true, name: true } }, supplier: { select: { name: true } } } },
            },
            orderBy: [{ date: 'desc' }, { number: 'desc' }],
            skip: (filters.page - 1) * PAGE,
            take: PAGE,
        });
        const people = await prisma.user.findMany({
            where: { tenantId: scope.tenantId, id: { in: [...new Set(entries.map((entry) => entry.createdBy).filter((id): id is string => Boolean(id)))] } },
            select: { id: true, name: true },
        });
        const names = new Map(people.map((person) => [person.id, person.name]));
        return {
            total,
            pages: Math.max(Math.ceil(total / PAGE), 1),
            entries: entries.map((entry) => ({
                id: entry.id, number: entry.number, date: dateToDay(entry.date), type: entry.type, memo: entry.memo, branch: entry.branch.name,
                createdAt: entry.createdAt, createdBy: names.get(entry.createdBy ?? '') ?? null,
                reverses: entry.reverses?.number ?? null, reversedBy: entry.reversedBy?.number ?? null,
                lines: entry.lines
                    .map((line) => ({ id: line.id, account: line.account.name, code: line.account.code, supplier: line.supplier?.name ?? null, debit: Number(line.debit), credit: Number(line.credit) }))
                    .sort((a, b) => b.debit - a.debit || a.code.localeCompare(b.code)),
            })),
        };
    }

    static async receivables(scope: ReportScope) {
        this.where(scope);
        const orders = await prisma.order.findMany({
            where: { ...this.orderWhere(scope), status: 'COMPLETED', paidAt: null, totalAmount: { gt: 0 } },
            select: { id: true, tokenNumber: true, customerName: true, customerPhone: true, totalAmount: true, completedAt: true, createdAt: true, branch: { select: { name: true } } },
            orderBy: { completedAt: 'asc' },
        });
        const writtenOff = await prisma.journalEntry.findMany({
            where: { ...this.orderWhere(scope), type: 'WRITE_OFF', reversesId: null, reversedBy: { is: null } },
            select: { sourceId: true },
        });
        const gone = new Set(writtenOff.map((entry) => entry.sourceId));
        const aging = noAging();
        const rows = orders.filter((order) => !gone.has(order.id)).map((order) => {
            const date = businessDay(order.completedAt ?? order.createdAt);
            aging[ageOf(date)] += toPaisa(order.totalAmount);
            return { id: order.id, tokenNumber: order.tokenNumber, customerName: order.customerName, customerPhone: order.customerPhone, amount: Number(order.totalAmount), date, branch: order.branch.name };
        });
        return { rows, aging: agingToRupees(aging), total: toRupees(AGES.reduce((sum, age) => sum + aging[age], 0)) };
    }

    /** What each supplier is owed. Payments settle the oldest bills first. */
    static async payables(scope: ReportScope) {
        const lines = await prisma.$queryRaw<{ supplierId: string | null; name: string | null; branchId: string; date: Date; debit: Prisma.Decimal; credit: Prisma.Decimal }[]>`
            SELECT l."supplierId", s."name", e."branchId", e."date", SUM(l."debit") AS debit, SUM(l."credit") AS credit
            FROM "JournalLine" l JOIN "JournalEntry" e ON e."id" = l."entryId" JOIN "Account" a ON a."id" = l."accountId"
            LEFT JOIN "Supplier" s ON s."id" = l."supplierId"
            WHERE ${this.where(scope)} AND a."systemKey" = 'PAYABLE'
            GROUP BY l."supplierId", s."name", e."branchId", e."date" ORDER BY e."date"`;
        const suppliers = new Map<string, { supplierId: string | null; branchId: string; name: string; billed: number; paid: number; bills: { date: string; amount: number }[] }>();
        for (const line of lines) {
            const key = `${line.supplierId ?? ''}|${line.branchId}`;
            const row = suppliers.get(key) ?? { supplierId: line.supplierId, branchId: line.branchId, name: line.name ?? 'No supplier named', billed: 0, paid: 0, bills: [] };
            row.billed += toPaisa(line.credit);
            row.paid += toPaisa(line.debit);
            if (toPaisa(line.credit)) row.bills.push({ date: dateToDay(line.date), amount: toPaisa(line.credit) });
            suppliers.set(key, row);
        }
        const totals = noAging();
        const rows = [...suppliers.values()].filter((row) => row.billed !== row.paid).map(({ bills, ...row }) => {
            const aging = noAging();
            let paid = row.paid;
            for (const bill of bills) {
                const settled = Math.min(paid, bill.amount);
                paid -= settled;
                aging[ageOf(bill.date)] += bill.amount - settled;
            }
            aging.current -= paid; // paid more than was billed: an advance
            for (const age of AGES) totals[age] += aging[age];
            return { ...row, id: `${row.supplierId ?? 'none'}-${row.branchId}`, billed: toRupees(row.billed), paid: toRupees(row.paid), owed: toRupees(row.billed - row.paid), aging: agingToRupees(aging) };
        });
        return { rows: rows.sort((a, b) => b.owed - a.owed), aging: agingToRupees(totals), total: toRupees(AGES.reduce((sum, age) => sum + totals[age], 0)) };
    }

    static async counts(scope: ReportScope) {
        this.where(scope);
        const rows = await prisma.cashCount.findMany({
            where: this.orderWhere(scope),
            include: { account: { select: { name: true } }, branch: { select: { name: true } } },
            orderBy: { createdAt: 'desc' },
            take: 50,
        });
        const people = await prisma.user.findMany({ where: { tenantId: scope.tenantId, id: { in: rows.map((row) => row.createdBy ?? '') } }, select: { id: true, name: true } });
        return rows.map((row) => ({
            id: row.id, createdAt: row.createdAt, account: row.account.name, branch: row.branch.name, note: row.note,
            expected: Number(row.expected), counted: Number(row.counted), difference: toRupees(toPaisa(row.counted) - toPaisa(row.expected)),
            createdBy: people.find((person) => person.id === row.createdBy)?.name ?? null,
        }));
    }

    static async overview(scope: ReportScope) {
        const day = today();
        const monthStart = `${day.slice(0, 7)}-01`;
        const all = await this.balances(scope);
        const byKey = (key: string) => {
            const row = all.find((entry) => entry.systemKey === key)!;
            return natural(row);
        };
        const first = new Date(dayToDate(monthStart));
        first.setUTCMonth(first.getUTCMonth() - 5);
        const months = await prisma.$queryRaw<{ month: string; income: Prisma.Decimal; costs: Prisma.Decimal }[]>`
            SELECT to_char(e."date", 'YYYY-MM') AS month,
                SUM(CASE WHEN a."type" = 'INCOME' THEN l."credit" - l."debit" ELSE 0 END) AS income,
                SUM(CASE WHEN a."type" = 'EXPENSE' THEN l."debit" - l."credit" ELSE 0 END) AS costs
            FROM "JournalLine" l JOIN "JournalEntry" e ON e."id" = l."entryId" JOIN "Account" a ON a."id" = l."accountId"
            WHERE ${this.where(scope)} ${this.between(dateToDay(first), day)} AND a."type" IN ('INCOME', 'EXPENSE')
            GROUP BY 1`;
        const trend = Array.from({ length: 6 }, (_, index) => {
            const date = new Date(first);
            date.setUTCMonth(date.getUTCMonth() + index);
            const month = dateToDay(date).slice(0, 7);
            const row = months.find((entry) => entry.month === month);
            const [income, costs] = [toPaisa(row?.income ?? 0), toPaisa(row?.costs ?? 0)];
            return { month, income: toRupees(income), costs: toRupees(costs), profit: toRupees(income - costs) };
        });

        // Two independent checks that the books agree with the rest of the app.
        const stock = await prisma.$queryRaw<{ value: Prisma.Decimal | null }[]>`
            SELECT SUM(ROUND(e."quantity" * e."unitCost", 2)) AS value FROM "InventoryItem" e WHERE ${this.where(scope)}`;
        const debits = all.reduce((sum, row) => sum + row.debit, 0);
        const credits = all.reduce((sum, row) => sum + row.credit, 0);
        const { total: receivable } = await this.receivables(scope);
        return {
            money: all.filter((row) => row.isMoney && (row.isActive || row.debit !== row.credit)).map(this.line),
            month: this.profitOf(await this.balances(scope, monthStart, day)),
            receivable: toRupees(byKey('RECEIVABLE')), payable: toRupees(byKey('PAYABLE')), stock: toRupees(byKey('STOCK')),
            vatDue: toRupees(byKey('VAT_OUT') - byKey('VAT_IN')),
            trend,
            checks: {
                balanced: debits === credits,
                stockMatches: byKey('STOCK') === toPaisa(stock[0]?.value ?? 0),
                customersMatch: byKey('RECEIVABLE') === toPaisa(receivable),
            },
        };
    }
}
