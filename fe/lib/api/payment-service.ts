import axios from 'axios';
import { Order, PaymentMethod } from '../types';
import apiClient from './api-client';
import { API_BASE_URL } from './base-url';
import { normalizeOrder } from './order-service';

export interface PaymentQr {
    /** Image of the QR; null when the order is paid or the branch has no payment QR. */
    qr: string | null;
    amount: number;
    remark: string;
    merchantName: string | null;
}

export const paymentService = {
    /** Orders whose money has not been received, served ones first. */
    async unpaid(branchId: string): Promise<Order[]> {
        const response = await apiClient.get<Order[]>('/staff/orders/unpaid', { params: { branchId } });
        return response.data.map(normalizeOrder);
    },

    async record(orderId: string, method: PaymentMethod): Promise<Order> {
        return normalizeOrder((await apiClient.put<Order>(`/staff/orders/${orderId}/payment`, { method })).data);
    },

    async undo(orderId: string): Promise<Order> {
        return normalizeOrder((await apiClient.delete<Order>(`/staff/orders/${orderId}/payment`)).data);
    },

    /** Works without signing in, so customers can pay from their own phone. */
    async orderQr(orderId: string): Promise<PaymentQr> {
        return (await axios.get<PaymentQr>(`${API_BASE_URL}/orders/${orderId}/payment-qr`)).data;
    },

    async customQr(branchId: string, amount: number, remark: string): Promise<PaymentQr> {
        return (await apiClient.post<PaymentQr>('/staff/payment-qr', { branchId, amount, remark })).data;
    },

    /** Checks a counter QR without saving it, and returns a Rs. 1 test QR made from it. */
    async checkMerchantQr(payload: string): Promise<PaymentQr> {
        return (await apiClient.post<PaymentQr>('/admin/payment-qr/check', { payload })).data;
    },

    /** Saves the text read from the cafe's counter QR; null removes it. */
    async setMerchantQr(branchId: string, payload: string | null): Promise<{ merchantName: string | null }> {
        return (await apiClient.put(`/admin/branches/${branchId}/payment-qr`, { payload })).data;
    },
};
