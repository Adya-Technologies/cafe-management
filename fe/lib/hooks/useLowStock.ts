import { useEffect } from 'react';
import { InventoryItem, operationsService } from '@/lib/api/operations-service';
import { toast } from '@/lib/store/toast-store';
import { formatQuantity } from '@/lib/utils/units';
import { useLoad } from './use-load';

const REFRESH_MS = 20_000;

const readSeen = (key: string): string[] => {
    try {
        const parsed = JSON.parse(localStorage.getItem(key) || '[]');
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

/** Watches a branch for items at or below their reorder level, and pops up once each time one gets there. */
export function useLowStock(branchId: string | null, enabled: boolean): InventoryItem[] {
    const { data } = useLoad(
        async () => ({ branchId, items: enabled && branchId ? await operationsService.lowStock(branchId) : [] }),
        [branchId, enabled],
        REFRESH_MS
    );
    // Ignore the previous branch's answer while the next one loads.
    const items = data && data.branchId === branchId ? data.items : null;

    useEffect(() => {
        if (!items || !branchId || !enabled) return;
        const key = `low-stock-seen:${branchId}`;
        const seen = readSeen(key);
        const fresh = items.filter((item) => !seen.includes(item.id));
        // Restocked items drop off the list, so they alert again next time.
        localStorage.setItem(key, JSON.stringify(items.map((item) => item.id)));
        if (fresh.length > 3) toast.error(`${fresh.length} items are low on stock. See Notifications.`);
        else fresh.forEach((item) => toast.error(`Low stock: ${item.name}, ${formatQuantity(item.quantity)} ${item.unit} left`));
    }, [items, branchId, enabled]);

    return items ?? [];
}
