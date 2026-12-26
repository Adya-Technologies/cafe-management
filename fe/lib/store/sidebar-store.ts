import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface SidebarStore {
    /** Whether the drawer is wide on large screens; otherwise it shows icons only. On small ones it always starts closed. */
    drawerOpen: boolean;
    setDrawerOpen: (open: boolean) => void;
    /** Sections the user opened or closed by hand, by title. Others follow the default. */
    sections: Record<string, boolean | undefined>;
    setSection: (title: string, open: boolean | undefined) => void;
}

/** Shared so the sidebar keeps its state between the admin and staff layouts and after a reload. */
export const useSidebarStore = create<SidebarStore>()(
    persist(
        (set) => ({
            drawerOpen: true,
            setDrawerOpen: (drawerOpen) => set({ drawerOpen }),
            sections: {},
            setSection: (title, open) => set((state) => ({ sections: { ...state.sections, [title]: open } })),
        }),
        { name: 'sidebar-sections' }
    )
);
