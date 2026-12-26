import { create } from 'zustand';
import { accountingService, BooksSettings, NoBooks } from '@/lib/api/accounting-service';
import { UserRole } from '@/lib/types';
import { useAuthStore } from './auth-store';

interface BooksState {
    /** Whose settings these are, so another login never sees them. */
    userId: string | null;
    settings: BooksSettings | NoBooks | null;
    failed: boolean;
    allBranches: boolean;
    setSettings: (settings: BooksSettings) => void;
    setAllBranches: (all: boolean) => void;
    load: (userId: string) => Promise<void>;
}

export const useBooksStore = create<BooksState>((set) => ({
    userId: null,
    settings: null,
    failed: false,
    allBranches: true,
    setSettings: (settings) => set({ settings }),
    setAllBranches: (allBranches) => set({ allBranches }),
    load: async (userId) => {
        set((state) => ({ failed: false, ...(state.userId !== userId && { userId, settings: null }) }));
        try {
            const settings = await accountingService.settings();
            set((state) => (state.userId === userId ? { settings } : {}));
        } catch {
            set({ failed: true });
        }
    },
}));

/** Who is looking, at which branches, and the settings of the books (only use where they are set up). */
export function useBooks() {
    const { user, selectedBranchId } = useAuthStore();
    const { settings, allBranches } = useBooksStore();
    const isOwner = user?.role === UserRole.ADMIN || user?.role === UserRole.SUPER_ADMIN;
    const showAll = isOwner && (allBranches || !selectedBranchId);
    return {
        settings: settings as BooksSettings,
        isOwner,
        /** Branch new records belong to. */
        branchId: selectedBranchId ?? '',
        branchName: user?.branches?.find((branch) => branch.id === selectedBranchId)?.name ?? '',
        /** Branch to show, or undefined for all of them. */
        viewBranch: showAll ? undefined : (selectedBranchId ?? undefined),
        cafeName: user?.cafeName ?? '',
    };
}
