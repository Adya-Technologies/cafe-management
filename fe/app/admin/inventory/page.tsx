'use client';

import Badge from '@/components/ui/Badge';
import ConversionEditor, { ConversionRow } from '@/components/operations/ConversionEditor';
import ResourcePage from '@/components/operations/ResourcePage';
import StarterDataButton from '@/components/operations/StarterDataButton';
import { useOptions } from '@/components/operations/useOptions';
import { InventoryItem, operationsService, Supplier } from '@/lib/api/operations-service';
import { useAuthStore } from '@/lib/store/auth-store';
import { formatQuantity, STOCK_UNITS } from '@/lib/utils/units';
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

const toOptions = (values: string[]) => values.map((value) => ({ value, label: value }));
const CATEGORIES = toOptions([
    'Vegetables',
    'Fruits',
    'Meat & Fish',
    'Dairy & Eggs',
    'Rice, Flour & Grains',
    'Lentils & Beans',
    'Noodles & Pasta',
    'Spices & Herbs',
    'Oil & Ghee',
    'Sauces & Condiments',
    'Bakery',
    'Sugar & Sweeteners',
    'Tea & Coffee',
    'Cold Drinks & Water',
    'Alcohol & Beer',
    'Frozen',
    'Dry Fruits & Nuts',
    'Packaging & Disposables',
    'Cleaning & Fuel',
    'Other',
]);

const loadSuppliers = (branchId: string) => operationsService.list<Supplier>('suppliers', branchId);

export default function InventoryPage() {
    const branchId = useAuthStore((state) => state.selectedBranchId);
    const suppliers = useOptions(loadSuppliers, (row) => ({ value: row.id, label: row.name }));

    return (
        <ResourcePage<InventoryItem>
            resource="inventory"
            title="Inventory"
            description="Ingredients and supplies in this branch. Receiving a purchase adds to stock."
            noun="item"
            headerActions={({ run }) => (
                <StarterDataButton
                    label="Add starter items"
                    message="This adds common ingredients and supplies for a cafe in Nepal to this branch. Items you already have are kept, and only get typical recipe units if they have none. Costs are estimates and stock starts at 0, so update both to match yours."
                    disabled={!branchId}
                    onConfirm={() => run(() => operationsService.addStarterData('inventory', branchId as string), 'Starter items are in your inventory')}
                />
            )}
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
                { name: 'category', label: 'Category', type: 'select', options: CATEGORIES, keepSaved: true },
                { name: 'unit', label: 'Unit', type: 'select', required: true, options: STOCK_UNITS, keepSaved: true },
                { name: 'quantity', label: 'In stock', type: 'number', min: 0 },
                { name: 'reorderLevel', label: 'Reorder at', type: 'number', min: 0 },
                { name: 'unitCost', label: 'Cost per unit (Rs.)', type: 'number', min: 0 },
                { name: 'supplierId', label: 'Usual supplier', type: 'select', options: suppliers },
            ]}
            extraForm={{
                initial: (row): ConversionRow[] =>
                    ((row as InventoryItem | null)?.unitConversions ?? []).map((item) => ({ ...item, quantity: String(item.quantity) })),
                toPayload: (value) => ({ unitConversions: value }),
                render: (value, onChange, values) => (
                    <ConversionEditor
                        rows={(value as ConversionRow[] | null) ?? []}
                        onChange={onChange}
                        item={{ name: String(values.name ?? ''), category: String(values.category ?? ''), unit: String(values.unit ?? '') }}
                    />
                ),
            }}
            columns={[
                { label: 'Item', render: (row) => row.name },
                { label: 'Category', render: (row) => row.category || '-' },
                { label: 'In stock', numeric: true, render: (row) => `${formatQuantity(row.quantity)} ${row.unit}` },
                { label: 'Reorder at', numeric: true, render: (row) => Number(row.reorderLevel) },
                { label: 'Unit cost', numeric: true, render: (row) => formatRs(row.unitCost) },
                { label: 'Supplier', render: (row) => row.supplier?.name || '-' },
                { label: 'Status', render: (row) => <Badge variant={LEVELS[levelOf(row)].variant}>{LEVELS[levelOf(row)].label}</Badge> },
            ]}
        />
    );
}
