import { Prisma } from '@prisma/client';
import prisma from '../../config/database';

/** Thrown for anything the caller can fix; the controller maps `status` to the HTTP response. */
export class OperationsError extends Error {
    constructor(message: string, public status = 400) {
        super(message);
    }
}

export interface Scope {
    tenantId: string;
    /** undefined = every branch of the tenant (admins); otherwise only these branches. */
    allowedBranchIds?: string[];
}

type FieldType = 'string' | 'number' | 'int' | 'date' | 'boolean' | 'ref';

interface FieldDef {
    type: FieldType;
    label: string;
    required?: boolean;
    min?: number;
    max?: number;
    oneOf?: readonly string[];
    /** Optional format check for string fields. */
    format?: 'email' | 'phone';
    /** For type "ref": the Prisma delegate the id must exist in, within the same branch. */
    ref?: 'supplier' | 'inventoryItem' | 'menuItem' | 'table';
}

// Pragmatic, permissive patterns: reject obvious junk without blocking valid input.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^[+]?[0-9().\s-]{7,20}$/;

interface ResourceDef {
    model: 'supplier' | 'inventoryItem' | 'purchase' | 'recipe' | 'reservation' | 'expense' | 'offer';
    label: string;
    fields: Record<string, FieldDef>;
    include?: object;
    orderBy: object;
}

const PAYMENT_METHODS = ['CASH_PAYMENT', 'CREDIT_CARD', 'DEBIT_CARD', 'FONEPAY', 'UPI'] as const;
const name = { select: { id: true, name: true } };

export const RESOURCES: Record<string, ResourceDef> = {
    suppliers: {
        model: 'supplier',
        label: 'Supplier',
        fields: {
            name: { type: 'string', label: 'Name', required: true },
            contactName: { type: 'string', label: 'Contact person' },
            phone: { type: 'string', label: 'Phone', format: 'phone' },
            email: { type: 'string', label: 'Email', format: 'email' },
            address: { type: 'string', label: 'Address' },
            isActive: { type: 'boolean', label: 'Active' },
        },
        orderBy: { name: 'asc' },
    },
    inventory: {
        model: 'inventoryItem',
        label: 'Inventory item',
        fields: {
            name: { type: 'string', label: 'Name', required: true },
            category: { type: 'string', label: 'Category' },
            unit: { type: 'string', label: 'Unit', required: true },
            quantity: { type: 'number', label: 'In stock', min: 0 },
            reorderLevel: { type: 'number', label: 'Reorder level', min: 0 },
            unitCost: { type: 'number', label: 'Unit cost', min: 0 },
            supplierId: { type: 'ref', label: 'Supplier', ref: 'supplier' },
        },
        include: { supplier: name },
        orderBy: { name: 'asc' },
    },
    purchases: {
        model: 'purchase',
        label: 'Purchase',
        fields: {
            inventoryItemId: { type: 'ref', label: 'Item', required: true, ref: 'inventoryItem' },
            supplierId: { type: 'ref', label: 'Supplier', ref: 'supplier' },
            quantity: { type: 'number', label: 'Quantity', required: true, min: 0.001 },
            unitCost: { type: 'number', label: 'Unit cost', required: true, min: 0 },
            purchaseDate: { type: 'date', label: 'Purchase date', required: true },
            notes: { type: 'string', label: 'Notes' },
        },
        include: { supplier: name, inventoryItem: { select: { id: true, name: true, unit: true } } },
        orderBy: { purchaseDate: 'desc' },
    },
    recipes: {
        model: 'recipe',
        label: 'Recipe',
        fields: {
            menuItemId: { type: 'ref', label: 'Menu item', required: true, ref: 'menuItem' },
            instructions: { type: 'string', label: 'Instructions' },
        },
        include: {
            menuItem: { select: { id: true, name: true, price: true } },
            ingredients: {
                include: { inventoryItem: { select: { id: true, name: true, unit: true, unitCost: true } } },
            },
        },
        orderBy: { createdAt: 'desc' },
    },
    reservations: {
        model: 'reservation',
        label: 'Reservation',
        fields: {
            customerName: { type: 'string', label: 'Guest name', required: true },
            customerPhone: { type: 'string', label: 'Phone', required: true, format: 'phone' },
            partySize: { type: 'int', label: 'Guests', required: true, min: 1, max: 500 },
            reservedAt: { type: 'date', label: 'Date and time', required: true },
            tableId: { type: 'ref', label: 'Table', ref: 'table' },
            status: {
                type: 'string',
                label: 'Status',
                oneOf: ['PENDING', 'CONFIRMED', 'SEATED', 'COMPLETED', 'CANCELLED', 'NO_SHOW'],
            },
            notes: { type: 'string', label: 'Notes' },
        },
        include: { table: { select: { id: true, label: true } } },
        orderBy: { reservedAt: 'desc' },
    },
    expenses: {
        model: 'expense',
        label: 'Expense',
        fields: {
            title: { type: 'string', label: 'Title', required: true },
            category: { type: 'string', label: 'Category', required: true },
            amount: { type: 'number', label: 'Amount', required: true, min: 0.01 },
            paymentMethod: { type: 'string', label: 'Paid by', oneOf: PAYMENT_METHODS },
            spentAt: { type: 'date', label: 'Date', required: true },
            notes: { type: 'string', label: 'Notes' },
        },
        orderBy: { spentAt: 'desc' },
    },
    offers: {
        model: 'offer',
        label: 'Offer',
        fields: {
            code: { type: 'string', label: 'Code', required: true },
            name: { type: 'string', label: 'Name', required: true },
            type: { type: 'string', label: 'Discount type', oneOf: ['PERCENT', 'FIXED'] },
            value: { type: 'number', label: 'Discount', required: true, min: 0.01 },
            minOrder: { type: 'number', label: 'Minimum order', min: 0 },
            startsAt: { type: 'date', label: 'Starts' },
            endsAt: { type: 'date', label: 'Ends' },
            isActive: { type: 'boolean', label: 'Active' },
        },
        orderBy: { createdAt: 'desc' },
    },
};

const MAX_NUMBER = 99_999_999;

const parseField = (def: FieldDef, raw: unknown) => {
    const empty = raw === null || raw === '' || (typeof raw === 'string' && !raw.trim());
    if (empty) {
        if (def.required) throw new OperationsError(`${def.label} is required`);
        return null;
    }
    switch (def.type) {
        case 'number':
        case 'int': {
            const value = typeof raw === 'number' || typeof raw === 'string' ? Number(raw) : NaN;
            if (!Number.isFinite(value) || Math.abs(value) > MAX_NUMBER)
                throw new OperationsError(`${def.label} must be a number`);
            if (def.type === 'int' && !Number.isInteger(value))
                throw new OperationsError(`${def.label} must be a whole number`);
            if (def.min !== undefined && value < def.min)
                throw new OperationsError(`${def.label} must be at least ${def.min}`);
            if (def.max !== undefined && value > def.max)
                throw new OperationsError(`${def.label} must be at most ${def.max}`);
            return value;
        }
        case 'date': {
            const value = new Date(String(raw));
            if (Number.isNaN(value.getTime())) throw new OperationsError(`${def.label} is not a valid date`);
            return value;
        }
        case 'boolean':
            if (typeof raw !== 'boolean') throw new OperationsError(`${def.label} must be true or false`);
            return raw;
        default: {
            if (typeof raw !== 'string') throw new OperationsError(`${def.label} must be text`);
            const value = raw.trim();
            if (value.length > 2000) throw new OperationsError(`${def.label} is too long`);
            if (def.oneOf && !def.oneOf.includes(value)) throw new OperationsError(`${def.label} is not valid`);
            if (def.format === 'email' && !EMAIL_RE.test(value))
                throw new OperationsError(`${def.label} must be a valid email address`);
            if (def.format === 'phone' && !PHONE_RE.test(value))
                throw new OperationsError(`${def.label} must be a valid phone number`);
            return value;
        }
    }
};

/** Columns with a database default can't be set to null, so an emptied field falls back to it. */
const DEFAULTS_WHEN_EMPTY: Record<string, unknown> = {
    quantity: 0,
    reorderLevel: 0,
    minOrder: 0,
    unitCost: 0,
};

export class OperationsService {
    // Every resource shares the same tenant/branch columns, so one loosely typed delegate serves all.
    private static delegate(db: Prisma.TransactionClient | typeof prisma, model: string): any {
        return (db as any)[model];
    }

    static resource(key: string): ResourceDef {
        if (!Object.prototype.hasOwnProperty.call(RESOURCES, key))
            throw new OperationsError('Unknown resource', 404);
        return RESOURCES[key];
    }

    private static scopeWhere(scope: Scope, branchId?: string) {
        if (branchId && scope.allowedBranchIds && !scope.allowedBranchIds.includes(branchId))
            throw new OperationsError('Forbidden: Not your branch', 403);
        return {
            tenantId: scope.tenantId,
            ...(branchId
                ? { branchId }
                : scope.allowedBranchIds
                  ? { branchId: { in: scope.allowedBranchIds } }
                  : {}),
        };
    }

    private static async parse(def: ResourceDef, body: Record<string, unknown>, scope: Scope, branchId: string, partial: boolean) {
        const data: Record<string, unknown> = {};
        for (const [key, field] of Object.entries(def.fields)) {
            if (body[key] === undefined) {
                if (field.required && !partial) throw new OperationsError(`${field.label} is required`);
                continue;
            }
            const value = parseField(field, body[key]);
            if (value === null && key in DEFAULTS_WHEN_EMPTY) data[key] = DEFAULTS_WHEN_EMPTY[key];
            else if (value === null && (field.oneOf || field.type === 'boolean')) continue;
            else data[key] = value;

            if (field.ref && value) {
                const branchFilter =
                    field.ref === 'menuItem'
                        ? { OR: [{ branchId }, { sharedBranchIds: { has: branchId } }] }
                        : { branchId };
                const found = await this.delegate(prisma, field.ref).findFirst({
                    where: { id: value, tenantId: scope.tenantId, ...branchFilter },
                    select: { id: true },
                });
                if (!found) throw new OperationsError(`${field.label} was not found in this branch`);
            }
        }
        if (typeof data.code === 'string') data.code = data.code.toUpperCase();
        return data;
    }

    private static checkOffer(offer: { type?: unknown; value?: unknown; startsAt?: unknown; endsAt?: unknown }) {
        if ((offer.type ?? 'PERCENT') === 'PERCENT' && Number(offer.value) > 100)
            throw new OperationsError('A percentage discount cannot be more than 100');
        if (offer.startsAt && offer.endsAt && (offer.startsAt as Date) > (offer.endsAt as Date))
            throw new OperationsError('The end date must be after the start date');
    }

    private static async parseIngredients(raw: unknown, scope: Scope, branchId: string) {
        if (!Array.isArray(raw) || raw.length === 0) throw new OperationsError('Add at least one ingredient');
        const rows = raw.map((row) => ({
            inventoryItemId: String(row?.inventoryItemId ?? ''),
            quantity: parseField({ type: 'number', label: 'Ingredient quantity', required: true, min: 0.001 }, row?.quantity ?? null) as number,
        }));
        const ids = [...new Set(rows.map((row) => row.inventoryItemId))];
        if (ids.length !== rows.length) throw new OperationsError('Each ingredient can only be added once');
        const count = await prisma.inventoryItem.count({
            where: { id: { in: ids }, tenantId: scope.tenantId, branchId },
        });
        if (count !== ids.length) throw new OperationsError('An ingredient was not found in this branch');
        return rows;
    }

    static async list(key: string, scope: Scope, branchId?: string) {
        const def = this.resource(key);
        return this.delegate(prisma, def.model).findMany({
            where: this.scopeWhere(scope, branchId),
            include: def.include,
            orderBy: def.orderBy,
        });
    }

    static async create(key: string, scope: Scope, body: Record<string, unknown>) {
        const def = this.resource(key);
        const branchId = typeof body.branchId === 'string' ? body.branchId : '';
        if (!branchId) throw new OperationsError('Select a branch first');
        this.scopeWhere(scope, branchId);
        const branch = await prisma.branch.findFirst({ where: { id: branchId, tenantId: scope.tenantId } });
        if (!branch) throw new OperationsError('Branch not found', 404);

        const data = await this.parse(def, body, scope, branchId, false);
        if (def.model === 'offer') this.checkOffer(data);
        if (def.model === 'recipe')
            data.ingredients = { create: await this.parseIngredients(body.ingredients, scope, branchId) };

        return this.delegate(prisma, def.model).create({
            data: { ...data, branchId, tenantId: scope.tenantId },
            include: def.include,
        });
    }

    private static async find(def: ResourceDef, scope: Scope, id: string) {
        const row = await this.delegate(prisma, def.model).findFirst({
            where: { id, ...this.scopeWhere(scope) },
        });
        if (!row) throw new OperationsError(`${def.label} not found`, 404);
        return row;
    }

    static async update(key: string, scope: Scope, id: string, body: Record<string, unknown>) {
        const def = this.resource(key);
        const row = await this.find(def, scope, id);
        if (def.model === 'purchase' && row.status !== 'ORDERED')
            throw new OperationsError('Only open purchases can be edited');

        const data = await this.parse(def, body, scope, row.branchId, true);
        if (def.model === 'offer') this.checkOffer({ ...row, ...data });
        if (def.model === 'recipe' && body.ingredients !== undefined)
            data.ingredients = {
                deleteMany: {},
                create: await this.parseIngredients(body.ingredients, scope, row.branchId),
            };

        if (def.model === 'purchase') {
            // Guard against someone receiving it between the read above and this write.
            const { count } = await prisma.purchase.updateMany({ where: { id, status: 'ORDERED' }, data });
            if (count === 0) throw new OperationsError('Only open purchases can be edited');
            return prisma.purchase.findUnique({ where: { id }, include: def.include });
        }
        return this.delegate(prisma, def.model).update({ where: { id }, data, include: def.include });
    }

    static async remove(key: string, scope: Scope, id: string) {
        const def = this.resource(key);
        const row = await this.find(def, scope, id);
        if (def.model === 'purchase' && row.status === 'RECEIVED')
            throw new OperationsError('A received purchase is part of your stock history and cannot be deleted');
        await this.delegate(prisma, def.model).delete({ where: { id } });
        return { message: `${def.label} deleted` };
    }

    /** Receiving a purchase adds it to stock exactly once and updates the item's latest cost. */
    static async setPurchaseStatus(scope: Scope, id: string, status: unknown) {
        if (status !== 'RECEIVED' && status !== 'CANCELLED') throw new OperationsError('Status is not valid');
        const def = RESOURCES.purchases;
        const row = await this.find(def, scope, id);

        return prisma.$transaction(async (tx) => {
            const { count } = await tx.purchase.updateMany({
                where: { id, status: 'ORDERED' },
                data: { status, receivedAt: status === 'RECEIVED' ? new Date() : null },
            });
            if (count === 0) throw new OperationsError('This purchase is already closed');
            const purchase = await tx.purchase.findUniqueOrThrow({ where: { id }, include: def.include });
            if (status === 'RECEIVED')
                await tx.inventoryItem.update({
                    where: { id: row.inventoryItemId },
                    data: { quantity: { increment: purchase.quantity }, unitCost: purchase.unitCost },
                });
            return purchase;
        });
    }

    /** Customers come from order history: one row per phone number, or per name when no phone was given. */
    static async customers(scope: Scope, branchId?: string) {
        const groups = await prisma.order.groupBy({
            by: ['customerPhone', 'customerName', 'status'],
            where: {
                ...this.scopeWhere(scope, branchId),
                OR: [{ customerPhone: { not: null } }, { customerName: { not: null } }],
            },
            _count: { _all: true },
            _sum: { totalAmount: true },
            _max: { createdAt: true },
        });

        const customers = new Map<string, { id: string; name: string; phone: string; orders: number; spent: number; lastOrderAt: Date }>();
        for (const group of groups) {
            const phone = group.customerPhone?.trim() || '';
            const customerName = group.customerName?.trim() || '';
            if (!phone && !customerName) continue;
            const id = phone ? `p:${phone}` : `n:${customerName.toLowerCase()}`;
            const last = group._max.createdAt as Date;
            const entry = customers.get(id) || { id, name: customerName, phone, orders: 0, spent: 0, lastOrderAt: last };
            entry.orders += group._count._all;
            if (group.status === 'COMPLETED') entry.spent += Number(group._sum.totalAmount || 0);
            if (last >= entry.lastOrderAt) {
                entry.lastOrderAt = last;
                entry.name = customerName || entry.name;
            }
            customers.set(id, entry);
        }
        return [...customers.values()].sort((a, b) => b.lastOrderAt.getTime() - a.lastOrderAt.getTime());
    }
}
