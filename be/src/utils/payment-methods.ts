import { PaymentMethod } from '@prisma/client';

export const PAYMENT_METHODS = Object.values(PaymentMethod);
export const isPaymentMethod = (value: unknown): value is PaymentMethod =>
    PAYMENT_METHODS.includes(value as PaymentMethod);
