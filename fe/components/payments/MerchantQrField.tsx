'use client';

import { ChangeEvent, useRef, useState } from 'react';
import Button from '@/components/ui/Button';
import { errorMessage } from '@/lib/api/operations-service';
import { PaymentQr, paymentService } from '@/lib/api/payment-service';
import { useAuthStore } from '@/lib/store/auth-store';
import { readMerchantQrImage } from '@/lib/utils/read-qr';
import PayQr from './PayQr';

/** Picks the payment QR while a branch is being created. The value is the text inside the QR. */
export default function MerchantQrField({ value, onChange }: { value: string | null; onChange: (payload: string | null) => void }) {
    const branches = useAuthStore((state) => state.user?.branches);
    const input = useRef<HTMLInputElement>(null);
    const [test, setTest] = useState<PaymentQr | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    // One entry per different QR the cafe already uses.
    const existing = (branches ?? []).filter((branch, index, all) =>
        branch.paymentQr && all.findIndex((other) => other.paymentQr === branch.paymentQr) === index);

    const choose = async (read: () => Promise<string>) => {
        setBusy(true);
        setError('');
        try {
            const payload = await read();
            setTest(await paymentService.checkMerchantQr(payload));
            onChange(payload);
        } catch (reason) {
            setError(errorMessage(reason, 'That did not work. Please try again.'));
        } finally {
            setBusy(false);
        }
    };

    const upload = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (file) void choose(() => readMerchantQrImage(file));
    };

    return (
        <fieldset className="rounded-2xl border border-gray-200 bg-gray-50 p-4">
            <legend className="sr-only">Payment QR</legend>
            <p className="text-sm font-semibold text-gray-900">Payment QR (optional)</p>
            <p className="mt-1 text-xs text-gray-600">
                Upload the merchant QR from your counter (Fonepay, NepalPay, eSewa or Khalti). Customers of this branch pay into that account,
                with the amount filled in for them. You can also add it later.
            </p>
            {error && <p role="alert" className="mt-3 rounded-lg bg-[#fde0e3] p-3 text-sm text-[#9b1c2c]">{error}</p>}
            <input ref={input} type="file" accept="image/*" onChange={upload} className="hidden" aria-label="Payment QR picture" />
            <div className="mt-3 flex flex-wrap gap-2">
                <Button type="button" variant="outline" isLoading={busy} onClick={() => input.current?.click()}>{value ? 'Change QR' : 'Upload QR'}</Button>
                {!value && existing.map((branch) => (
                    <Button key={branch.id} type="button" variant="outline" disabled={busy} onClick={() => void choose(async () => branch.paymentQr!)}>
                        Use the same QR as {branch.name}
                    </Button>
                ))}
                {value && <Button type="button" variant="ghost" disabled={busy} onClick={() => { onChange(null); setTest(null); }}>Remove</Button>}
            </div>
            {value && test && (
                <div className="mt-4 rounded-lg bg-white p-4">
                    <p className="mb-3 text-center text-sm text-gray-700">
                        Payments will go to <b>{test.merchantName}</b>. Scan this Rs. 1 test with eSewa, Khalti or your bank app to check it.
                    </p>
                    <PayQr payment={test} />
                </div>
            )}
        </fieldset>
    );
}
