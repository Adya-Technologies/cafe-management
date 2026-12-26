import apiClient from './api-client';

export type ResourceName =
    | 'suppliers'
    | 'inventory'
    | 'purchases'
    | 'recipes'
    | 'reservations'
    | 'expenses'
    | 'offers';

export interface BaseRecord {
    id: string;
    branchId: string;
    createdAt: string;
}

interface NamedRef {
    id: string;
    name: string;
}

// Prisma sends decimals as strings, so amounts and quantities go through Number() before any maths.
export interface Supplier extends BaseRecord {
    name: string;
    contactName: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    panNumber: string | null;
    isActive: boolean;
}

/** 1 from = quantity to. */
export interface UnitConversion {
    from: string;
    quantity: number;
    to: string;
}

export interface InventoryItem extends BaseRecord {
    name: string;
    category: string | null;
    unit: string;
    quantity: string;
    reorderLevel: string;
    unitCost: string;
    unitConversions: UnitConversion[];
    /** Units a recipe can use for this item. */
    recipeUnits: string[];
    supplierId: string | null;
    supplier: NamedRef | null;
}

export interface Purchase extends BaseRecord {
    inventoryItemId: string;
    supplierId: string | null;
    quantity: string;
    unitCost: string;
    status: 'ORDERED' | 'RECEIVED' | 'CANCELLED';
    purchaseDate: string;
    billNumber: string | null;
    vatAmount: string;
    /** Null when bought on credit. */
    paymentMethod: string | null;
    notes: string | null;
    supplier: NamedRef | null;
    inventoryItem: NamedRef & { unit: string };
}

export interface Recipe extends BaseRecord {
    menuItemId: string;
    instructions: string | null;
    menuItem: NamedRef & { price: string };
    ingredients: {
        id: string;
        inventoryItemId: string;
        quantity: string;
        unit: string;
        /** For one serving, in Rs. Null when the unit cannot be converted. */
        cost: number | null;
        inventoryItem: NamedRef & { unit: string; unitCost: string };
    }[];
}

export type ReservationStatus = 'PENDING' | 'CONFIRMED' | 'SEATED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface Reservation extends BaseRecord {
    customerName: string;
    customerPhone: string;
    partySize: number;
    reservedAt: string;
    status: ReservationStatus;
    notes: string | null;
    tableId: string | null;
    table: { id: string; label: string } | null;
}

export interface Expense extends BaseRecord {
    title: string;
    category: string;
    amount: string;
    paymentMethod: string;
    spentAt: string;
    billNumber: string | null;
    vatAmount: string;
    notes: string | null;
}

export interface Offer extends BaseRecord {
    code: string;
    name: string;
    type: 'PERCENT' | 'FIXED';
    value: string;
    minOrder: string;
    startsAt: string | null;
    endsAt: string | null;
    isActive: boolean;
}

export interface Customer {
    id: string;
    name: string;
    phone: string;
    orders: number;
    spent: number;
    lastOrderAt: string;
}

const branchParams = (branchId?: string | null) => ({ params: branchId ? { branchId } : {} });

export const operationsService = {
    async list<T>(resource: ResourceName, branchId?: string | null): Promise<T[]> {
        return (await apiClient.get<T[]>(`/operations/${resource}`, branchParams(branchId))).data;
    },
    async create(resource: ResourceName, data: Record<string, unknown>) {
        await apiClient.post(`/operations/${resource}`, data);
    },
    async update(resource: ResourceName, id: string, data: Record<string, unknown>) {
        await apiClient.put(`/operations/${resource}/${id}`, data);
    },
    async remove(resource: ResourceName, id: string) {
        await apiClient.delete(`/operations/${resource}/${id}`);
    },
    async suggestUnits(item: { name: string; category: string; unit: string }) {
        return (await apiClient.post<{ source: 'ai' | 'typical' | 'none'; conversions: UnitConversion[]; understoodAs: string }>('/operations/units/suggest', item)).data;
    },
    /** Items at or below their reorder level. */
    async lowStock(branchId: string): Promise<InventoryItem[]> {
        return (await apiClient.get<InventoryItem[]>('/operations/low-stock', branchParams(branchId))).data;
    },
    /** Adds the built-in Nepal cafe catalogue to a branch, skipping what it already has. */
    async addStarterData(kind: 'inventory' | 'menu', branchId: string): Promise<number> {
        return (await apiClient.post<{ added: number }>(`/operations/starter/${kind}`, { branchId })).data.added;
    },
    async setPurchaseStatus(id: string, status: 'RECEIVED' | 'CANCELLED') {
        await apiClient.put(`/operations/purchases/${id}/status`, { status });
    },
    async customers(branchId?: string | null): Promise<Customer[]> {
        return (await apiClient.get<Customer[]>('/operations/customers', branchParams(branchId))).data;
    },
};

export const errorMessage = (error: unknown, fallback: string) =>
    (error as { message?: string } | null)?.message || fallback;
