import { PaymentMethod } from '@/lib/types';

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
    [PaymentMethod.CASH_PAYMENT]: 'Cash',
    [PaymentMethod.CREDIT_CARD]: 'Credit card',
    [PaymentMethod.DEBIT_CARD]: 'Debit card',
    [PaymentMethod.FONEPAY]: 'Fonepay',
    [PaymentMethod.UPI]: 'UPI',
};

export const paymentOptions = Object.entries(PAYMENT_LABELS).map(([value, label]) => ({ value, label }));
export const paymentLabel = (method?: string) => PAYMENT_LABELS[method as PaymentMethod] ?? 'Not recorded';
