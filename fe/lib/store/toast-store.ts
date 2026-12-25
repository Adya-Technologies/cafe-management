import { create } from 'zustand';

export type ToastVariant = 'success' | 'error' | 'info';

export interface Toast {
    id: string;
    message: string;
    variant: ToastVariant;
}

interface ToastState {
    toasts: Toast[];
    push: (message: string, variant?: ToastVariant) => void;
    dismiss: (id: string) => void;
}

const AUTO_DISMISS_MS = 4000;

export const useToastStore = create<ToastState>((set, get) => ({
    toasts: [],
    push: (message, variant = 'info') => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        set((state) => ({ toasts: [...state.toasts, { id, message, variant }] }));
        if (typeof window !== 'undefined') {
            window.setTimeout(() => get().dismiss(id), AUTO_DISMISS_MS);
        }
    },
    dismiss: (id) => set((state) => ({ toasts: state.toasts.filter((t) => t.id !== id) })),
}));

/**
 * Imperative helper so non-component code can raise toasts without a hook.
 */
export const toast = {
    success: (message: string) => useToastStore.getState().push(message, 'success'),
    error: (message: string) => useToastStore.getState().push(message, 'error'),
    info: (message: string) => useToastStore.getState().push(message, 'info'),
};
