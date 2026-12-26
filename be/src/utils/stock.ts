import { Prisma } from '@prisma/client';
import { toStockUnit } from './units';

/** Names the cause of the stock changes that follow in this transaction, for the stock ledger. */
export const nameStockChange = (tx: Prisma.TransactionClient, source: 'SALE' | 'PURCHASE', id: string) =>
    tx.$executeRaw`SELECT set_config('app.stock_ref', ${`${source}:${id}`}, true)`;

/**
 * Takes a completed order's ingredients out of stock, using each dish's recipe.
 * Dishes without a recipe use nothing. Only the order's own branch is touched, so a
 * dish shared from another branch does not reduce that branch's stock.
 * Call it once per order, in the transaction that completes the order.
 */
export async function deductOrderStock(tx: Prisma.TransactionClient, orderId: string) {
    const order = await tx.order.findUniqueOrThrow({
        where: { id: orderId },
        select: {
            branchId: true,
            orderItems: {
                select: {
                    quantity: true,
                    menuItem: { select: { recipe: { select: { ingredients: { include: { inventoryItem: { select: { unit: true, unitConversions: true } } } } } } } },
                },
            },
        },
    });

    const used = new Map<string, Prisma.Decimal>();
    for (const item of order.orderItems)
        for (const ingredient of item.menuItem.recipe?.ingredients ?? []) {
            const perServing = toStockUnit(ingredient.quantity, ingredient.unit, ingredient.inventoryItem);
            if (!perServing) {
                // Saving an item checks this, so it should not happen. Never block a sale over it.
                console.warn(`[stock] no conversion from ${ingredient.unit} for inventory item ${ingredient.inventoryItemId}`);
                continue;
            }
            const amount = perServing.mul(item.quantity);
            used.set(ingredient.inventoryItemId, amount.add(used.get(ingredient.inventoryItemId) ?? 0));
        }

    if (used.size) await nameStockChange(tx, 'SALE', orderId);
    // A fixed order stops two orders completing at once from deadlocking. Stock stops at zero:
    // the recorded amount can be lower than what the kitchen really had.
    for (const [id, amount] of [...used].sort(([a], [b]) => a.localeCompare(b)))
        await tx.$executeRaw`
            UPDATE "InventoryItem"
            SET "quantity" = GREATEST("quantity" - ${amount}, 0), "updatedAt" = ${new Date()}
            WHERE "id" = ${id} AND "branchId" = ${order.branchId}`;
}
