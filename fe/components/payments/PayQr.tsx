/* eslint-disable @next/next/no-img-element -- generated data image */
import { PaymentQr } from '@/lib/api/payment-service';
import { formatRs } from '@/lib/utils/currency';

/** A payment QR with the amount and remark it will fill in. */
export default function PayQr({ payment }: { payment: PaymentQr }) {
    if (!payment.qr) return null;
    return (
        <div className="text-center">
            <img src={payment.qr} alt={`QR to pay ${formatRs(payment.amount)}`} className="mx-auto w-60 rounded-lg border border-[#e5e8ec]" />
            <p className="mt-2 text-2xl font-bold text-[#111727]">{formatRs(payment.amount)}</p>
            <p className="text-sm text-[#5b6472]">
                To {payment.merchantName}
                {payment.remark && <> · Remark: {payment.remark}</>}
            </p>
        </div>
    );
}
