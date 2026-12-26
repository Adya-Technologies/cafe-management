'use client';

import { FormEvent, useState } from 'react';
import CollectPayment from '@/components/payments/CollectPayment';
import PayQr from '@/components/payments/PayQr';
import LoadState from '@/components/operations/LoadState';
import { DataTable, PageHeader, StatCards } from '@/components/operations/ui';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Modal from '@/components/ui/Modal';
import { errorMessage } from '@/lib/api/operations-service';
import { PaymentQr, paymentService } from '@/lib/api/payment-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useAuthStore } from '@/lib/store/auth-store';
import { toast } from '@/lib/store/toast-store';
import { Order, OrderStatus } from '@/lib/types';
import { formatRs } from '@/lib/utils/currency';
import { formatDate } from '@/lib/utils/format';
import { orderNumber } from '@/lib/utils/order-number';

const total = (orders: Order[]) => orders.reduce((sum, order) => sum + order.totalAmount, 0);

export default function CollectPaymentPage() {
    const branchId = useAuthStore((state) => state.selectedBranchId);
    const { data, failed, reload } = useLoad(async () => (branchId ? paymentService.unpaid(branchId) : []), [branchId], 15000);
    const [collecting, setCollecting] = useState<Order | null>(null);
    const [custom, setCustom] = useState(false);
    const served = data?.filter((order) => order.status === OrderStatus.COMPLETED) ?? [];

    return (
        <div>
            <PageHeader title="Collect payment" description="Orders that are not paid yet. Served orders come first.">
                {branchId && <Button size="sm" variant="outline" onClick={() => setCustom(true)}>QR for any amount</Button>}
            </PageHeader>
            {!data ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <>
                    <StatCards stats={[
                        { label: 'Served, not paid', value: formatRs(total(served)), icon: 'cash', note: `${served.length} orders`, tone: served.length ? 'warn' : undefined },
                        { label: 'All not paid', value: formatRs(total(data)), icon: 'wallet', note: `${data.length} orders` },
                    ]} />
                    <section className="panel">
                        <DataTable
                            rows={data}
                            empty="Everything is paid."
                            columns={[
                                { label: 'Order', render: (row) => `#${orderNumber(row)}` },
                                { label: 'Table', render: (row) => row.table?.label ?? (row.orderType === 'TAKEAWAY' ? 'Takeaway' : '-') },
                                { label: 'Customer', render: (row) => row.customerName || 'Guest' },
                                { label: 'Ordered', render: (row) => formatDate(row.createdAt, 'd MMM, h:mm a') },
                                { label: 'Status', render: (row) => <Badge variant={row.status === OrderStatus.COMPLETED ? 'success' : 'warning'}>{row.status === OrderStatus.COMPLETED ? 'Served' : 'In kitchen'}</Badge> },
                                { label: 'Amount', numeric: true, render: (row) => formatRs(row.totalAmount) },
                            ]}
                            actions={(row) => <Button size="sm" onClick={() => setCollecting(row)}>Collect</Button>}
                        />
                    </section>
                </>
            )}
            {collecting && (
                <CollectPayment
                    order={collecting}
                    onClose={() => setCollecting(null)}
                    onPaid={(order) => {
                        setCollecting(null);
                        toast.success(`Order #${orderNumber(order)} is paid`);
                        void reload();
                    }}
                />
            )}
            {custom && branchId && <CustomQr branchId={branchId} onClose={() => setCustom(false)} />}
        </div>
    );
}

/** For splitting a bill, or paying several orders at once. */
function CustomQr({ branchId, onClose }: { branchId: string; onClose: () => void }) {
    const [amount, setAmount] = useState('');
    const [remark, setRemark] = useState('');
    const [payment, setPayment] = useState<PaymentQr | null>(null);
    const [error, setError] = useState('');

    const make = async (event: FormEvent) => {
        event.preventDefault();
        setError('');
        setPayment(null);
        try {
            setPayment(await paymentService.customQr(branchId, Number(amount), remark));
        } catch (reason) {
            setError(errorMessage(reason, 'Could not make the QR'));
        }
    };

    return (
        <Modal isOpen onClose={onClose} title="QR for any amount" theme="light" size="sm" fullContent>
            <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5 text-[#111727]">
                <form onSubmit={make} className="space-y-4">
                    <Input label="Amount (Rs.)" type="number" min="0.01" step="0.01" required floatingLabel={false} value={amount} onChange={(event) => { setAmount(event.target.value); setPayment(null); }} />
                    <Input label="Remark (optional)" maxLength={25} floatingLabel={false} placeholder="Table 4, half of the bill" value={remark} onChange={(event) => { setRemark(event.target.value); setPayment(null); }} />
                    {error && <p role="alert" className="text-sm text-[#b42336]">{error}</p>}
                    <Button type="submit" fullWidth>Show QR</Button>
                </form>
                {payment && (
                    <>
                        <PayQr payment={payment} />
                        <p className="text-sm text-[#5b6472]">This does not mark any order as paid. Use Collect on each order once the money arrives.</p>
                    </>
                )}
            </div>
        </Modal>
    );
}
