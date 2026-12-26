'use client';

import { orderNumber } from '@/lib/utils/order-number';
import { useState } from 'react';
import Button from '@/components/ui/Button';
import Toast from '@/components/ui/Toast';
import LoadState from '@/components/operations/LoadState';
import { PageHeader } from '@/components/operations/ui';
import { errorMessage } from '@/lib/api/operations-service';
import { orderService } from '@/lib/api/order-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useAuthStore } from '@/lib/store/auth-store';
import { Order, OrderStatus, OrderType } from '@/lib/types';
import { formatOrderItemName } from '@/lib/utils/order-items';

const COLUMNS = [
    { status: OrderStatus.PENDING, title: 'New', dot: '#e0a100', next: OrderStatus.PREPARING, action: 'Start cooking' },
    { status: OrderStatus.PREPARING, title: 'Preparing', dot: '#3b82f6', next: OrderStatus.READY, action: 'Mark ready' },
    { status: OrderStatus.READY, title: 'Ready', dot: '#16a34a', next: OrderStatus.COMPLETED, action: 'Mark served' },
];

const place = (order: Order) =>
    order.table ? `Table ${order.table.label}` : order.orderType === OrderType.TAKEAWAY ? 'Takeaway' : 'Dine in';

export default function KitchenPage() {
    const branchId = useAuthStore((state) => state.selectedBranchId);
    // Each load also stamps the time, so waiting minutes stay in step with the refresh.
    const { data, failed, reload } = useLoad(
        async () => ({ orders: await orderService.getActiveOrders(branchId ?? undefined), now: Date.now() }),
        [branchId],
        15000
    );
    const [savingId, setSavingId] = useState<string | null>(null);
    const [error, setError] = useState('');

    const move = async (order: Order, status: OrderStatus) => {
        setSavingId(order.id);
        try {
            await orderService.updateOrderStatus(order.id, status);
        } catch (reason) {
            setError(errorMessage(reason, 'Could not update this order'));
        }
        await reload();
        setSavingId(null);
    };

    return (
        <div>
            <Toast message={error} type="error" isVisible={Boolean(error)} onClose={() => setError('')} />
            <PageHeader title="Kitchen" description="Live orders, oldest first. Refreshes every 15 seconds." />
            {data && failed && <p role="alert" className="mb-4 rounded-lg bg-[#fff0c2] px-4 py-3 text-sm text-[#6e4a00]">Connection lost. These orders may be out of date.</p>}
            {!data ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <div className="grid gap-4 md:grid-cols-3">
                    {COLUMNS.map((column) => {
                        const orders = data.orders
                            .filter((order) => order.status === column.status)
                            .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
                        return (
                            <section key={column.status} className="panel self-start">
                                <h2 className="flex items-center gap-2 border-b border-[#e5e8ec] px-4 py-3 text-[15px] font-semibold">
                                    <span className="h-2.5 w-2.5 rounded-sm" style={{ background: column.dot }} />
                                    {column.title}
                                    <span className="ml-auto text-[#5b6472]">{orders.length}</span>
                                </h2>
                                <div className="space-y-3 p-3">
                                    {orders.length === 0 && <p className="py-8 text-center text-sm text-[#5b6472]">No orders</p>}
                                    {orders.map((order) => {
                                        const minutes = Math.max(0, Math.floor((data.now - new Date(order.createdAt).getTime()) / 60000));
                                        return (
                                            <article key={order.id} className="rounded-lg border border-[#e5e8ec] p-3">
                                                <div className="flex items-baseline justify-between gap-2">
                                                    <p className="font-bold">#{orderNumber(order)}</p>
                                                    <p className={`text-[13px] font-semibold ${minutes >= 20 ? 'text-[#b42336]' : 'text-[#5b6472]'}`}>{minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`}</p>
                                                </div>
                                                <p className="text-[13px] text-[#5b6472]">{place(order)}{order.customerName ? `, ${order.customerName}` : ''}</p>
                                                <ul className="my-3 space-y-1 text-sm">
                                                    {order.items.map((item) => (
                                                        <li key={item.id} className="flex gap-2"><b className="w-7 flex-none">{item.quantity}x</b>{formatOrderItemName(item)}</li>
                                                    ))}
                                                </ul>
                                                <Button size="sm" fullWidth isLoading={savingId === order.id} disabled={savingId !== null} onClick={() => void move(order, column.next)}>{column.action}</Button>
                                            </article>
                                        );
                                    })}
                                </div>
                            </section>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
