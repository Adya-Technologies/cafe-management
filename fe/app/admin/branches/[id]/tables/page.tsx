'use client';

import { useParams } from 'next/navigation';
import TablesManager from '@/components/admin/TablesManager';

export default function BranchTablesPage() {
    const { id } = useParams<{ id: string }>();
    return <TablesManager branchId={id} />;
}
