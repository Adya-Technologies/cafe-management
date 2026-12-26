'use client';

import { useState } from 'react';
import Button from '@/components/ui/Button';
import { PaymentQr, paymentService } from '@/lib/api/payment-service';
import { useLoad } from '@/lib/hooks/use-load';
import { Order, OrderStatus } from '@/lib/types';
import { formatRs } from '@/lib/utils/currency';
import PayQr from './PayQr';

/** Lets a customer pay their own bill from the order tracking page. */
export default function CustomerPayment({ order }: { order: Order }) {
    const [open, setOpen] = useState(false);
    const paid = Boolean(order.paidAt);
    const { data } = useLoad<PaymentQr>(() => paymentService.orderQr(order.id), [order.id, paid, order.totalAmount]);

    if (order.status === OrderStatus.CANCELLED) return null;
    if (paid) {
        return <p role="status" className="rounded-2xl bg-[#d6f2e1] p-4 text-center font-semibold text-[#14603a]">Payment received. Thank you!</p>;
    }
    if (!data?.qr) return null;

    return (
        <section className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
            <h2 className="text-center font-bold text-gray-900">Pay with eSewa, Khalti or your bank app</h2>
            {!open ? (
                <Button fullWidth className="mt-4" onClick={() => setOpen(true)}>Pay {formatRs(data.amount)}</Button>
            ) : (
                <div className="mt-4 space-y-4">
                    <PayQr payment={data} />
                    <a href={data.qr} download={`${data.remark.replace(/\s+/g, '-')}.png`} className="block rounded-lg border border-brand-600 px-4 py-3 text-center text-sm font-semibold text-brand-700">
                        Save QR to this phone
                    </a>
                    <ol className="list-decimal space-y-1 pl-5 text-sm text-gray-600">
                        <li>Save the QR, then open eSewa, Khalti or your bank app.</li>
                        <li>Tap Scan and pick the saved QR from your gallery.</li>
                        <li>Check the name and amount, then pay.</li>
                        <li>Show the paid screen to the staff. They confirm it here.</li>
                    </ol>
                </div>
            )}
        </section>
    );
}
