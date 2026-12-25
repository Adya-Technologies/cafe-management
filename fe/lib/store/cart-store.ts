import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { CartItem, MenuItem } from '../types';

interface CartState {
    items: CartItem[];
    branchId: string | null;
    tableId: string | null;
    tableLabel: string | null;

    // Actions
    addItem: (menuItem: MenuItem) => void;
    removeItem: (menuItemId: string) => void;
    updateQuantity: (menuItemId: string, quantity: number) => void;
    clearCart: () => void;
    setTable: (tableId: string | null, tableLabel: string | null) => void;

    // Computed values
    getTotal: () => number;
    getItemCount: () => number;
    getItemQuantity: (menuItemId: string) => number;
}

export const useCartStore = create<CartState>()(
    persist(
        (set, get) => ({
            items: [],
            branchId: null,
            tableId: null,
            tableLabel: null,

            addItem: (menuItem: MenuItem) => {
                const { items, branchId } = get();

                // If the cart holds items from a different branch, start fresh.
                // Compute from an empty base so the switched-away items are dropped
                // (previously the stale `items` closure kept both branches' items,
                // which broke checkout).
                const switchingBranch = branchId !== null && branchId !== menuItem.branchId;
                const baseItems = switchingBranch ? [] : items;

                const existingItemIndex = baseItems.findIndex(
                    (item) => item.menuItem.id === menuItem.id
                );

                if (existingItemIndex > -1) {
                    const newItems = baseItems.map((item, index) =>
                        index === existingItemIndex
                            ? { ...item, quantity: item.quantity + 1 }
                            : item
                    );
                    set({ items: newItems, branchId: menuItem.branchId });
                } else {
                    set({
                        items: [...baseItems, { menuItem, quantity: 1 }],
                        branchId: menuItem.branchId,
                        ...(switchingBranch ? { tableId: null, tableLabel: null } : {}),
                    });
                }
            },

            removeItem: (menuItemId: string) => {
                const { items } = get();
                const newItems = items.filter((item) => item.menuItem.id !== menuItemId);

                set({
                    items: newItems,
                    branchId: newItems.length > 0 ? get().branchId : null,
                });
            },

            updateQuantity: (menuItemId: string, quantity: number) => {
                const { items } = get();

                if (quantity <= 0) {
                    // Remove item if quantity is 0 or negative
                    get().removeItem(menuItemId);
                    return;
                }

                const newItems = items.map((item) =>
                    item.menuItem.id === menuItemId
                        ? { ...item, quantity }
                        : item
                );

                set({ items: newItems });
            },

            clearCart: () => {
                set({ items: [], branchId: null, tableId: null, tableLabel: null });
            },

            setTable: (tableId: string | null, tableLabel: string | null) => {
                set({ tableId, tableLabel });
            },

            getTotal: () => {
                const { items } = get();
                return items.reduce(
                    (total, item) => total + item.menuItem.price * item.quantity,
                    0
                );
            },

            getItemCount: () => {
                const { items } = get();
                return items.reduce((count, item) => count + item.quantity, 0);
            },

            getItemQuantity: (menuItemId: string) => {
                const { items } = get();
                const item = items.find((item) => item.menuItem.id === menuItemId);
                return item?.quantity || 0;
            },
        }),
        {
            name: 'cart-storage',
        }
    )
);
