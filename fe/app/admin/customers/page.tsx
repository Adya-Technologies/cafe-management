'use client';

import { useState } from 'react';
import LoadState from '@/components/operations/LoadState';
import { DataTable, PageHeader, StatCards } from '@/components/operations/ui';
import { operationsService } from '@/lib/api/operations-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useAuthStore } from '@/lib/store/auth-store';
import { formatRs } from '@/lib/utils/currency';
import { formatDate } from '@/lib/utils/format';

export default function CustomersPage() {
    const branchId = useAuthStore((state) => state.selectedBranchId);
    const { data, failed, reload } = useLoad(() => operationsService.customers(branchId), [branchId]);
    const [query, setQuery] = useState('');
    const needle = query.trim().toLowerCase();

    return (
        <div>
            <PageHeader title="Customers" description="Built from your orders: anyone who gave a name or phone number." />
            {!data ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <>
                    <StatCards stats={[
                        { label: 'Customers', value: data.length, icon: 'users' },
                        { label: 'Returning', value: data.filter((row) => row.orders > 1).length, icon: 'trend' },
                        { label: 'Total spent', value: formatRs(data.reduce((sum, row) => sum + row.spent, 0)), icon: 'cash' },
                    ]} />
                    <section className="panel">
                        <div className="border-b border-[#e5e8ec] p-3">
                            <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search customers" aria-label="Search customers" className="h-10 w-full rounded-lg border px-3 text-sm sm:max-w-xs" />
                        </div>
                        <DataTable
                            rows={data.filter((row) => `${row.name} ${row.phone}`.toLowerCase().includes(needle))}
                            empty={data.length ? 'Nothing matches your search.' : 'No customers yet. They appear here once an order has a name or phone number.'}
                            columns={[
                                { label: 'Customer', render: (row) => row.name || 'No name given' },
                                { label: 'Phone', render: (row) => row.phone || '-' },
                                { label: 'Orders', numeric: true, render: (row) => row.orders },
                                { label: 'Spent', numeric: true, render: (row) => formatRs(row.spent) },
                                { label: 'Last order', render: (row) => formatDate(row.lastOrderAt, 'd MMM yyyy') },
                            ]}
                        />
                    </section>
                </>
            )}
        </div>
    );
}
