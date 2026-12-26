'use client';

import Button from '@/components/ui/Button';
import ResourcePage from '@/components/operations/ResourcePage';
import { RowButton } from '@/components/operations/ui';
import { useOptions } from '@/components/operations/useOptions';
import { InventoryItem, operationsService, Recipe } from '@/lib/api/operations-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useAuthStore } from '@/lib/store/auth-store';
import { menuService } from '@/lib/api/menu-service';
import { MenuItem } from '@/lib/types';
import { formatRs } from '@/lib/utils/currency';

interface IngredientRow {
    inventoryItemId: string;
    quantity: string;
    unit: string;
}

const costOf = (row: Recipe) => row.ingredients.reduce((sum, item) => sum + (item.cost ?? 0), 0);

const loadMenu = async (branchId: string) => {
    const menu: MenuItem[] = [];
    // The menu API returns a limited page at a time.
    for (let page = 1, more = true; more; page++) {
        const result = await menuService.getMenuItemsPage({ branchId, page, limit: 100, excludeToppings: true });
        menu.push(...result.items);
        more = result.hasNextPage;
    }
    return menu;
};

export default function RecipesPage() {
    const branchId = useAuthStore((state) => state.selectedBranchId);
    const { data } = useLoad(
        async () => (branchId ? operationsService.list<InventoryItem>('inventory', branchId) : []),
        [branchId]
    );
    const items = data ?? [];
    const unitsOf = (id: string) => items.find((item) => item.id === id)?.recipeUnits ?? [];
    const menu = useOptions(loadMenu, (row) => ({ value: row.id, label: row.name }));

    return (
        <ResourcePage<Recipe>
            resource="recipes"
            title="Recipes"
            description="What goes into each dish, and what it costs you to make."
            noun="recipe"
            searchText={(row) => `${row.menuItem.name} ${row.ingredients.map((item) => item.inventoryItem.name).join(' ')}`}
            fields={[
                { name: 'menuItemId', label: 'Menu item', type: 'select', required: true, options: menu, wide: true },
                { name: 'instructions', label: 'Instructions', type: 'textarea' },
            ]}
            extraForm={{
                initial: (row): IngredientRow[] =>
                    row
                        ? (row as Recipe).ingredients.map((item) => ({ inventoryItemId: item.inventoryItemId, quantity: String(Number(item.quantity)), unit: item.unit }))
                        : [{ inventoryItemId: '', quantity: '', unit: '' }],
                toPayload: (value) => ({ ingredients: value }),
                render: (value, onChange) => {
                    const rows = (value as IngredientRow[] | null) ?? [];
                    const update = (index: number, change: Partial<IngredientRow>) =>
                        onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));
                    return (
                        <fieldset>
                            <legend className="mb-1 text-sm font-medium">Ingredients for one serving</legend>
                            {items.length === 0 && <p className="mb-2 text-sm text-[#5b6472]">Add items in Inventory first, then pick them here.</p>}
                            <p className="mb-2 text-sm text-[#5b6472]">Missing a unit such as slice or teaspoon? Set it up on the item in Inventory.</p>
                            <div className="space-y-2">
                                {rows.map((row, index) => (
                                    <div key={index} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                                        <select required aria-label={`Ingredient ${index + 1}`} value={row.inventoryItemId} onChange={(event) => update(index, { inventoryItemId: event.target.value, unit: unitsOf(event.target.value)[0] ?? '' })} className="h-11 w-full min-w-0 rounded-lg border px-3 text-sm sm:w-auto sm:flex-1">
                                            <option value="">Select...</option>
                                            {items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                                        </select>
                                        <input required type="number" min={0.001} step="any" placeholder="Qty" aria-label={`Quantity ${index + 1}`} value={row.quantity} onChange={(event) => update(index, { quantity: event.target.value })} className="h-11 w-24 rounded-lg border px-3 text-sm" />
                                        <select required aria-label={`Unit ${index + 1}`} value={row.unit} disabled={!row.inventoryItemId} onChange={(event) => update(index, { unit: event.target.value })} className="h-11 min-w-0 flex-1 rounded-lg border px-3 text-sm sm:w-32 sm:flex-none">
                                            <option value="">Unit...</option>
                                            {row.unit && !unitsOf(row.inventoryItemId).includes(row.unit) && <option value={row.unit}>{row.unit}</option>}
                                            {unitsOf(row.inventoryItemId).map((unit) => <option key={unit} value={unit}>{unit}</option>)}
                                        </select>
                                        <RowButton danger disabled={rows.length === 1} onClick={() => onChange(rows.filter((_, i) => i !== index))}>Remove</RowButton>
                                    </div>
                                ))}
                            </div>
                            <Button type="button" size="sm" variant="outline" className="mt-2" onClick={() => onChange([...rows, { inventoryItemId: '', quantity: '', unit: '' }])}>Add ingredient</Button>
                        </fieldset>
                    );
                },
            }}
            columns={[
                { label: 'Menu item', render: (row) => row.menuItem.name },
                { label: 'Ingredients', render: (row) => row.ingredients.map((item) => `${item.inventoryItem.name} ${Number(item.quantity)} ${item.unit}`).join(', ') },
                { label: 'Cost', numeric: true, render: (row) => formatRs(costOf(row)) },
                { label: 'Price', numeric: true, render: (row) => formatRs(row.menuItem.price) },
                {
                    label: 'Margin',
                    numeric: true,
                    render: (row) => {
                        const price = Number(row.menuItem.price);
                        return price > 0 ? `${Math.round(((price - costOf(row)) / price) * 100)}%` : '-';
                    },
                },
            ]}
        />
    );
}
