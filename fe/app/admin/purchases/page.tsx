'use client';

import Badge from '@/components/ui/Badge';
import ResourcePage, { toDateInput } from '@/components/operations/ResourcePage';
import { RowButton } from '@/components/operations/ui';
import { useOptions } from '@/components/operations/useOptions';
import { InventoryItem, operationsService, Purchase, Supplier } from '@/lib/api/operations-service';
import { formatRs } from '@/lib/utils/currency';
import { formatDate } from '@/lib/utils/format';
import { paymentLabel, paymentOptions } from '@/lib/utils/payment-methods';

const STATUS = {
    ORDERED: { label: 'Ordered', variant: 'warning' },
    RECEIVED: { label: 'Received', variant: 'success' },
    CANCELLED: { label: 'Cancelled', variant: 'default' },
} as const;

const totalOf = (row: Purchase) => Number(row.quantity) * Number(row.unitCost) + Number(row.vatAmount);
const loadItems = (branchId: string) => operationsService.list<InventoryItem>('inventory', branchId);
const loadSuppliers = (branchId: string) => operationsService.list<Supplier>('suppliers', branchId);

export default function PurchasesPage() {
    const items = useOptions(loadItems, (row) => ({ value: row.id, label: `${row.name} (${row.unit})` }));
    const suppliers = useOptions(loadSuppliers, (row) => ({ value: row.id, label: row.name }));

    return (
        <ResourcePage<Purchase>
            resource="purchases"
            title="Purchases"
            description="Mark a purchase as received to add it to your stock and your books."
            noun="purchase"
            searchText={(row) => `${row.inventoryItem.name} ${row.supplier?.name ?? ''} ${row.notes ?? ''}`}
            stats={(rows) => {
                const open = rows.filter((row) => row.status === 'ORDERED');
                const received = rows.filter((row) => row.status === 'RECEIVED');
                return [
                    { label: 'Waiting for delivery', value: open.length, icon: 'truck' },
                    { label: 'Value on order', value: formatRs(open.reduce((sum, row) => sum + totalOf(row), 0)), icon: 'cash' },
                    { label: 'Received', value: received.length, icon: 'check' },
                    { label: 'Spent on received', value: formatRs(received.reduce((sum, row) => sum + totalOf(row), 0)), icon: 'wallet' },
                ];
            }}
            filter={{
                label: 'All statuses',
                options: Object.entries(STATUS).map(([value, status]) => ({ value, label: status.label })),
                match: (row, value) => row.status === value,
            }}
            fields={[
                { name: 'inventoryItemId', label: 'Item', type: 'select', required: true, options: items },
                { name: 'supplierId', label: 'Supplier', type: 'select', options: suppliers },
                { name: 'quantity', label: 'Quantity', type: 'number', required: true, min: 0.001 },
                { name: 'unitCost', label: 'Cost per unit (Rs.)', type: 'number', required: true, min: 0 },
                { name: 'purchaseDate', label: 'Purchase date', type: 'date', required: true, initial: toDateInput(new Date()) },
                { name: 'paymentMethod', label: 'Paid on delivery by (None = pay the supplier later)', type: 'select', options: paymentOptions },
                { name: 'vatAmount', label: 'VAT on the bill, on top of the cost (Rs.)', type: 'number', min: 0 },
                { name: 'billNumber', label: 'Bill number' },
                { name: 'notes', label: 'Notes', type: 'textarea' },
            ]}
            columns={[
                { label: 'Item', render: (row) => row.inventoryItem.name },
                { label: 'Supplier', render: (row) => row.supplier?.name || '-' },
                { label: 'Date', render: (row) => formatDate(row.purchaseDate, 'd MMM yyyy') },
                { label: 'Quantity', numeric: true, render: (row) => `${Number(row.quantity)} ${row.inventoryItem.unit}` },
                { label: 'Total', numeric: true, render: (row) => formatRs(totalOf(row)) },
                { label: 'Paid by', render: (row) => (row.paymentMethod ? paymentLabel(row.paymentMethod) : 'On credit') },
                { label: 'Status', render: (row) => <Badge variant={STATUS[row.status].variant}>{STATUS[row.status].label}</Badge> },
            ]}
            canEdit={(row) => row.status === 'ORDERED'}
            canDelete={(row) => row.status !== 'RECEIVED'}
            rowActions={(row, { run }) =>
                row.status === 'ORDERED' && (
                    <>
                        <RowButton onClick={() => void run(() => operationsService.setPurchaseStatus(row.id, 'RECEIVED'), 'Received and added to stock')}>Receive</RowButton>
                        <RowButton onClick={() => void run(() => operationsService.setPurchaseStatus(row.id, 'CANCELLED'), 'Purchase cancelled')}>Cancel</RowButton>
                    </>
                )
            }
        />
    );
}
