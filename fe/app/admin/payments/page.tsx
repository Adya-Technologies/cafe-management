'use client';

import { orderNumber } from '@/lib/utils/order-number';
import Link from 'next/link';
import { useState } from 'react';
import LoadState from '@/components/operations/LoadState';
import { toDateInput } from '@/components/operations/ResourcePage';
import { DataTable, PageHeader, RowButton, StatCards } from '@/components/operations/ui';
import { errorMessage } from '@/lib/api/operations-service';
import { orderService } from '@/lib/api/order-service';
import { paymentService } from '@/lib/api/payment-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useAuthStore } from '@/lib/store/auth-store';
import { toast } from '@/lib/store/toast-store';
import { Order } from '@/lib/types';
import { formatRs } from '@/lib/utils/currency';
import { formatDate } from '@/lib/utils/format';
import { paymentLabel, paymentOptions } from '@/lib/utils/payment-methods';

const RANGES = [{ days: 1, label: 'Today' }, { days: 7, label: 'Last 7 days' }, { days: 30, label: 'Last 30 days' }];
const sum = (rows: Order[]) => rows.reduce((total, row) => total + row.totalAmount, 0);

export default function PaymentsPage() {
    const branchId = useAuthStore((state) => state.selectedBranchId);
    const [days, setDays] = useState(7);
    const [method, setMethod] = useState('');
    const [undoing, setUndoing] = useState<string | null>(null);
    const { data, failed, reload } = useLoad(() => {
        const start = new Date();
        start.setDate(start.getDate() - (days - 1));
        return orderService.getOrders({
            paid: true,
            branchId: branchId ?? undefined,
            startDate: new Date(`${toDateInput(start)}T00:00`).toISOString(),
        });
    }, [branchId, days]);

    const undo = async (order: Order) => {
        setUndoing(order.id);
        try {
            await paymentService.undo(order.id);
            toast.success(`Order #${orderNumber(order)} is back in Collect payment`);
        } catch (error) {
            toast.error(errorMessage(error, 'Could not undo this payment'));
        }
        await reload();
        setUndoing(null);
    };

    const cash = data?.filter((row) => paymentLabel(row.paymentMethod) === 'Cash') ?? [];
    const rows = data?.filter((row) => !method || row.paymentMethod === method) ?? [];

    return (
        <div>
            <PageHeader title="Payments" description="Money staff confirmed as received.">
                <Link href="/staff/payments" className="text-sm font-medium text-brand-600">Orders not paid yet</Link>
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
                                { label: 'Order', render: (row) => `#${orderNumber(row)}` },
                                { label: 'Customer', render: (row) => row.customerName || 'Guest' },
                                { label: 'Received', render: (row) => formatDate(row.paidAt ?? row.createdAt, 'd MMM yyyy, h:mm a') },
                                { label: 'Method', render: (row) => paymentLabel(row.paymentMethod) },
                                { label: 'Discount', numeric: true, render: (row) => (row.discountAmount ? formatRs(row.discountAmount) : '-') },
                                { label: 'Amount', numeric: true, render: (row) => formatRs(row.totalAmount) },
                            ]}
                            actions={(row) => <RowButton danger disabled={undoing !== null} onClick={() => void undo(row)}>Undo</RowButton>}
                        />
                    </section>
                </>
            )}
        </div>
    );
}
