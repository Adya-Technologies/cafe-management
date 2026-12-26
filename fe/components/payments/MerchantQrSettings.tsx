'use client';

import { ChangeEvent, useRef, useState } from 'react';
import Button from '@/components/ui/Button';
import { errorMessage } from '@/lib/api/operations-service';
import { PaymentQr, paymentService } from '@/lib/api/payment-service';
import { useAuthStore } from '@/lib/store/auth-store';
import { readMerchantQrImage } from '@/lib/utils/read-qr';
import PayQr from './PayQr';

/** The owner adds the cafe's counter QR once; every bill then gets its own QR with the amount filled in. */
export default function MerchantQrSettings({ branchId, hasQr }: { branchId: string; hasQr: boolean }) {
    const refreshUser = useAuthStore((state) => state.refreshUser);
    const input = useRef<HTMLInputElement>(null);
    const [saved, setSaved] = useState(hasQr);
    const [test, setTest] = useState<PaymentQr | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const run = async (action: () => Promise<void>) => {
        setBusy(true);
        setError('');
        try {
            await action();
        } catch (reason) {
            setError(errorMessage(reason, 'That did not work. Please try again.'));
        } finally {
            setBusy(false);
        }
    };

    const showTest = async () => setTest(await paymentService.customQr(branchId, 1, 'Test'));

    const upload = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        event.target.value = '';
        if (!file) return;
        void run(async () => {
            await paymentService.setMerchantQr(branchId, await readMerchantQrImage(file));
            setSaved(true);
            await showTest();
            void refreshUser();
        });
    };

    const remove = () => void run(async () => {
        await paymentService.setMerchantQr(branchId, null);
        setSaved(false);
        setTest(null);
        void refreshUser();
    });

    return (
        <section className="panel mt-6 p-5">
            <h2 className="text-lg font-semibold">Payment QR</h2>
            <p className="mt-1 text-sm text-[#5b6472]">
                Upload the shop QR from your counter (Fonepay, NepalPay, eSewa or Khalti merchant). Each bill then gets its own QR with
                the amount and order number filled in. Money still goes straight to your own account.
            </p>
            {saved && <p className="mt-3 text-sm font-medium text-[#14603a]">Your payment QR is set up.</p>}
            {error && <p role="alert" className="mt-3 rounded-lg bg-[#fde0e3] p-3 text-sm text-[#9b1c2c]">{error}</p>}
            <input ref={input} type="file" accept="image/*" onChange={upload} className="hidden" aria-label="Payment QR picture" />
            <div className="mt-4 flex flex-wrap gap-2">
                <Button type="button" isLoading={busy} onClick={() => input.current?.click()}>{saved ? 'Change QR' : 'Upload QR'}</Button>
                {saved && !test && <Button type="button" variant="outline" disabled={busy} onClick={() => void run(showTest)}>Test with Rs. 1</Button>}
                {saved && <Button type="button" variant="ghost" disabled={busy} onClick={remove}>Remove</Button>}
            </div>
            {test && (
                <div className="mt-5 border-t border-[#e5e8ec] pt-5">
                    <PayQr payment={test} />
                    <p className="mx-auto mt-3 max-w-md text-center text-sm text-[#5b6472]">
                        Test it before using it with customers: scan this with eSewa, Khalti and your bank app. Each should show your cafe&apos;s
                        name and Rs. 1. Pay it once and check the money arrives. If an app refuses it, ask your bank to allow
                        &quot;dynamic QR&quot; for your cafe.
                    </p>
                </div>
            )}
        </section>
    );
}
