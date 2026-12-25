'use client';

import TablesManager from '@/components/admin/TablesManager';
import { useAuthStore } from '@/lib/store/auth-store';

export default function TablesPage() {
    const branchId = useAuthStore((state) => state.selectedBranchId);
    if (!branchId) return <p className="panel p-4 text-sm">Add a branch first. Tables belong to a branch.</p>;
    return <TablesManager branchId={branchId} />;
}
