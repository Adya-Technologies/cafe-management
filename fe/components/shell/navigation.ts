import { UserRole } from '@/lib/types';
import type { IconName } from './Icon';

export interface NavItem {
    name: string;
    href: string;
    icon: IconName;
    roles: UserRole[];
    children?: { name: string; href: string; roles?: UserRole[] }[];
}

export interface NavGroup {
    title: string;
    items: NavItem[];
}

const { ADMIN, SUPER_ADMIN, MANAGER, EMPLOYEE } = UserRole;
const admins = [ADMIN, SUPER_ADMIN];
const managers = [...admins, MANAGER];
const everyone = [...managers, EMPLOYEE];

const groups: NavGroup[] = [
    {
        title: 'Main',
        items: [
            { name: 'Dashboard', href: '/admin', icon: 'home', roles: admins },
            { name: 'Dashboard', href: '/staff', icon: 'home', roles: [MANAGER, EMPLOYEE] },
            { name: 'POS / Order Taking', href: '/staff/orders', icon: 'pos', roles: everyone },
            { name: 'Collect Payment', href: '/staff/payments', icon: 'cash', roles: everyone },
            { name: 'Orders', href: '/admin/orders', icon: 'orders', roles: managers },
            { name: 'Reservations', href: '/admin/reservations', icon: 'calendar', roles: managers },
            { name: 'Tables', href: '/admin/tables', icon: 'table', roles: managers },
        ],
    },
    {
        title: 'Restaurant',
        items: [
            {
                name: 'Menu Management',
                href: '/admin/menu',
                icon: 'menu',
                roles: managers,
                children: [
                    { name: 'Menu Items', href: '/admin/menu' },
                    { name: 'Categories', href: '/admin/category' },
                ],
            },
            { name: 'Kitchen', href: '/staff/kitchen', icon: 'flame', roles: everyone },
            { name: 'Customers', href: '/admin/customers', icon: 'users', roles: managers },
            { name: 'Staff & Employees', href: '/admin/employees', icon: 'staff', roles: managers },
            { name: 'Branches', href: '/admin/branches', icon: 'shop', roles: admins },
        ],
    },
    {
        title: 'Inventory',
        items: [
            { name: 'Inventory', href: '/admin/inventory', icon: 'box', roles: managers },
            { name: 'Suppliers', href: '/admin/suppliers', icon: 'truck', roles: managers },
            { name: 'Purchases', href: '/admin/purchases', icon: 'bag', roles: managers },
            { name: 'Recipes', href: '/admin/recipes', icon: 'book', roles: managers },
        ],
    },
    {
        title: 'Finance',
        items: [
            { name: 'Payments', href: '/admin/payments', icon: 'card', roles: managers },
            { name: 'Expenses', href: '/admin/expenses', icon: 'wallet', roles: managers },
            {
                name: 'Accounting',
                href: '/admin/accounting',
                icon: 'book',
                roles: managers,
                children: [
                    { name: 'Overview', href: '/admin/accounting/overview' },
                    { name: 'Money Owed', href: '/admin/accounting/owed' },
                    { name: 'Financial Reports', href: '/admin/accounting/reports' },
                    { name: 'Journal', href: '/admin/accounting/journal' },
                    { name: 'Accounts', href: '/admin/accounting/accounts' },
                    { name: 'Accounting Settings', href: '/admin/accounting/settings', roles: admins },
                ],
            },
            { name: 'Sales Reports', href: '/admin/reports', icon: 'chart', roles: managers },
        ],
    },
    {
        title: 'Marketing',
        items: [
            { name: 'Offers & Coupons', href: '/admin/offers', icon: 'tag', roles: managers },
            { name: 'Notifications', href: '/staff/notifications', icon: 'bell', roles: managers },
        ],
    },
];

export const navigationFor = (role?: UserRole): NavGroup[] =>
    groups
        .map((group) => ({
            ...group,
            items: group.items
                .filter((item) => role && item.roles.includes(role))
                .map((item) => ({ ...item, children: item.children?.filter((child) => !child.roles || (role && child.roles.includes(role))) })),
        }))
        .filter((group) => group.items.length > 0);

export const isActivePath = (pathname: string, href: string) =>
    href === '/admin' || href === '/staff'
        ? pathname === href
        : pathname === href || pathname.startsWith(`${href}/`);

export const isItemActive = (pathname: string, item: NavItem) =>
    isActivePath(pathname, item.href) || Boolean(item.children?.some((child) => isActivePath(pathname, child.href)));

export const pageTitle = (pathname: string, nav: NavGroup[]) => {
    const item = nav.flatMap((group) => group.items).find((entry) => isItemActive(pathname, entry));
    return item?.children?.find((child) => isActivePath(pathname, child.href))?.name ?? item?.name ?? '';
};
