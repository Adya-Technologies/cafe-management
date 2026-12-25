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
    isActive: boolean;
}

export interface InventoryItem extends BaseRecord {
    name: string;
    category: string | null;
    unit: string;
    quantity: string;
    reorderLevel: string;
    unitCost: string;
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
    async setPurchaseStatus(id: string, status: 'RECEIVED' | 'CANCELLED') {
        await apiClient.put(`/operations/purchases/${id}/status`, { status });
    },
    async customers(branchId?: string | null): Promise<Customer[]> {
        return (await apiClient.get<Customer[]>('/operations/customers', branchParams(branchId))).data;
    },
};

export const errorMessage = (error: unknown, fallback: string) =>
    (error as { message?: string } | null)?.message || fallback;
