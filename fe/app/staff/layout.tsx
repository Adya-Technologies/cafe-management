import ProtectedRoute from '@/components/ProtectedRoute';
import AppShell from '@/components/shell/AppShell';

export default function StaffLayout({ children }: { children: React.ReactNode }) {
    return (
        <ProtectedRoute requiredRole={['MANAGER', 'EMPLOYEE', 'ADMIN', 'SUPER_ADMIN']}>
            <AppShell>{children}</AppShell>
        </ProtectedRoute>
    );
}
