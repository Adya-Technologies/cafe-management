import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { Branch, User, UserRole } from '../types';
import { logger } from '../utils/logger';
import { authService } from '../api/auth-service';

interface AuthState {
    user: User | null;
    accessToken: string | null;
    refreshToken: string | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    hasHydrated: boolean;
    selectedBranchId: string | null;

    // Actions
    setAuth: (user: User, accessToken: string, refreshToken: string) => void;
    updateAccessToken: (accessToken: string) => void;
    logout: () => void;
    setLoading: (loading: boolean) => void;
    setHasHydrated: (state: boolean) => void;
    setSelectedBranchId: (id: string | null) => void;
    refreshUser: () => Promise<void>;

    // Computed values
    isAdmin: () => boolean;
    isManager: () => boolean;
}

const dedupeBranchIds = (branchIds?: string[]) => {
    const seen = new Set<string>();

    return (branchIds || []).filter((branchId) => {
        if (!branchId || seen.has(branchId)) {
            return false;
        }

        seen.add(branchId);
        return true;
    });
};

const dedupeBranches = (branches?: Branch[]) => {
    const seen = new Set<string>();

    return (branches || []).filter((branch) => {
        if (!branch.id || seen.has(branch.id)) {
            return false;
        }

        seen.add(branch.id);
        return true;
    });
};

const normalizeUser = (user: User): User => {
    const branches = dedupeBranches(user.branches);
    const branchIds = dedupeBranchIds([
        ...(user.branchIds || []),
        ...branches.map((branch) => branch.id),
    ]);

    return {
        ...user,
        branches,
        branchIds,
    };
};

const resolveSelectedBranchId = (user: User, preferredBranchId?: string | null) => {
    const branchIds = user.branchIds || [];

    if (preferredBranchId && branchIds.includes(preferredBranchId)) {
        return preferredBranchId;
    }

    return branchIds.length > 0 ? branchIds[0] : null;
};

const syncStoredTokens = (accessToken?: string | null, refreshToken?: string | null) => {
    if (typeof window === 'undefined') return;

    if (accessToken && !localStorage.getItem('access_token')) {
        localStorage.setItem('access_token', accessToken);
    }

    if (refreshToken && !localStorage.getItem('refresh_token')) {
        localStorage.setItem('refresh_token', refreshToken);
    }
};

export const useAuthStore = create<AuthState>()(
    persist(
        (set, get) => ({
            user: null,
            accessToken: null,
            refreshToken: null,
            isAuthenticated: false,
            isLoading: false,
            hasHydrated: false,
            selectedBranchId: null,

            setAuth: (user: User, accessToken: string, refreshToken: string) => {
                const normalizedUser = normalizeUser(user);
                logger.debug('🔐 [AuthStore] setAuth called:', {
                    userId: user.id,
                    email: user.email,
                    role: user.role,
                    hasAccessToken: !!accessToken,
                    hasRefreshToken: !!refreshToken
                });

                // Store tokens in localStorage for API client
                if (typeof window !== 'undefined') {
                    localStorage.setItem('access_token', accessToken);
                    localStorage.setItem('refresh_token', refreshToken);
                    localStorage.removeItem('auth_token'); // Cleanup old
                    logger.debug('💾 [AuthStore] Tokens saved to localStorage');
                }

                set({
                    user: normalizedUser,
                    accessToken,
                    refreshToken,
                    isAuthenticated: true,
                    selectedBranchId: resolveSelectedBranchId(normalizedUser),
                });

                logger.debug('✅ [AuthStore] Auth state updated');
            },

            updateAccessToken: (accessToken: string) => {
                logger.debug('🔄 [AuthStore] updateAccessToken called');
                if (typeof window !== 'undefined') {
                    localStorage.setItem('access_token', accessToken);
                    logger.debug('💾 [AuthStore] New access token saved to localStorage');
                }
                set({ accessToken });
            },

            logout: () => {
                logger.debug('🚪 [AuthStore] logout called');
                // Remove tokens from localStorage
                if (typeof window !== 'undefined') {
                    localStorage.removeItem('access_token');
                    localStorage.removeItem('refresh_token');
                    localStorage.removeItem('auth_token');
                    logger.debug('🗑️ [AuthStore] Tokens removed from localStorage');
                }

                set({
                    user: null,
                    accessToken: null,
                    refreshToken: null,
                    isAuthenticated: false,
                    selectedBranchId: null,
                });

                logger.debug('✅ [AuthStore] Logged out successfully');
            },

            setLoading: (loading: boolean) => {
                logger.debug('⏳ [AuthStore] setLoading:', loading);
                set({ isLoading: loading });
            },

            setHasHydrated: (state: boolean) => {
                logger.debug('💧 [AuthStore] setHasHydrated:', state);
                set({ hasHydrated: state });
            },

            isAdmin: () => {
                const { user } = get();
                return user?.role === UserRole.ADMIN || user?.role === UserRole.SUPER_ADMIN;
            },

            isManager: () => {
                const { user } = get();
                return user?.role === UserRole.MANAGER;
            },

            setSelectedBranchId: (id: string | null) => {
                const { user } = get();
                if (!user) {
                    set({ selectedBranchId: id });
                    return;
                }

                set({ selectedBranchId: resolveSelectedBranchId(user, id) });
            },

            refreshUser: async () => {
                const { accessToken, refreshToken } = get();
                const localAccessToken = typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;
                const localRefreshToken = typeof window !== 'undefined' ? localStorage.getItem('refresh_token') : null;
                const hasStoredSession = Boolean(accessToken || refreshToken || localAccessToken || localRefreshToken);

                if (!hasStoredSession) {
                    return;
                }

                syncStoredTokens(accessToken, refreshToken);

                try {
                    const user = normalizeUser(await authService.getMe());
                    set((state) => ({
                        user,
                        selectedBranchId: resolveSelectedBranchId(user, state.selectedBranchId),
                    }));
                } catch (error) {
                    const status = (error as { status?: number })?.status;

                    if (status === 401 || status === 403) {
                        get().logout();
                        return;
                    }

                    // logger.error('Failed to refresh user:', error);
                }
            },
        }),
        {
            name: 'auth-storage',
            partialize: (state) => ({
                user: state.user,
                accessToken: state.accessToken,
                refreshToken: state.refreshToken,
                isAuthenticated: state.isAuthenticated,
                selectedBranchId: state.selectedBranchId,
            }),
            onRehydrateStorage: () => {
                logger.debug('🌊 [AuthStore] Starting rehydration from localStorage...');
                return (state) => {
                    logger.debug('✨ [AuthStore] Rehydration complete:', {
                        hasUser: !!state?.user,
                        isAuthenticated: state?.isAuthenticated,
                        hasAccessToken: !!state?.accessToken,
                        hasRefreshToken: !!state?.refreshToken,
                        selectedBranchId: state?.selectedBranchId
                    });
                    state?.setHasHydrated(true);
                };
            },
        }
    )
);
