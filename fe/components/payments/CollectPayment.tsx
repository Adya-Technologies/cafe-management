'use client';

import Link from 'next/link';
import { useState } from 'react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { errorMessage } from '@/lib/api/operations-service';
import { paymentService } from '@/lib/api/payment-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useAuthStore } from '@/lib/store/auth-store';
import { Order, PaymentMethod } from '@/lib/types';
import { formatRs } from '@/lib/utils/currency';
import { orderNumber } from '@/lib/utils/order-number';
import { PAYMENT_LABELS, QR_METHODS, paymentOptions } from '@/lib/utils/payment-methods';
import PayQr from './PayQr';

/** Takes the money for one order: choose how it was paid, show the QR if needed, then confirm. */
export default function CollectPayment({ order, onClose, onPaid }: {
    order: Order;
    onClose: () => void;
    onPaid: (order: Order) => void;
}) {
    const isOwner = useAuthStore((state) => state.isAdmin());
    const [method, setMethod] = useState<PaymentMethod>(order.paymentMethod ?? PaymentMethod.CASH_PAYMENT);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const { data: payment, failed } = useLoad(() => paymentService.orderQr(order.id), [order.id]);
    const byQr = QR_METHODS.includes(method);

    const confirm = async () => {
        setSaving(true);
        setError('');
        try {
            onPaid(await paymentService.record(order.id, method));
        } catch (reason) {
            setError(errorMessage(reason, 'Could not record the payment'));
            setSaving(false);
        }
    };

    return (
        <Modal isOpen onClose={onClose} title={`Collect payment, order #${orderNumber(order)}`} theme="light" size="sm" fullContent>
            <div className="max-h-[75vh] space-y-4 overflow-y-auto p-5 text-[#111727]">
                {!(byQr && payment?.qr) && (
                    <div className="text-center">
                        <p className="text-sm text-[#5b6472]">{order.table ? `Table ${order.table.label}` : order.customerName || 'Amount to collect'}</p>
                        <p className="text-3xl font-bold">{formatRs(order.totalAmount)}</p>
                    </div>
                )}
                <fieldset>
                    <legend className="mb-2 text-sm font-medium">How is the customer paying?</legend>
                    <div className="grid grid-cols-3 gap-2">
                        {paymentOptions.map((option) => (
                            <button
                                key={option.value}
                                type="button"
                                aria-pressed={method === option.value}
                                onClick={() => setMethod(option.value as PaymentMethod)}
                                className={`min-h-11 rounded-lg border px-2 text-sm font-medium ${method === option.value ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-gray-300 hover:border-gray-400'}`}
                            >
                                {option.label}
                            </button>
                        ))}
                    </div>
                </fieldset>
                {byQr && (payment?.qr ? (
                    <>
                        <PayQr payment={payment} />
                        <p className="rounded-lg bg-[#fff0c2] px-3 py-2 text-sm text-[#6e4a00]">
                            Check that the money arrived in your merchant app or bank SMS before confirming. The app cannot see your bank.
                        </p>
                    </>
                ) : failed ? (
                    <p className="text-sm text-[#b42336]">The QR could not be loaded. The customer can still scan your counter QR.</p>
                ) : payment && (
                    <p className="rounded-lg bg-[#f5f7f9] px-3 py-2 text-sm text-[#5b6472]">
                        No payment QR is set up for this branch, so the customer has to scan your counter QR and type the amount.{' '}
                        {isOwner
                            ? <Link href={`/admin/branches/${order.branchId}`} className="font-medium text-brand-600 underline">Add your payment QR</Link>
                            : 'Ask the owner to add it in Branches.'}
                    </p>
                ))}
                {error && <p role="alert" className="text-sm text-[#b42336]">{error}</p>}
                <Button fullWidth isLoading={saving} onClick={() => void confirm()}>
                    {PAYMENT_LABELS[method]} payment received
                </Button>
            </div>
        </Modal>
    );
}
