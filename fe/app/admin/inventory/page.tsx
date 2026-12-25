'use client';

import Badge from '@/components/ui/Badge';
import ResourcePage from '@/components/operations/ResourcePage';
import { useOptions } from '@/components/operations/useOptions';
import { InventoryItem, operationsService, Supplier } from '@/lib/api/operations-service';
import { formatRs } from '@/lib/utils/currency';

type Level = 'ok' | 'low' | 'out';

const levelOf = (row: InventoryItem): Level => {
    if (Number(row.quantity) <= 0) return 'out';
    return Number(row.quantity) <= Number(row.reorderLevel) ? 'low' : 'ok';
};
const LEVELS = {
    ok: { label: 'In stock', variant: 'success' },
    low: { label: 'Low stock', variant: 'warning' },
    out: { label: 'Out of stock', variant: 'danger' },
} as const;

const loadSuppliers = (branchId: string) => operationsService.list<Supplier>('suppliers', branchId);

export default function InventoryPage() {
    const suppliers = useOptions(loadSuppliers, (row) => ({ value: row.id, label: row.name }));

    return (
        <ResourcePage<InventoryItem>
            resource="inventory"
            title="Inventory"
            description="Ingredients and supplies in this branch. Receiving a purchase adds to stock."
            noun="item"
            searchText={(row) => `${row.name} ${row.category ?? ''} ${row.supplier?.name ?? ''}`}
            stats={(rows) => [
                { label: 'Items', value: rows.length, icon: 'box' },
                { label: 'Low stock', value: rows.filter((row) => levelOf(row) === 'low').length, icon: 'clock' },
                { label: 'Out of stock', value: rows.filter((row) => levelOf(row) === 'out').length, icon: 'close' },
                { label: 'Stock value', value: formatRs(rows.reduce((sum, row) => sum + Number(row.quantity) * Number(row.unitCost), 0)), icon: 'cash' },
            ]}
            filter={{
                label: 'All stock levels',
                options: Object.entries(LEVELS).map(([value, level]) => ({ value, label: level.label })),
                match: (row, value) => levelOf(row) === value,
            }}
            fields={[
                { name: 'name', label: 'Item name', required: true },
                { name: 'category', label: 'Category', placeholder: 'Meat, Dairy, Dry goods' },
                { name: 'unit', label: 'Unit', required: true, placeholder: 'kg, litre, piece' },
                { name: 'quantity', label: 'In stock', type: 'number', min: 0 },
                { name: 'reorderLevel', label: 'Reorder at', type: 'number', min: 0 },
                { name: 'unitCost', label: 'Cost per unit (Rs.)', type: 'number', min: 0 },
                { name: 'supplierId', label: 'Usual supplier', type: 'select', options: suppliers },
            ]}
            columns={[
                { label: 'Item', render: (row) => row.name },
                { label: 'Category', render: (row) => row.category || '-' },
                { label: 'In stock', numeric: true, render: (row) => `${Number(row.quantity)} ${row.unit}` },
                { label: 'Reorder at', numeric: true, render: (row) => Number(row.reorderLevel) },
                { label: 'Unit cost', numeric: true, render: (row) => formatRs(row.unitCost) },
                { label: 'Supplier', render: (row) => row.supplier?.name || '-' },
                { label: 'Status', render: (row) => <Badge variant={LEVELS[levelOf(row)].variant}>{LEVELS[levelOf(row)].label}</Badge> },
            ]}
        />
    );
}
