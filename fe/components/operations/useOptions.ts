import { useEffect, useState } from 'react';
import { useAuthStore } from '@/lib/store/auth-store';
import type { Option } from './ResourcePage';

/** Loads the choices for a dropdown for the current branch. A failed load leaves the list empty. */
export function useOptions<T>(load: (branchId: string) => Promise<T[]>, toOption: (row: T) => Option): Option[] {
    const branchId = useAuthStore((state) => state.selectedBranchId);
    const [options, setOptions] = useState<Option[]>([]);

    useEffect(() => {
        if (!branchId) return;
        let current = true;
        load(branchId)
            .then((rows) => current && setOptions(rows.map(toOption)))
            .catch(() => current && setOptions([]));
        return () => {
            current = false;
        };
        // The loaders are module-level functions, so only the branch can change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [branchId]);

    return options;
}
