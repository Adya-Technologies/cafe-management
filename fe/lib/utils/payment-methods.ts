import { PaymentMethod } from '@/lib/types';

// In the order staff see them.
export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
    [PaymentMethod.CASH_PAYMENT]: 'Cash',
    [PaymentMethod.ESEWA]: 'eSewa',
    [PaymentMethod.KHALTI]: 'Khalti',
    [PaymentMethod.FONEPAY]: 'Fonepay',
    [PaymentMethod.CREDIT_CARD]: 'Credit card',
    [PaymentMethod.DEBIT_CARD]: 'Debit card',
    [PaymentMethod.UPI]: 'UPI',
};

/** Paid by scanning the cafe's QR. */
export const QR_METHODS = [PaymentMethod.ESEWA, PaymentMethod.KHALTI, PaymentMethod.FONEPAY];

export const paymentOptions = Object.entries(PAYMENT_LABELS).map(([value, label]) => ({ value, label }));
export const paymentLabel = (method?: string) => PAYMENT_LABELS[method as PaymentMethod] ?? 'Not recorded';
