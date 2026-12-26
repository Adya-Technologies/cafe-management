'use client';

import { FormEvent, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store/auth-store';
import BranchSelector from '@/components/ui/BranchSelector';
import BrandMark from '@/components/ui/BrandMark';
import UserAvatar from '@/components/ui/UserAvatar';
import { UserRole } from '@/lib/types';
import { cn } from '@/lib/utils/cn';
import { useLowStock } from '@/lib/hooks/useLowStock';
import Icon from './Icon';
import { isActivePath, isItemActive, navigationFor, NavGroup, NavItem, pageTitle } from './navigation';

const ROLE_LABELS: Record<UserRole, string> = {
    [UserRole.ADMIN]: 'Administrator',
    [UserRole.SUPER_ADMIN]: 'Super Admin',
    [UserRole.MANAGER]: 'Manager',
    [UserRole.EMPLOYEE]: 'Staff',
};

const itemClass = (active: boolean) =>
    cn(
        'flex min-h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm font-medium transition-colors',
        active ? 'bg-brand-600 text-white' : 'text-[#c3c9d6] hover:bg-white/10'
    );

function NavEntry({ item, pathname, badge, onNavigate }: { item: NavItem; pathname: string; badge?: number; onNavigate: () => void }) {
    const active = isItemActive(pathname, item);
    const [open, setOpen] = useState(active);

    if (!item.children) {
        return (
            <Link href={item.href} onClick={onNavigate} aria-current={active ? 'page' : undefined} className={itemClass(active)}>
                <Icon name={item.icon} />
                {item.name}
                {Boolean(badge) && (
                    <span className="ml-auto rounded-full bg-[#b42336] px-2 py-0.5 text-xs font-semibold text-white">
                        {badge}<span className="sr-only"> low on stock</span>
                    </span>
                )}
            </Link>
        );
    }

    return (
        <div>
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={itemClass(active)}>
                <Icon name={item.icon} />
                <span className="flex-1">{item.name}</span>
                <Icon name="chevron" className={cn('h-4 w-4 transition-transform', open && 'rotate-90')} />
            </button>
            {open && (
                <div className="my-1 ml-5 space-y-0.5 border-l border-[#1e3146] pl-3">
                    {item.children.map((child) => {
                        const childActive = isActivePath(pathname, child.href);
                        return (
                            <Link
                                key={child.href}
                                href={child.href}
                                onClick={onNavigate}
                                aria-current={childActive ? 'page' : undefined}
                                className={cn(
                                    'flex min-h-9 items-center rounded-lg px-3 text-sm transition-colors hover:bg-white/10',
                                    childActive ? 'font-semibold text-brand-300' : 'text-[#c3c9d6]'
                                )}
                            >
                                {child.name}
                            </Link>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function Sidebar({ nav, pathname, lowStockCount, onNavigate, onLogout, onClose }: {
    nav: NavGroup[];
    pathname: string;
    lowStockCount: number;
    onNavigate: () => void;
    onLogout: () => void;
    onClose?: () => void;
}) {
    const user = useAuthStore((state) => state.user);
    const branch = useAuthStore((state) => state.user?.branches?.find((entry) => entry.id === state.selectedBranchId));

    return (
        <div className="flex h-full flex-col bg-[#0d1b2b]">
            <div className="flex h-16 flex-none items-center gap-3 border-b border-[#1e3146] px-4 text-white">
                <BrandMark className="h-6 w-auto flex-none text-brand-500" />
                <span className="min-w-0 flex-1 truncate text-lg font-bold" title={user?.cafeName}>{user?.cafeName || 'Cafe Admin'}</span>
                {onClose && (
                    <button type="button" onClick={onClose} aria-label="Close menu" className="grid h-10 w-10 place-items-center rounded-lg hover:bg-white/10">
                        <Icon name="close" />
                    </button>
                )}
            </div>
            <nav aria-label="Main" className="sidebar-scroll flex-1 space-y-0.5 overflow-y-auto px-2.5 pb-4">
                {nav.map((group) => (
                    <div key={group.title}>
                        <p className="px-3 pb-1.5 pt-4 text-xs font-medium text-[#8791a5]">{group.title}</p>
                        {group.items.map((item) => (
                            <NavEntry key={item.href} item={item} pathname={pathname} badge={item.href === '/staff/notifications' ? lowStockCount : undefined} onNavigate={onNavigate} />
                        ))}
                    </div>
                ))}
            </nav>
            <div className="flex flex-none items-center gap-3 border-t border-[#1e3146] p-3">
                <UserAvatar imageUrl={user?.imageUrl} name={user?.name} className="h-9 w-9 flex-none" textClassName="text-sm" sizes="36px" />
                <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-white">{user?.name}</p>
                    <p className="truncate text-xs text-[#a5adbd]">{[user?.role && ROLE_LABELS[user.role], branch?.name].filter(Boolean).join(', ')}</p>
                </div>
                <button type="button" onClick={onLogout} title="Log out" aria-label="Log out" className="grid h-10 w-10 place-items-center rounded-lg text-[#c3c9d6] hover:bg-white/10">
                    <Icon name="logout" />
                </button>
            </div>
        </div>
    );
}

/** Sidebar and top bar shared by the admin and staff areas. */
export default function AppShell({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const { user, logout, selectedBranchId, setSelectedBranchId, refreshUser, hasHydrated } = useAuthStore();
    const [menuOpen, setMenuOpen] = useState(false);
    const [search, setSearch] = useState('');
    const nav = useMemo(() => navigationFor(user?.role), [user?.role]);
    // The order-taking screen fills the page and brings its own header.
    const isPos = pathname === '/staff/orders';
    const canSearchOrders = user?.role !== UserRole.EMPLOYEE;
    // Stock is managed by admins and managers only.
    const lowStock = useLowStock(selectedBranchId, Boolean(user) && user?.role !== UserRole.EMPLOYEE);

    useEffect(() => {
        if (hasHydrated) void refreshUser();
    }, [hasHydrated, refreshUser]);

    useEffect(() => {
        const toggle = () => setMenuOpen((open) => !open);
        window.addEventListener('staff:toggle-sidebar', toggle);
        return () => window.removeEventListener('staff:toggle-sidebar', toggle);
    }, []);

    useEffect(() => {
        if (!menuOpen) return;
        const previous = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setMenuOpen(false);
        document.addEventListener('keydown', onKey);
        return () => {
            document.body.style.overflow = previous;
            document.removeEventListener('keydown', onKey);
        };
    }, [menuOpen]);

    const handleLogout = () => {
        logout();
        router.push('/login');
    };

    const handleSearch = (event: FormEvent) => {
        event.preventDefault();
        router.push(`/admin/orders?search=${encodeURIComponent(search.trim())}`);
        window.dispatchEvent(new CustomEvent('orders:search', { detail: search.trim() }));
    };

    const sidebarProps = { nav, pathname, lowStockCount: lowStock.length, onLogout: handleLogout, onNavigate: () => setMenuOpen(false) };

    return (
        <div className="app-shell min-h-screen">
            <aside className="fixed inset-y-0 left-0 z-50 hidden w-60 lg:block">
                <Sidebar {...sidebarProps} />
            </aside>

            {menuOpen && (
                <div className="fixed inset-0 z-[70] lg:hidden">
                    <div className="absolute inset-0 bg-black/60" onClick={() => setMenuOpen(false)} />
                    <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw]">
                        <Sidebar {...sidebarProps} onClose={() => setMenuOpen(false)} />
                    </aside>
                </div>
            )}

            <div className="lg:pl-60">
                {!isPos && (
                    <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-[#e5e8ec] bg-white px-4 lg:px-5">
                        <button type="button" onClick={() => setMenuOpen(true)} aria-label="Open menu" className="grid h-11 w-11 place-items-center rounded-lg hover:bg-[#f5f7f9] lg:hidden">
                            <Icon name="bars" />
                        </button>
                        <p className="min-w-0 flex-1 truncate text-sm font-medium">{pageTitle(pathname, nav)}</p>
                        {canSearchOrders && (
                            <form onSubmit={handleSearch} role="search" className="relative hidden md:block">
                                <Icon name="search" className="absolute left-3 top-3 h-4 w-4 text-[#5b6472]" />
                                <input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Search orders" placeholder="Search orders" className="h-10 w-60 rounded-lg border pl-9 pr-3 text-sm" />
                            </form>
                        )}
                        {user?.branches && user.branches.length > 1 && (
                            <BranchSelector branches={user.branches} value={selectedBranchId} onChange={setSelectedBranchId} className="w-40 sm:w-52" buttonClassName="py-1" />
                        )}
                    </header>
                )}
                <main className={isPos ? '' : 'p-4 lg:p-5'}>
                    <div key={`${pathname}:${selectedBranchId || 'all'}`} className={isPos ? '' : 'mx-auto max-w-[1500px]'}>
                        {children}
                    </div>
                </main>
            </div>
        </div>
    );
}
