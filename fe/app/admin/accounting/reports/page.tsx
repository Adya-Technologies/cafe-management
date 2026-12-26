'use client';

import Link from 'next/link';
import { Fragment, ReactNode, useState } from 'react';
import { Amount, BranchToggle, Notice, PeriodPicker, startPeriod } from '@/components/accounting/ui';
import LoadState from '@/components/operations/LoadState';
import { PageHeader } from '@/components/operations/ui';
import Button from '@/components/ui/Button';
import { accountingService, BalanceSheet, CashFlow, Profit, TrialBalance, VatReport } from '@/lib/api/accounting-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useBooks } from '@/lib/store/books-store';
import { useAuthStore } from '@/lib/store/auth-store';
import { dayLabel, downloadCsv } from '@/lib/utils/books';
import { cn } from '@/lib/utils/cn';

/** One line of any report, so the screen, the printout and the download always say the same. */
interface Row {
    label: string;
    values?: (number | null)[];
    kind?: 'heading' | 'total' | 'grand';
    accountId?: string;
    /** Extra text columns before the numbers. */
    texts?: string[];
}
interface Sheet {
    title: string;
    columns: string[];
    textColumns?: string[];
    rows: Row[];
    note?: ReactNode;
}

const heading = (label: string): Row => ({ label, kind: 'heading' });

const profitSheet = ({ current, previous }: { current: Profit; previous: Profit & { from: string; to: string } }): Sheet => {
    const lines = (key: 'sales' | 'costs' | 'otherIncome' | 'expenses'): Row[] => {
        const all = new Map([...current[key], ...previous[key]].sort((a, b) => a.code.localeCompare(b.code)).map((line) => [line.id, line]));
        return [...all.values()].map(({ id, name }) => ({
            label: name, accountId: id,
            values: [current, previous].map((side) => side[key].find((line) => line.id === id)?.amount ?? 0),
        }));
    };
    const total = (label: string, key: 'netSales' | 'costOfSales' | 'grossProfit' | 'totalOtherIncome' | 'totalExpenses' | 'netProfit', kind: Row['kind'] = 'total'): Row => ({ label, kind, values: [current[key], previous[key]] });
    const other = lines('otherIncome');
    return {
        title: 'Profit and loss',
        columns: ['This period', `${dayLabel(previous.from)} to ${dayLabel(previous.to)}`],
        rows: [
            heading('Sales'), ...lines('sales'), total('Net sales', 'netSales'),
            heading('Cost of what was sold'), ...lines('costs'), total('Total cost of sales', 'costOfSales'),
            total('Gross profit', 'grossProfit', 'grand'),
            ...(other.length ? [heading('Other income'), ...other, total('Total other income', 'totalOtherIncome')] : []),
            heading('Running costs'), ...lines('expenses'), total('Total running costs', 'totalExpenses'),
            total('Net profit', 'netProfit', 'grand'),
        ],
        note: 'Cost of sales uses your recipes. A dish without a recipe shows no cost, which makes profit look higher than it is.',
    };
};

const balanceSheet = (data: BalanceSheet, to: string): Sheet => {
    const lines = (rows: BalanceSheet['assets']): Row[] => rows.map((row) => ({ label: row.name, accountId: row.id, values: [row.amount] }));
    return {
        title: 'Balance sheet',
        columns: [dayLabel(to)],
        rows: [
            heading('What the cafe has'), ...lines(data.assets), { label: 'Total assets', kind: 'grand', values: [data.totalAssets] },
            heading('What the cafe owes'), ...lines(data.liabilities), { label: 'Total liabilities', kind: 'total', values: [data.totalLiabilities] },
            heading("Owner's share"), ...lines(data.equity),
            { label: 'Profit from earlier years', values: [data.earlierProfit] },
            { label: `Profit since ${dayLabel(data.yearStart)}`, values: [data.yearProfit] },
            { label: "Total owner's share", kind: 'total', values: [data.totalEquity] },
            { label: "Total liabilities and owner's share", kind: 'grand', values: [Math.round((data.totalLiabilities + data.totalEquity) * 100) / 100] },
        ],
        note: data.balanced ? undefined : 'The two sides are not equal. Please contact support.',
    };
};

const cashFlowSheet = (data: CashFlow): Sheet => {
    const section = (title: string, rows: CashFlow['operating']): Row[] => rows.length
        ? [heading(title), ...rows.map((row) => ({ label: row.label, values: [row.amount] })), { label: `Total: ${title.toLowerCase()}`, kind: 'total', values: [Math.round(rows.reduce((sum, row) => sum + row.amount, 0) * 100) / 100] }]
        : [];
    return {
        title: 'Cash flow',
        columns: ['Amount'],
        rows: [
            { label: 'Money at the start', kind: 'total', values: [data.opening] },
            ...section('Running the cafe', data.operating), ...section('Equipment', data.investing), ...section('Owner and loans', data.financing),
            { label: 'Change', kind: 'total', values: [data.change] },
            { label: 'Money at the end', kind: 'grand', values: [data.closing] },
        ],
    };
};

const trialSheet = (data: TrialBalance): Sheet => ({
    title: 'Trial balance',
    textColumns: ['Code'],
    columns: ['Opening', 'Debit', 'Credit', 'Closing debit', 'Closing credit'],
    rows: [
        ...data.rows.map((row) => ({ label: row.name, texts: [row.code], accountId: row.id, values: [row.opening, row.debit, row.credit, row.closing > 0 ? row.closing : null, row.closing < 0 ? -row.closing : null] })),
        { label: 'Total', texts: [''], kind: 'grand', values: [null, data.totals.debit, data.totals.credit, data.totals.closingDebit, data.totals.closingCredit] },
    ],
});

const vatSheet = (data: VatReport): Sheet => {
    const rows = (list: VatReport['sales']): Row[] => list.map((row) => ({ label: row.memo, texts: [dayLabel(row.date), `#${row.number}`], values: [row.taxable, row.vat] }));
    const total = (label: string, taxable: number | null, vat: number, kind: Row['kind'] = 'total'): Row => ({ label, texts: ['', ''], kind, values: [taxable, vat] });
    return {
        title: 'VAT',
        textColumns: ['Date', 'Entry'],
        columns: ['Before VAT', 'VAT'],
        rows: [
            heading('Sales book'), ...rows(data.sales), total('Total sales', data.totals.sales, data.totals.output),
            heading('Purchase book'), ...rows(data.purchases), total('Total purchases with VAT', data.totals.purchases, data.totals.input),
            total(data.totals.due < 0 ? 'VAT to carry forward' : 'VAT to pay', null, Math.abs(data.totals.due), 'grand'),
        ],
        note: data.vatFrom
            ? `PAN/VAT number ${data.panNumber}. Purchases count only when you enter the VAT from the bill.`
            : 'You are not registered for VAT. You can change this in Accounting settings.',
    };
};

const REPORTS = {
    profit: 'Profit and loss',
    balance: 'Balance sheet',
    cash: 'Cash flow',
    trial: 'Trial balance',
    vat: 'VAT',
} as const;
type ReportKey = keyof typeof REPORTS;

export default function FinancialReportsPage() {
    const { settings, viewBranch, cafeName } = useBooks();
    const branches = useAuthStore((state) => state.user?.branches);
    const [report, setReport] = useState<ReportKey>('profit');
    const [period, setPeriod] = useState(() => startPeriod(settings));
    const { from, to } = period;
    const { data, failed, reload } = useLoad(async (): Promise<{ report: ReportKey; sheet: Sheet }> => {
        const sheet = {
            profit: async () => profitSheet(await accountingService.profitAndLoss(from, to, viewBranch)),
            balance: async () => balanceSheet(await accountingService.balanceSheet(to, viewBranch), to),
            cash: async () => cashFlowSheet(await accountingService.cashFlow(from, to, viewBranch)),
            trial: async () => trialSheet(await accountingService.trialBalance(from, to, viewBranch)),
            vat: async () => vatSheet(await accountingService.vat(from, to, viewBranch)),
        }[report];
        return { report, sheet: await sheet() };
    }, [report, from, to, viewBranch]);

    const sheet = data?.report === report ? data.sheet : null;
    const asOf = report === 'balance';
    const covers = asOf ? `As of ${dayLabel(to)}` : `${dayLabel(from)} to ${dayLabel(to)}`;
    const where = viewBranch ? (branches?.find((branch) => branch.id === viewBranch)?.name ?? '') : 'All branches';
    const download = () => sheet && downloadCsv(`${sheet.title} ${asOf ? to : `${from} to ${to}`}`, [
        [cafeName, where], [sheet.title, covers], [],
        ['', ...(sheet.textColumns ?? []), ...sheet.columns],
        ...sheet.rows.map((row) => [row.label, ...(row.texts ?? (sheet.textColumns ?? []).map(() => '')), ...(row.values ?? [])]),
    ]);

    return (
        <div>
            <PageHeader title="Financial reports" description="In rupees. Amounts below zero are in brackets.">
                <BranchToggle />
                <PeriodPicker value={period} onChange={setPeriod} asOf={asOf} />
                <Button size="sm" variant="outline" className="min-h-10" disabled={!sheet} onClick={download}>Download</Button>
                <Button size="sm" variant="outline" className="min-h-10" disabled={!sheet} onClick={() => window.print()}>Print</Button>
            </PageHeader>
            <div className="print-hide mb-4 flex flex-wrap gap-1.5" role="group" aria-label="Report">
                {(Object.keys(REPORTS) as ReportKey[]).map((key) => (
                    <button key={key} type="button" aria-pressed={report === key} onClick={() => setReport(key)} className={cn('min-h-10 rounded-lg px-3.5 text-sm font-medium', report === key ? 'bg-brand-600 text-white' : 'border border-[#d5dae1] bg-white')}>{REPORTS[key]}</button>
                ))}
            </div>
            {sheet && failed && <Notice tone="warn">This report could not be updated. Showing the last one that loaded.</Notice>}
            {!sheet ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <section className={cn('panel', !sheet.textColumns && 'max-w-3xl')}>
                    <header className="border-b border-[#e5e8ec] px-4 py-4 text-center">
                        <p className="text-sm text-[#5b6472]">{cafeName}, {where}</p>
                        <h2 className="text-lg font-bold">{sheet.title}</h2>
                        <p className="text-sm text-[#5b6472]">{covers}</p>
                    </header>
                    <div className="overflow-x-auto">
                        <table className="w-full text-sm">
                            <thead>
                                <tr className="border-b border-[#e5e8ec] text-[13px] text-[#5b6472]">
                                    <th className="px-4 py-2 text-left font-medium"><span className="sr-only">Line</span></th>
                                    {sheet.textColumns?.map((column) => <th key={column} className="px-4 py-2 text-left font-medium">{column}</th>)}
                                    {sheet.columns.map((column) => <th key={column} className="px-4 py-2 text-right font-medium">{column}</th>)}
                                </tr>
                            </thead>
                            <tbody>
                                {sheet.rows.map((row, index) => (
                                    <Fragment key={index}>
                                        {row.kind === 'heading' ? (
                                            <tr><th colSpan={1 + (sheet.textColumns?.length ?? 0) + sheet.columns.length} scope="colgroup" className="px-4 pb-1 pt-4 text-left font-semibold">{row.label}</th></tr>
                                        ) : (
                                            <tr className={cn(row.kind === 'total' && 'border-t border-[#e5e8ec] font-semibold', row.kind === 'grand' && 'border-y-2 border-[#c3c9d6] bg-[#f5f7f9] text-[15px] font-bold')}>
                                                <td className={cn('px-4 py-1.5', !row.kind && !sheet.textColumns && 'pl-8')}>
                                                    {row.accountId ? <Link href={`/admin/accounting/accounts/${row.accountId}`} className="hover:underline">{row.label}</Link> : row.label}
                                                </td>
                                                {row.texts?.map((text, at) => <td key={at} className="whitespace-nowrap px-4 py-1.5">{text}</td>)}
                                                {row.values?.map((value, at) => <td key={at} className="whitespace-nowrap px-4 py-1.5 text-right">{value === null ? '' : <Amount value={value} />}</td>)}
                                            </tr>
                                        )}
                                    </Fragment>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {sheet.note && <p className="border-t border-[#e5e8ec] px-4 py-3 text-[13px] text-[#5b6472]">{sheet.note}</p>}
                </section>
            )}
        </div>
    );
}
