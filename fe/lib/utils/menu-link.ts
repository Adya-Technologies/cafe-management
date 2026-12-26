import { Order } from '../types';

/** The menu an order came from, keeping its table so the next order reaches the same one. */
export const menuLink = (order: Order) => {
    const menu = `/menu/${order.branchId}`;
    if (!order.tableId) return menu;
    return `${menu}?${new URLSearchParams({ table: order.tableId, t: order.table?.label ?? '' })}`;
};
