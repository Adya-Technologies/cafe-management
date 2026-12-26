import type { BooksSettings } from '@/lib/api/accounting-service';

const formatter = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Accounting style: always two decimals, and brackets for amounts below zero. */
export const amount = (value: number) => (value < 0 ? `(${formatter.format(-value)})` : formatter.format(value));
/** The same, but blank for zero, for debit and credit columns. */
export const side = (value: number) => (value ? amount(value) : '');

// Days are plain 'YYYY-MM-DD' text; noon UTC keeps the date the same in every time zone.
const toDate = (day: string) => new Date(`${day}T12:00:00Z`);
const toDay = (date: Date) => date.toISOString().slice(0, 10);
export const dayLabel = (day: string) => toDate(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
export const monthLabel = (month: string) => toDate(`${month}-01`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
export const shiftDay = (day: string, days: number) => toDay(new Date(toDate(day).getTime() + days * 86_400_000));

export interface Period {
    from: string;
    to: string;
}

const monthStart = (day: string) => `${day.slice(0, 7)}-01`;

export const PERIODS = [
    { value: 'month', label: 'This month' },
    { value: 'lastMonth', label: 'Last month' },
    { value: 'quarter', label: 'Last 3 months' },
    { value: 'year', label: 'This financial year' },
    { value: 'lastYear', label: 'Last financial year' },
    { value: 'all', label: 'Since the books began' },
];

export const periodFor = (preset: string, { today, fiscalMonth, fiscalDay, startDate }: BooksSettings): Period => {
    const suffix = `-${String(fiscalMonth).padStart(2, '0')}-${String(fiscalDay).padStart(2, '0')}`;
    const year = Number(today.slice(0, 4));
    const startYear = today >= `${year}${suffix}` ? year : year - 1;
    switch (preset) {
        case 'lastMonth': {
            const to = shiftDay(monthStart(today), -1);
            return { from: monthStart(to), to };
        }
        case 'quarter':
            return { from: monthStart(shiftDay(monthStart(shiftDay(monthStart(today), -1)), -1)), to: today };
        case 'year':
            return { from: `${startYear}${suffix}`, to: today };
        case 'lastYear':
            return { from: `${startYear - 1}${suffix}`, to: shiftDay(`${startYear}${suffix}`, -1) };
        case 'all':
            return { from: startDate, to: today };
        default:
            return { from: monthStart(today), to: today };
    }
};

/** Labels for where an entry came from. */
export const ENTRY_TYPES: Record<string, string> = {
    SALE: 'Sale',
    PAYMENT: 'Customer payment',
    COST: 'Stock used',
    PURCHASE: 'Purchase',
    EXPENSE: 'Expense',
    STOCK: 'Stock change',
    SUPPLIER_PAYMENT: 'Supplier payment',
    TRANSFER: 'Transfer',
    OWNER_IN: 'Owner put in',
    OWNER_OUT: 'Owner took out',
    OTHER_INCOME: 'Other income',
    EQUIPMENT: 'Equipment',
    LOAN_IN: 'Loan received',
    LOAN_OUT: 'Loan repayment',
    VAT_PAYMENT: 'VAT payment',
    CASH_COUNT: 'Cash count',
    WRITE_OFF: 'Written off',
    MANUAL: 'Manual entry',
    OPENING: 'Opening balance',
    OPENING_STOCK: 'Opening stock',
};

/** Entries that can be reversed directly; the others follow their order, purchase or expense. */
export const isReversible = (type: string) =>
    !['SALE', 'PAYMENT', 'COST', 'PURCHASE', 'EXPENSE', 'STOCK', 'OPENING', 'OPENING_STOCK'].includes(type);

export function downloadCsv(name: string, rows: (string | number | null | undefined)[][]) {
    const cell = (value: string | number | null | undefined) => {
        let text = String(value ?? '');
        // A spreadsheet would run text such as "=1+1" as a formula.
        if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
        return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
    };
    // The leading mark makes Excel read Nepali text correctly.
    const blob = new Blob(['\ufeff', rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name}.csv`;
    link.click();
    URL.revokeObjectURL(url);
}
