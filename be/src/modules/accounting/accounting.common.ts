import { createHash } from 'crypto';
import { AccountType, PaymentMethod, Prisma } from '@prisma/client';

/** Thrown for anything the user can fix; the router turns `status` into the HTTP response. */
export class AccountingError extends Error {
    constructor(message: string, public status = 400) {
        super(message);
    }
}

export interface BookScope {
    tenantId: string;
    userId: string;
    /** undefined = every branch of the cafe; otherwise only these. */
    allowedBranchIds?: string[];
}

export const VAT_PERCENT = 13;

// ---- Money: whole paisa everywhere, so nothing is ever lost to rounding ----

export const toPaisa = (value: Prisma.Decimal.Value) =>
    new Prisma.Decimal(value).mul(100).toDecimalPlaces(0, Prisma.Decimal.ROUND_HALF_UP).toNumber();
export const toRupees = (paisa: number) => Math.round(paisa) / 100;
/** The VAT inside an amount that already includes it. */
export const vatInside = (paisa: number) => Math.round((paisa * VAT_PERCENT) / (100 + VAT_PERCENT));

// ---- Dates: the books use the calendar day in Nepal, written 'YYYY-MM-DD' ----

const NEPAL_OFFSET_MS = 345 * 60_000;
export const DAY_MS = 86_400_000;

export const businessDay = (moment: Date) => new Date(moment.getTime() + NEPAL_OFFSET_MS).toISOString().slice(0, 10);
export const today = () => businessDay(new Date());
/** The day as stored in a DATE column. */
export const dayToDate = (day: string) => new Date(`${day}T00:00:00.000Z`);
export const dateToDay = (date: Date) => date.toISOString().slice(0, 10);
export const addDays = (day: string, days: number) => dateToDay(new Date(dayToDate(day).getTime() + days * DAY_MS));
/** The moment a Nepal day begins. */
export const dayStart = (day: string) => new Date(dayToDate(day).getTime() - NEPAL_OFFSET_MS);

export const parseDay = (raw: unknown, label = 'Date'): string => {
    if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new AccountingError(`${label} is not a valid date`);
    const date = dayToDate(raw);
    if (Number.isNaN(date.getTime()) || dateToDay(date) !== raw) throw new AccountingError(`${label} is not a valid date`);
    return raw;
};

const MAX_RUPEES = 9_999_999_999;
export const parseAmount = (raw: unknown, label = 'Amount', { zero = false, negative = false } = {}): number => {
    const value = typeof raw === 'number' || (typeof raw === 'string' && raw.trim()) ? Number(raw) : NaN;
    if (!Number.isFinite(value) || Math.abs(value) > MAX_RUPEES) throw new AccountingError(`${label} must be a number`);
    const paisa = toPaisa(value);
    if (Math.abs(paisa - value * 100) > 0.01) throw new AccountingError(`${label} can have at most 2 decimals`);
    if (paisa < 0 && !negative) throw new AccountingError(`${label} cannot be negative`);
    if (paisa === 0 && !zero) throw new AccountingError(`${label} must be more than zero`);
    return paisa;
};

export const parseText = (raw: unknown, label: string, { required = false, max = 200 } = {}): string => {
    if (raw !== undefined && raw !== null && typeof raw !== 'string') throw new AccountingError(`${label} must be text`);
    const value = (raw ?? '').trim();
    if (required && !value) throw new AccountingError(`${label} is required`);
    if (value.length > max) throw new AccountingError(`${label} is too long`);
    return value;
};

// ---- Chart of accounts every cafe starts with ----

interface AccountSeed {
    code: string;
    name: string;
    type: AccountType;
    systemKey?: string;
    category?: string;
    isMoney?: boolean;
    costOfSales?: boolean;
}

const money = (code: string, name: string, systemKey: string): AccountSeed => ({ code, name, type: 'ASSET', systemKey, isMoney: true });
const expense = (code: string, category: string, name = category): AccountSeed => ({ code, name, type: 'EXPENSE', category });

export const STANDARD_ACCOUNTS: AccountSeed[] = [
    money('1000', 'Cash in hand', 'CASH'),
    money('1010', 'Bank account', 'BANK'),
    money('1020', 'eSewa', 'ESEWA'),
    money('1030', 'Khalti', 'KHALTI'),
    money('1040', 'Fonepay', 'FONEPAY'),
    money('1050', 'Card payments', 'CARD'),
    money('1060', 'UPI', 'UPI'),
    { code: '1100', name: 'Customers owe us', type: 'ASSET', systemKey: 'RECEIVABLE' },
    { code: '1200', name: 'Stock', type: 'ASSET', systemKey: 'STOCK' },
    { code: '1300', name: 'VAT paid on purchases', type: 'ASSET', systemKey: 'VAT_IN' },
    { code: '1400', name: 'Deposits and advances', type: 'ASSET' },
    { code: '1500', name: 'Equipment and furniture', type: 'ASSET', systemKey: 'EQUIPMENT' },
    { code: '1590', name: 'Depreciation to date', type: 'ASSET' },
    { code: '2000', name: 'We owe suppliers', type: 'LIABILITY', systemKey: 'PAYABLE' },
    { code: '2100', name: 'VAT collected on sales', type: 'LIABILITY', systemKey: 'VAT_OUT' },
    { code: '2200', name: 'Salaries to pay', type: 'LIABILITY' },
    { code: '2210', name: 'TDS to pay', type: 'LIABILITY' },
    { code: '2300', name: 'Loans', type: 'LIABILITY', systemKey: 'LOAN' },
    { code: '3000', name: "Owner's capital", type: 'EQUITY', systemKey: 'CAPITAL' },
    { code: '3100', name: 'Taken out by owner', type: 'EQUITY', systemKey: 'DRAWINGS' },
    { code: '3200', name: 'Opening balances', type: 'EQUITY', systemKey: 'OPENING' },
    { code: '4000', name: 'Food and drink sales', type: 'INCOME', systemKey: 'SALES' },
    { code: '4010', name: 'Discounts given', type: 'INCOME', systemKey: 'DISCOUNT' },
    { code: '4100', name: 'Other income', type: 'INCOME', systemKey: 'OTHER_INCOME' },
    { code: '5000', name: 'Cost of food and drinks sold', type: 'EXPENSE', systemKey: 'COGS', costOfSales: true },
    { code: '5100', name: 'Stock losses and corrections', type: 'EXPENSE', systemKey: 'STOCK_LOSS', costOfSales: true },
    expense('6000', 'Rent'),
    expense('6010', 'Salaries'),
    expense('6020', 'Utilities'),
    expense('6030', 'Supplies'),
    expense('6040', 'Maintenance'),
    expense('6050', 'Marketing'),
    expense('6060', 'Transport'),
    { ...expense('6090', 'Other', 'Other expenses'), systemKey: 'OTHER_EXPENSE' },
    { code: '6100', name: 'Bank and wallet fees', type: 'EXPENSE', systemKey: 'FEES' },
    { code: '6110', name: 'Loan interest', type: 'EXPENSE', systemKey: 'INTEREST' },
    { code: '6120', name: 'Depreciation', type: 'EXPENSE' },
    { code: '6130', name: 'Unpaid bills written off', type: 'EXPENSE', systemKey: 'BAD_DEBT' },
    { code: '6140', name: 'Cash short or over', type: 'EXPENSE', systemKey: 'CASH_DIFFERENCE' },
];

/** Kept in step by the app itself, so a hand-written entry would break the link to orders or stock. */
export const APP_ONLY_ACCOUNTS = ['RECEIVABLE', 'STOCK'];

export const METHOD_ACCOUNT: Record<PaymentMethod, string> = {
    CASH_PAYMENT: 'CASH',
    ESEWA: 'ESEWA',
    KHALTI: 'KHALTI',
    FONEPAY: 'FONEPAY',
    CREDIT_CARD: 'CARD',
    DEBIT_CARD: 'CARD',
    UPI: 'UPI',
};

export const hash = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('base64url').slice(0, 32);
