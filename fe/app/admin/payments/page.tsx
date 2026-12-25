'use client';

import { useState } from 'react';
import LoadState from '@/components/operations/LoadState';
import { toDateInput } from '@/components/operations/ResourcePage';
import { DataTable, PageHeader, StatCards } from '@/components/operations/ui';
import { orderService } from '@/lib/api/order-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useAuthStore } from '@/lib/store/auth-store';
import { Order, OrderStatus } from '@/lib/types';
import { formatRs } from '@/lib/utils/currency';
import { formatDate } from '@/lib/utils/format';
import { paymentLabel, paymentOptions } from '@/lib/utils/payment-methods';

const RANGES = [{ days: 1, label: 'Today' }, { days: 7, label: 'Last 7 days' }, { days: 30, label: 'Last 30 days' }];
const sum = (rows: Order[]) => rows.reduce((total, row) => total + row.totalAmount, 0);

export default function PaymentsPage() {
    const branchId = useAuthStore((state) => state.selectedBranchId);
    const [days, setDays] = useState(7);
    const [method, setMethod] = useState('');
    const { data, failed, reload } = useLoad(() => {
        const start = new Date();
        start.setDate(start.getDate() - (days - 1));
        return orderService.getOrders({
            status: OrderStatus.COMPLETED,
            branchId: branchId ?? undefined,
            startDate: new Date(`${toDateInput(start)}T00:00`).toISOString(),
        });
    }, [branchId, days]);

    const cash = data?.filter((row) => paymentLabel(row.paymentMethod) === 'Cash') ?? [];
    const rows = data?.filter((row) => !method || row.paymentMethod === method) ?? [];

    return (
        <div>
            <PageHeader title="Payments" description="Money taken on completed orders.">
                <select value={days} onChange={(event) => setDays(Number(event.target.value))} aria-label="Period" className="h-10 rounded-lg border px-3 text-sm">
                    {RANGES.map((range) => <option key={range.days} value={range.days}>{range.label}</option>)}
                </select>
            </PageHeader>
            {!data ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <>
                    <StatCards stats={[
                        { label: 'Collected', value: formatRs(sum(data)), icon: 'cash', note: `${data.length} payments` },
                        { label: 'Cash', value: formatRs(sum(cash)), icon: 'wallet', note: `${cash.length} payments` },
                        { label: 'Card and digital', value: formatRs(sum(data) - sum(cash)), icon: 'card', note: `${data.length - cash.length} payments` },
                        { label: 'Discounts given', value: formatRs(data.reduce((total, row) => total + row.discountAmount, 0)), icon: 'tag' },
                    ]} />
                    <section className="panel">
                        <div className="border-b border-[#e5e8ec] p-3">
                            <select value={method} onChange={(event) => setMethod(event.target.value)} aria-label="Payment method" className="h-10 rounded-lg border px-3 text-sm">
                                <option value="">All methods</option>
                                {paymentOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                            </select>
                        </div>
                        <DataTable
                            rows={rows}
                            empty="No payments in this period."
                            columns={[
                                { label: 'Order', render: (row) => `#${row.tokenNumber ?? row.id.slice(-6).toUpperCase()}` },
                                { label: 'Customer', render: (row) => row.customerName || 'Guest' },
                                { label: 'Date', render: (row) => formatDate(row.createdAt, 'd MMM yyyy, h:mm a') },
                                { label: 'Method', render: (row) => paymentLabel(row.paymentMethod) },
                                { label: 'Discount', numeric: true, render: (row) => (row.discountAmount ? formatRs(row.discountAmount) : '-') },
                                { label: 'Amount', numeric: true, render: (row) => formatRs(row.totalAmount) },
                            ]}
                        />
                    </section>
                </>
            )}
        </div>
    );
}
