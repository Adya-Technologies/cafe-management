'use client';
import { logger } from '@/lib/utils/logger';

import React, { useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { useAuthStore } from '@/lib/store/auth-store';
import { LoadingPage } from '@/components/ui/Spinner';

interface ProtectedRouteProps {
    children: React.ReactNode;
    requiredRole?:
        | 'ADMIN'
        | 'MANAGER'
        | 'EMPLOYEE'
        | 'SUPER_ADMIN'
        | Array<'ADMIN' | 'MANAGER' | 'EMPLOYEE' | 'SUPER_ADMIN'>;
}

export default function ProtectedRoute({ children, requiredRole }: ProtectedRouteProps) {
    const router = useRouter();
    const { isAuthenticated, user, accessToken, refreshToken, hasHydrated, setHasHydrated } = useAuthStore();
    const allowedRoles = useMemo(() => {
        if (Array.isArray(requiredRole)) return requiredRole;
        if (requiredRole) return [requiredRole];
        return null;
    }, [requiredRole]);
    const allowedRolesKey = allowedRoles?.join(',') || '';

    logger.debug('🔒 [ProtectedRoute] Render:', {
        hasHydrated,
        isAuthenticated,
        user: user ? { id: user.id, email: user.email, role: user.role } : null,
        hasAccessToken: !!accessToken,
        hasRefreshToken: !!refreshToken,
        requiredRole: allowedRoles
    });

    // CRITICAL FIX: Manually set hydrated on mount if Zustand persist callback doesn't fire
    useEffect(() => {
        if (!hasHydrated) {
            logger.debug('🔧 [ProtectedRoute] Manually checking hydration status...');
            // Give Zustand persist a moment to hydrate
            const timer = setTimeout(() => {
                if (!hasHydrated) {
                    logger.debug('⚠️ [ProtectedRoute] Zustand persist callback did not fire, manually setting hydrated');
                    setHasHydrated(true);
                }
            }, 100);
            return () => clearTimeout(timer);
        }
    }, [hasHydrated, setHasHydrated]);

    useEffect(() => {
        // Sync tokens to localStorage if they exist in store but not in localStorage
        if (isAuthenticated && accessToken && refreshToken) {
            const localAccessToken = localStorage.getItem('access_token');
            const localRefreshToken = localStorage.getItem('refresh_token');

            logger.debug('🔄 [ProtectedRoute] Token sync check:', {
                hasLocalAccessToken: !!localAccessToken,
                hasLocalRefreshToken: !!localRefreshToken,
                needsSync: !localAccessToken || !localRefreshToken
            });

            if (!localAccessToken) {
                localStorage.setItem('access_token', accessToken);
                logger.debug('✅ [ProtectedRoute] Synced access_token to localStorage');
            }
            if (!localRefreshToken) {
                localStorage.setItem('refresh_token', refreshToken);
                logger.debug('✅ [ProtectedRoute] Synced refresh_token to localStorage');
            }
        }
    }, [isAuthenticated, accessToken, refreshToken]);

    useEffect(() => {
        logger.debug('🎯 [ProtectedRoute] Auth check effect:', { hasHydrated, isAuthenticated });

        // Check localStorage directly to debug
        const storageData = localStorage.getItem('auth-storage');
        const localAccessToken = localStorage.getItem('access_token');
        const localRefreshToken = localStorage.getItem('refresh_token');

        logger.debug('🔍 [ProtectedRoute] localStorage contents:', {
            hasAuthStorage: !!storageData,
            authStoragePreview: storageData ? storageData.substring(0, 100) + '...' : null,
            hasLocalAccessToken: !!localAccessToken,
            hasLocalRefreshToken: !!localRefreshToken
        });

        // DEBUGGER: Pause here to inspect state
        if (!hasHydrated && !isAuthenticated) {
            // debugger; // This will pause execution - check localStorage and Zustand state in DevTools
        }

        // Don't check auth until Zustand persist has rehydrated
        if (!hasHydrated) {
            logger.debug('⏳ [ProtectedRoute] Waiting for hydration...');
            return;
        }

        logger.debug('✨ [ProtectedRoute] Hydration complete, checking auth...');

        if (!isAuthenticated) {
            logger.debug('❌ [ProtectedRoute] NOT authenticated, redirecting to /login');
            router.push('/login');
            return;
        }

        logger.debug('✅ [ProtectedRoute] Authenticated!');

        if (allowedRoles && (!user?.role || !allowedRoles.includes(user.role))) {
            logger.debug('⚠️ [ProtectedRoute] Role mismatch:', {
                required: allowedRoles,
                actual: user?.role
            });

            // Redirect to appropriate dashboard based on actual role
            if (user?.role === 'ADMIN' || user?.role === 'SUPER_ADMIN') {
                logger.debug('🔀 [ProtectedRoute] Redirecting to /admin');
                router.push('/admin');
            } else if (user?.role === 'MANAGER' || user?.role === 'EMPLOYEE') {
                logger.debug('🔀 [ProtectedRoute] Redirecting to /staff');
                router.push('/staff');
            } else {
                logger.debug('🔀 [ProtectedRoute] Redirecting to /');
                router.push('/');
            }
            return;
        }

    }, [isAuthenticated, user, router, hasHydrated, allowedRolesKey, allowedRoles]);

    const isAuthorized =
        hasHydrated &&
        isAuthenticated &&
        (!allowedRoles || (user?.role ? allowedRoles.includes(user.role) : false));

    if (!isAuthorized) {
        logger.debug('⌛ [ProtectedRoute] Showing loading page');
        return <LoadingPage />;
    }

    logger.debug('📄 [ProtectedRoute] Rendering children');
    return <>{children}</>;
}
