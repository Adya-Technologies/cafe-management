'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import ProtectedRoute from '@/components/ProtectedRoute';
import AppShell from '@/components/shell/AppShell';
import { useAuthStore } from '@/lib/store/auth-store';
import { UserRole } from '@/lib/types';

const ADMIN_ONLY = ['/admin/branches', '/admin/theme'];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const role = useAuthStore((state) => state.user?.role);
    const blocked =
        role === UserRole.MANAGER &&
        (pathname === '/admin' || ADMIN_ONLY.some((path) => pathname === path || pathname.startsWith(`${path}/`)));

    useEffect(() => {
        if (blocked) router.replace('/staff');
    }, [blocked, router]);

    return (
        <ProtectedRoute requiredRole={['ADMIN', 'MANAGER', 'SUPER_ADMIN']}>
            <AppShell>{blocked ? null : children}</AppShell>
        </ProtectedRoute>
    );
}
