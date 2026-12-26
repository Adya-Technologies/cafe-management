'use client';

import Link from 'next/link';
import { useState } from 'react';
import { CountMoney, RecordMoney } from '@/components/accounting/MoneyForms';
import { Amount, BranchToggle, Notice } from '@/components/accounting/ui';
import LoadState from '@/components/operations/LoadState';
import { DataTable, PageHeader, StatCards } from '@/components/operations/ui';
import Button from '@/components/ui/Button';
import { accountingService, Overview } from '@/lib/api/accounting-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useBooks } from '@/lib/store/books-store';
import { monthLabel } from '@/lib/utils/books';
import { formatRs } from '@/lib/utils/currency';
import { formatDate } from '@/lib/utils/format';

function Trend({ points }: { points: Overview['trend'] }) {
    const max = Math.max(1, ...points.flatMap((point) => [point.income, point.costs]));
    const bar = (value: number, color: string) => <span className={`w-4 rounded-t sm:w-6 ${color}`} style={{ height: `${(Math.max(value, 0) / max) * 100}%` }} />;
    return (
        <section className="panel min-w-0">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e8ec] px-4 py-3">
                <h2 className="text-[15px] font-semibold">Profit, last 6 months (Rs.)</h2>
                <p className="flex gap-4 text-[13px] text-[#5b6472]">
                    <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-brand-500" />Income</span>
                    <span><i className="mr-1.5 inline-block h-2.5 w-2.5 rounded-sm bg-[#f59e0b]" />Costs</span>
                </p>
            </header>
            <ul className="flex gap-1 p-4">
                {points.map((point) => (
                    <li key={point.month} className="min-w-0 flex-1 text-center">
                        <div className="flex h-40 items-end justify-center gap-1 border-b border-[#e5e8ec]" aria-hidden="true">
                            {bar(point.income, 'bg-brand-500')}{bar(point.costs, 'bg-[#f59e0b]')}
                        </div>
                        <p className="mt-2 text-[13px] text-[#5b6472]">{monthLabel(point.month)}</p>
                        <p className={`truncate text-xs font-semibold tabular-nums ${point.profit < 0 ? 'text-[#b42336]' : 'text-[#15703f]'}`} title={`Income ${formatRs(point.income)}, costs ${formatRs(point.costs)}`}>
                            <span className="sr-only">Profit </span>{Math.round(point.profit).toLocaleString('en-IN')}
                        </p>
                    </li>
                ))}
            </ul>
        </section>
    );
}

export default function AccountingOverviewPage() {
    const { settings, viewBranch, branchId, isOwner } = useBooks();
    const [open, setOpen] = useState<'money' | 'count' | null>(null);
    const { data, failed, reload } = useLoad(async () => ({ overview: await accountingService.overview(viewBranch), counts: await accountingService.counts(viewBranch) }), [viewBranch]);
    const saved = () => {
        setOpen(null);
        void reload();
    };
    const month = data?.overview.month;
    const short = data?.overview.money.filter((row) => row.amount < 0).map((row) => row.name) ?? [];
    const problems = data && [
        !data.overview.checks.balanced && 'debits and credits are not equal',
        !data.overview.checks.stockMatches && 'the stock account does not match your inventory',
        !data.overview.checks.customersMatch && 'the amount customers owe does not match your unpaid orders',
    ].filter(Boolean);

    return (
        <div>
            <PageHeader title="Accounting" description="Where the cafe's money is, and how this month is going.">
                <BranchToggle />
                <Button size="sm" variant="outline" className="min-h-10" disabled={!branchId} onClick={() => setOpen('count')}>Count money</Button>
                <Button size="sm" className="min-h-10" disabled={!branchId} onClick={() => setOpen('money')}>Record money</Button>
            </PageHeader>
            {data && failed && <Notice tone="warn">This could not be updated. Showing the last figures that loaded.</Notice>}
            {!data || !month ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <>
                    {problems!.length > 0 && <Notice tone="warn">Please check the books: {problems!.join(', and ')}.</Notice>}
                    {short.length > 0 && (
                        <Notice tone="warn">
                            {short.join(' and ')} {short.length > 1 ? 'are' : 'is'} below zero, so more went out than the books know came in.{' '}
                            {isOwner ? <><Link href="/admin/accounting/settings" className="font-semibold underline">Enter your opening balances</Link>, or record money that was moved or put in.</> : 'Record money that was moved or put in.'}
                        </Notice>
                    )}
                    <StatCards stats={[
                        { label: 'Money in hand', value: formatRs(data.overview.money.reduce((sum, row) => sum + row.amount, 0)), icon: 'wallet', note: 'Cash, bank and wallets' },
                        { label: 'Sales this month', value: formatRs(month.netSales), icon: 'cash', note: settings.vatFrom ? 'Before VAT, after discounts' : 'After discounts' },
                        { label: 'Profit this month', value: formatRs(month.netProfit), icon: 'trend', note: month.netSales > 0 ? `${((month.netProfit / month.netSales) * 100).toFixed(1)}% of sales` : undefined, tone: month.netProfit < 0 ? 'down' : 'up' },
                        { label: 'Customers owe us', value: formatRs(data.overview.receivable), icon: 'users' },
                        { label: 'We owe suppliers', value: formatRs(data.overview.payable), icon: 'truck' },
                        ...(settings.vatFrom ? [{ label: data.overview.vatDue < 0 ? 'VAT to claim' : 'VAT to pay', value: formatRs(Math.abs(data.overview.vatDue)), icon: 'orders' as const }] : []),
                    ]} />
                    <div className="grid gap-3.5 lg:grid-cols-2">
                        <Trend points={data.overview.trend} />
                        <section className="panel min-w-0">
                            <header className="flex items-center justify-between border-b border-[#e5e8ec] px-4 py-3">
                                <h2 className="text-[15px] font-semibold">Where the money is</h2>
                                <Link href="/admin/accounting/accounts" className="text-[13px] font-semibold text-brand-600">All accounts</Link>
                            </header>
                            <ul>
                                {data.overview.money.map((row) => (
                                    <li key={row.id} className="border-b border-[#e5e8ec] last:border-0">
                                        <Link href={`/admin/accounting/accounts/${row.id}`} className="flex min-h-11 items-center justify-between gap-3 px-4 text-sm hover:bg-[#fafbfc]"><span>{row.name}</span><Amount value={row.amount} /></Link>
                                    </li>
                                ))}
                            </ul>
                        </section>
                        <section className="panel min-w-0 lg:col-span-2">
                            <header className="border-b border-[#e5e8ec] px-4 py-3"><h2 className="text-[15px] font-semibold">Money counts</h2></header>
                            <DataTable rows={data.counts} empty="No counts yet. Count the cash drawer at the end of each day to catch mistakes early." columns={[
                                { label: 'Counted', render: (row) => formatDate(row.createdAt, 'd MMM yyyy, h:mm a') },
                                { label: 'Where', render: (row) => `${row.account}${viewBranch ? '' : `, ${row.branch}`}` },
                                { label: 'By', render: (row) => row.createdBy ?? '-' },
                                { label: 'Note', render: (row) => row.note ?? '-' },
                                { label: 'Books', numeric: true, render: (row) => <Amount value={row.expected} /> },
                                { label: 'Counted (Rs.)', numeric: true, render: (row) => <Amount value={row.counted} /> },
                                { label: 'Difference', numeric: true, render: (row) => <Amount value={row.difference} strong={row.difference !== 0} /> },
                            ]} />
                        </section>
                    </div>
                </>
            )}
            {open === 'money' && <RecordMoney onClose={() => setOpen(null)} onSaved={saved} />}
            {open === 'count' && <CountMoney onClose={() => setOpen(null)} onSaved={saved} />}
        </div>
    );
}
