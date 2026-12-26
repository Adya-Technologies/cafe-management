'use client';

import { useState } from 'react';
import { ItemShare, PopularItems, SalesChart } from '@/components/operations/charts';
import LoadState from '@/components/operations/LoadState';
import { toDateInput } from '@/components/operations/ResourcePage';
import { DataTable, PageHeader, StatCards } from '@/components/operations/ui';
import { reportService } from '@/lib/api/report-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useAuthStore } from '@/lib/store/auth-store';
import { UserRole } from '@/lib/types';
import { formatRs } from '@/lib/utils/currency';
import { formatBranchLabel } from '@/lib/utils/format';

const rangeFor = (days: number) => {
    const start = new Date();
    start.setDate(start.getDate() - (days - 1));
    return { start: toDateInput(start), end: toDateInput(new Date()) };
};

export default function ReportsPage() {
    const { user, selectedBranchId } = useAuthStore();
    const isManager = user?.role === UserRole.MANAGER;
    const [branch, setBranch] = useState(isManager ? (selectedBranchId ?? '') : 'all');
    const [preset, setPreset] = useState('30');
    const [range, setRange] = useState(() => rangeFor(30));

    const { data, failed, reload } = useLoad(
        () => reportService.getOverview({ branchId: branch === 'all' ? undefined : branch || undefined, startDate: range.start, endDate: range.end }),
        [branch, range]
    );

    const pickDate = (key: 'start' | 'end', value: string) => {
        if (!value) return;
        setPreset('custom');
        setRange((current) => ({ ...current, [key]: value }));
    };
    const peak = data?.dailyTrend.reduce((best, day) => (day.sales > best.sales ? day : best), data.dailyTrend[0]);

    return (
        <div>
            <PageHeader title="Sales reports" description="Sales for any branch and period.">
                <select value={branch} onChange={(event) => setBranch(event.target.value)} aria-label="Branch" className="h-10 max-w-60 rounded-lg border px-3 text-sm">
                    {!isManager && <option value="all">All branches</option>}
                    {user?.branches?.map((entry) => <option key={entry.id} value={entry.id}>{formatBranchLabel(entry)}</option>)}
                </select>
                <select value={preset} onChange={(event) => { setPreset(event.target.value); if (event.target.value !== 'custom') setRange(rangeFor(Number(event.target.value))); }} aria-label="Period" className="h-10 rounded-lg border px-3 text-sm">
                    <option value="7">Last 7 days</option>
                    <option value="30">Last 30 days</option>
                    <option value="90">Last 90 days</option>
                    <option value="custom">Custom dates</option>
                </select>
                <input type="date" aria-label="From" value={range.start} max={range.end} onChange={(event) => pickDate('start', event.target.value)} className="h-10 rounded-lg border px-3 text-sm" />
                <input type="date" aria-label="To" value={range.end} min={range.start} onChange={(event) => pickDate('end', event.target.value)} className="h-10 rounded-lg border px-3 text-sm" />
            </PageHeader>
            {data && failed && <p role="alert" className="mb-4 rounded-lg bg-[#fff0c2] px-4 py-3 text-sm text-[#6e4a00]">This report could not be updated. Showing the last one that loaded.</p>}
            {!data ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <>
                    <StatCards stats={[
                        { label: 'Total sales', value: formatRs(data.totals.totalSales), icon: 'cash', note: `${data.totals.completedOrders} completed orders` },
                        { label: 'Net revenue', value: formatRs(data.totals.netSales), icon: 'wallet', note: 'Sales less cancellations' },
                        { label: 'Total orders', value: data.totals.totalOrders, icon: 'orders' },
                        { label: 'Average order', value: formatRs(Math.round(data.totals.averageOrderValue)), icon: 'trend' },
                        { label: 'Cancelled', value: data.totals.cancelledOrders, icon: 'close', note: `${formatRs(data.totals.cancellationLoss)} lost` },
                        { label: 'Best day', value: peak && peak.sales > 0 ? new Date(`${peak.date}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '-', icon: 'calendar', note: peak && peak.sales > 0 ? formatRs(peak.sales) : undefined },
                    ]} />
                    <div className="grid gap-3.5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                        <SalesChart points={data.dailyTrend} />
                        <ItemShare items={data.topItems} total={data.totals.itemRevenue} />
                        <section className="panel min-w-0">
                            <header className="border-b border-[#e5e8ec] px-4 py-3"><h2 className="text-[15px] font-semibold">Branches</h2></header>
                            <DataTable
                                rows={data.branchBreakdown.map((row) => ({ ...row, id: row.branchId }))}
                                empty="No orders in this period."
                                columns={[
                                    { label: 'Branch', render: (row) => row.branchName },
                                    { label: 'Orders', numeric: true, render: (row) => row.totalOrders },
                                    { label: 'Cancelled', numeric: true, render: (row) => row.cancelledOrders },
                                    { label: 'Average order', numeric: true, render: (row) => formatRs(Math.round(row.averageOrderValue)) },
                                    { label: 'Sales', numeric: true, render: (row) => formatRs(row.totalSales) },
                                ]}
                            />
                        </section>
                        <PopularItems items={data.topItems} />
                    </div>
                </>
            )}
        </div>
    );
}
