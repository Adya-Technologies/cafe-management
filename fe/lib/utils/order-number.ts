/** The short number people call an order by. It must read the same on every screen and printed bill. */
export const orderNumber = (order: { id: string; tokenNumber?: number | null }) =>
    order.tokenNumber ? String(order.tokenNumber) : order.id.slice(-6).toUpperCase();
