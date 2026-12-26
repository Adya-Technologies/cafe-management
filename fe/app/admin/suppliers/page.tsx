'use client';

import Badge from '@/components/ui/Badge';
import ResourcePage from '@/components/operations/ResourcePage';
import { Supplier } from '@/lib/api/operations-service';

export default function SuppliersPage() {
    return (
        <ResourcePage<Supplier>
            resource="suppliers"
            title="Suppliers"
            description="Who you buy ingredients and supplies from."
            noun="supplier"
            searchText={(row) => `${row.name} ${row.contactName ?? ''} ${row.phone ?? ''} ${row.email ?? ''}`}
            fields={[
                { name: 'name', label: 'Supplier name', required: true },
                { name: 'contactName', label: 'Contact person' },
                { name: 'phone', label: 'Phone', type: 'tel' },
                { name: 'email', label: 'Email', type: 'email' },
                { name: 'panNumber', label: 'PAN/VAT number' },
                { name: 'address', label: 'Address' },
                { name: 'isActive', label: 'Active supplier', type: 'checkbox' },
            ]}
            columns={[
                { label: 'Supplier', render: (row) => row.name },
                { label: 'Contact', render: (row) => row.contactName || '-' },
                { label: 'Phone', render: (row) => row.phone || '-' },
                { label: 'Email', render: (row) => row.email || '-' },
                { label: 'Status', render: (row) => <Badge variant={row.isActive ? 'success' : 'default'}>{row.isActive ? 'Active' : 'Inactive'}</Badge> },
            ]}
        />
    );
}
