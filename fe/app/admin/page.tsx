'use client';

import { useState } from 'react';
import Link from 'next/link';
import GettingStarted from '@/components/admin/GettingStarted';
import { ItemShare, PopularItems, SalesChart } from '@/components/operations/charts';
import LoadState from '@/components/operations/LoadState';
import { toDateInput } from '@/components/operations/ResourcePage';
import { PageHeader, Stat, StatCards } from '@/components/operations/ui';
import { reportService } from '@/lib/api/report-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useAuthStore } from '@/lib/store/auth-store';
import { OrderStatus } from '@/lib/types';
import { formatRs } from '@/lib/utils/currency';

const LIVE = [
    { status: OrderStatus.PENDING, label: 'Pending', color: '#e0a100' },
    { status: OrderStatus.PREPARING, label: 'Preparing', color: '#3b82f6' },
    { status: OrderStatus.READY, label: 'Ready', color: '#16a34a' },
    { status: OrderStatus.CANCELLATION_PENDING, label: 'Cancel requested', color: '#dc3545' },
];

const daysAgo = (days: number) => {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return toDateInput(date);
};

const change = (now: number, before: number, against: string): Pick<Stat, 'note' | 'tone'> => {
    if (before <= 0) return { note: `No ${against} to compare` };
    const percent = ((now - before) / before) * 100;
    return { note: `${percent >= 0 ? '+' : ''}${percent.toFixed(1)}% vs ${against}`, tone: percent >= 0 ? 'up' : 'down' };
};

export default function AdminDashboardPage() {
    const branchId = useAuthStore((state) => state.selectedBranchId);
    const hasManyBranches = useAuthStore((state) => (state.user?.branches?.length ?? 0) > 1);
    const [days, setDays] = useState(7);
    const [allBranches, setAllBranches] = useState(false);
    const scope = allBranches ? undefined : (branchId ?? undefined);

    const { data, failed, reload } = useLoad(async () => {
        const [current, previous] = await Promise.all([
            reportService.getOverview({ branchId: scope, startDate: daysAgo(days - 1), endDate: daysAgo(0) }),
            reportService.getOverview({ branchId: scope, startDate: daysAgo(days * 2 - 1), endDate: daysAgo(days) }),
        ]);
        return { current, previous };
    }, [scope, days], 60000);

    const header = (
        <PageHeader title="Cafe overview" description="Sales, orders and top items at a glance.">
            {hasManyBranches && (
                <select value={allBranches ? 'all' : 'one'} onChange={(event) => setAllBranches(event.target.value === 'all')} aria-label="Branches included" className="h-10 rounded-lg border px-3 text-sm">
                    <option value="one">Selected branch</option>
                    <option value="all">All branches</option>
                </select>
            )}
            <select value={days} onChange={(event) => setDays(Number(event.target.value))} aria-label="Period" className="h-10 rounded-lg border px-3 text-sm">
                <option value={7}>Last 7 days</option>
                <option value={30}>Last 30 days</option>
            </select>
        </PageHeader>
    );

    if (!data) return <div>{header}<LoadState failed={failed} onRetry={() => void reload()} /></div>;

    const { current, previous } = data;
    const live = LIVE.map((entry) => ({ ...entry, count: current.statusBreakdown[entry.status] ?? 0 }));
    const liveTotal = live.reduce((sum, entry) => sum + entry.count, 0);
    const today = current.dailyTrend.at(-1)?.sales ?? 0;
    const yesterday = current.dailyTrend.at(-2)?.sales ?? 0;
    const period = `previous ${days} days`;

    return (
        <div>
            {header}
            <GettingStarted />
            <StatCards stats={[
                { label: 'Total sales', value: formatRs(current.totals.totalSales), icon: 'cash', ...change(current.totals.totalSales, previous.totals.totalSales, period) },
                { label: 'Total orders', value: current.totals.totalOrders, icon: 'orders', ...change(current.totals.totalOrders, previous.totals.totalOrders, period) },
                { label: 'Average order', value: formatRs(Math.round(current.totals.averageOrderValue)), icon: 'trend', ...change(current.totals.averageOrderValue, previous.totals.averageOrderValue, period) },
                { label: 'Completed', value: current.totals.completedOrders, icon: 'check', note: `${current.totals.cancelledOrders} cancelled` },
                { label: 'Live orders', value: liveTotal, icon: 'clock', note: `${live[0].count} waiting to start`, tone: live[0].count ? 'warn' : undefined },
                { label: 'Today’s sales', value: formatRs(today), icon: 'cash', ...change(today, yesterday, 'yesterday') },
            ]} />
            <div className="grid gap-3.5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <SalesChart points={current.dailyTrend} />
                <ItemShare items={current.topItems} total={current.totals.itemRevenue} />
                <PopularItems items={current.topItems} />
                <section className="panel">
                    <header className="flex items-center justify-between border-b border-[#e5e8ec] px-4 py-3">
                        <h2 className="text-[15px] font-semibold">Live order status</h2>
                        <Link href="/admin/orders" className="text-sm font-medium text-brand-600">Manage</Link>
                    </header>
                    <div className="p-4">
                        <div className="mb-4 flex h-2 gap-0.5 overflow-hidden rounded bg-[#e5e8ec]" aria-hidden="true">
                            {live.filter((entry) => entry.count).map((entry) => <span key={entry.status} style={{ flex: entry.count, background: entry.color }} />)}
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                            {live.map((entry) => (
                                <div key={entry.status} className="rounded-lg bg-[#f5f7f9] p-3">
                                    <p className="flex items-center gap-2 text-[13px]"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: entry.color }} />{entry.label}</p>
                                    <p className="text-xl font-bold">{entry.count}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            </div>
        </div>
    );
}
