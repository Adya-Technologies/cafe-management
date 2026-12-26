import apiClient from './api-client';

export type AccountType = 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';

export interface BooksSettings {
    ready: true;
    today: string;
    startDate: string;
    vatFrom: string | null;
    panNumber: string | null;
    fiscalMonth: number;
    fiscalDay: number;
    lockedThrough: string | null;
}
export interface NoBooks {
    ready: false;
    today: string;
    firstOrderAt: string | null;
}

export interface SettingsInput {
    startDate: string;
    vatFrom: string | null;
    panNumber: string;
    fiscalMonth: number;
    fiscalDay: number;
}

export interface Account {
    id: string;
    code: string;
    name: string;
    type: AccountType;
    systemKey: string | null;
    category: string | null;
    isMoney: boolean;
    isActive: boolean;
    balance: number;
}

export interface ReportLine {
    id: string;
    code: string;
    name: string;
    amount: number;
}

export interface Profit {
    sales: ReportLine[];
    costs: ReportLine[];
    otherIncome: ReportLine[];
    expenses: ReportLine[];
    netSales: number;
    costOfSales: number;
    grossProfit: number;
    totalOtherIncome: number;
    totalExpenses: number;
    netProfit: number;
}

export interface Overview {
    money: ReportLine[];
    month: Profit;
    receivable: number;
    payable: number;
    stock: number;
    vatDue: number;
    trend: { month: string; income: number; costs: number; profit: number }[];
    checks: { balanced: boolean; stockMatches: boolean; customersMatch: boolean };
}

export interface BalanceSheet {
    yearStart: string;
    assets: ReportLine[];
    liabilities: ReportLine[];
    equity: ReportLine[];
    earlierProfit: number;
    yearProfit: number;
    totalAssets: number;
    totalLiabilities: number;
    totalEquity: number;
    balanced: boolean;
}

type FlowLine = { label: string; amount: number };
export interface CashFlow {
    opening: number;
    operating: FlowLine[];
    investing: FlowLine[];
    financing: FlowLine[];
    change: number;
    closing: number;
}

export interface TrialBalance {
    rows: { id: string; code: string; name: string; opening: number; debit: number; credit: number; closing: number }[];
    totals: { debit: number; credit: number; closingDebit: number; closingCredit: number };
}

export interface VatRow {
    id: string;
    number: number;
    date: string;
    memo: string;
    taxable: number;
    vat: number;
}
export interface VatReport {
    panNumber: string | null;
    vatFrom: string | null;
    sales: VatRow[];
    purchases: VatRow[];
    totals: { sales: number; output: number; purchases: number; input: number; due: number };
}

export interface Ledger {
    account: { id: string; code: string; name: string; type: AccountType };
    opening: number;
    closing: number;
    truncated: boolean;
    rows: { id: string; number: number; date: string; memo: string; type: string; debit: number; credit: number; balance: number }[];
}

export interface JournalEntry {
    id: string;
    number: number;
    date: string;
    type: string;
    memo: string;
    branch: string;
    createdAt: string;
    createdBy: string | null;
    reverses: number | null;
    reversedBy: number | null;
    lines: { id: string; account: string; code: string; supplier: string | null; debit: number; credit: number }[];
}

export type Aging = Record<'current' | 'over30' | 'over60' | 'over90', number>;
export interface Receivables {
    rows: { id: string; tokenNumber: number | null; customerName: string | null; customerPhone: string | null; amount: number; date: string; branch: string }[];
    aging: Aging;
    total: number;
}
export interface Payables {
    rows: { id: string; supplierId: string | null; branchId: string; name: string; billed: number; paid: number; owed: number; aging: Aging }[];
    aging: Aging;
    total: number;
}

export interface CashCount {
    id: string;
    createdAt: string;
    account: string;
    branch: string;
    note: string | null;
    expected: number;
    counted: number;
    difference: number;
    createdBy: string | null;
}

export type MoneyKind =
    | 'SUPPLIER_PAYMENT' | 'TRANSFER' | 'OWNER_IN' | 'OWNER_OUT' | 'OTHER_INCOME' | 'EQUIPMENT' | 'LOAN_IN' | 'LOAN_OUT' | 'VAT_PAYMENT';

export interface OpeningBalance {
    accountId: string;
    supplierId: string | null;
    amount: number;
}

type Params = Record<string, string | number | undefined>;
const get = async <T>(path: string, params: Params = {}) => (await apiClient.get<T>(`/accounting${path}`, { params })).data;
const post = async <T>(path: string, body: object = {}) => (await apiClient.post<T>(`/accounting${path}`, body)).data;
const put = async <T>(path: string, body: object) => (await apiClient.put<T>(`/accounting${path}`, body)).data;

/** Leave `branchId` out for all branches. */
export const accountingService = {
    settings: () => get<BooksSettings | NoBooks>('/settings'),
    setup: (data: SettingsInput) => post<BooksSettings>('/setup', data),
    updateSettings: (data: SettingsInput) => put<BooksSettings>('/settings', data),
    lock: (lockedThrough: string | null) => put<BooksSettings>('/lock', { lockedThrough }),

    overview: (branchId?: string) => get<Overview>('/overview', { branchId }),
    accounts: (branchId?: string) => get<Account[]>('/accounts', { branchId }),
    createAccount: (data: { code: string; name: string; type: AccountType; isMoney: boolean }) => post<Account>('/accounts', data),
    updateAccount: (id: string, data: { name?: string; isActive?: boolean }) => put<Account>(`/accounts/${id}`, data),
    ledger: (id: string, from: string, to: string, branchId?: string) => get<Ledger>(`/accounts/${id}/ledger`, { from, to, branchId }),
    expenseCategories: () => get<{ category: string; name: string }[]>('/expense-categories'),

    openingBalances: (branchId: string) => get<OpeningBalance[]>('/opening-balances', { branchId }),
    setOpeningBalances: (branchId: string, balances: OpeningBalance[]) => put<OpeningBalance[]>('/opening-balances', { branchId, balances }),

    journal: (params: { from?: string; to?: string; type?: string; search?: string; page: number; branchId?: string }) =>
        get<{ total: number; pages: number; entries: JournalEntry[] }>('/journal', params),
    createJournal: (data: { branchId: string; date: string; memo: string; lines: { accountId: string; supplierId?: string; debit: string; credit: string }[] }) =>
        post<{ id: string }>('/journal', data),
    reverse: (id: string) => post<{ id: string }>(`/journal/${id}/reverse`),

    recordMoney: (data: { kind: MoneyKind; branchId: string; date: string; amount: string; accountId: string; toAccountId?: string; supplierId?: string; extra?: string; note?: string }) =>
        post<{ id: string }>('/money', data),
    counts: (branchId?: string) => get<CashCount[]>('/counts', { branchId }),
    countMoney: (data: { branchId: string; accountId: string; counted: string; note: string }) =>
        post<{ expected: number; counted: number; difference: number }>('/counts', data),

    receivables: (branchId?: string) => get<Receivables>('/receivables', { branchId }),
    writeOff: (orderId: string) => post<{ id: string }>(`/receivables/${orderId}/write-off`),
    payables: (branchId?: string) => get<Payables>('/payables', { branchId }),

    profitAndLoss: (from: string, to: string, branchId?: string) =>
        get<{ current: Profit; previous: Profit & { from: string; to: string } }>('/reports/profit-loss', { from, to, branchId }),
    balanceSheet: (to: string, branchId?: string) => get<BalanceSheet>('/reports/balance-sheet', { to, branchId }),
    cashFlow: (from: string, to: string, branchId?: string) => get<CashFlow>('/reports/cash-flow', { from, to, branchId }),
    trialBalance: (from: string, to: string, branchId?: string) => get<TrialBalance>('/reports/trial-balance', { from, to, branchId }),
    vat: (from: string, to: string, branchId?: string) => get<VatReport>('/reports/vat', { from, to, branchId }),
};
