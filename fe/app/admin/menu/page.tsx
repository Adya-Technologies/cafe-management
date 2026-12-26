'use client';
import { logger } from '@/lib/utils/logger';

import { PageHeader } from '@/components/operations/ui';
import StarterDataButton from '@/components/operations/StarterDataButton';
import { errorMessage, operationsService } from '@/lib/api/operations-service';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { menuService } from '@/lib/api/menu-service';
import { branchService } from '@/lib/api/branch-service';
import { MenuItem, Branch } from '@/lib/types';
import Spinner from '@/components/ui/Spinner';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import Toast from '@/components/ui/Toast';
import { resolveImageUrl } from '@/lib/utils/image';
import { useAuthStore } from '@/lib/store/auth-store';
import { formatBranchLabel } from '@/lib/utils/format';
import { getMenuItemVisibleBranchIds, isMenuItemDisabledForBranch } from '@/lib/utils/menu';

const MENU_PAGE_SIZE = 16;

export default function MenuPage() {
    const { selectedBranchId } = useAuthStore();
    const currentBranchId = selectedBranchId || '';
    const [menuItems, setMenuItems] = useState<MenuItem[]>([]);
    const [branches, setBranches] = useState<Branch[]>([]);
    const [isLoadingBranches, setIsLoadingBranches] = useState(true);
    const [isLoadingItems, setIsLoadingItems] = useState(true);
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
    const [availabilityTargetId, setAvailabilityTargetId] = useState<string | null>(null);
    const [pendingDisabledBranchIds, setPendingDisabledBranchIds] = useState<string[]>([]);
    const [isSavingDisabledBranches, setIsSavingDisabledBranches] = useState(false);
    const [currentPage, setCurrentPage] = useState(1);
    const [menuTotalItems, setMenuTotalItems] = useState(0);
    const [menuTotalPages, setMenuTotalPages] = useState(1);
    const [filters, setFilters] = useState({
        search: '',
        category: '',
        branchId: currentBranchId,
    });
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; isVisible: boolean }>({
        message: '',
        type: 'success',
        isVisible: false,
    });
    const isLoading = isLoadingBranches || isLoadingItems;

    const loadBranches = useCallback(async () => {
        try {
            setIsLoadingBranches(true);
            const branchesData = await branchService.getBranches();
            setBranches(branchesData);

            // Auto-apply branch filter for managers or single-branch tenants
            if (currentBranchId) {
                setFilters((prev) => ({ ...prev, branchId: currentBranchId }));
            } else if (!currentBranchId && filters.branchId === '' && branchesData.length === 1) {
                setFilters((prev) => ({ ...prev, branchId: branchesData[0].id }));
            }
        } catch (error) {
            logger.debug('Failed to load data:', error);
            setToast({
                message: 'Failed to load menu data',
                type: 'error',
                isVisible: true,
            });
        } finally {
            setIsLoadingBranches(false);
        }
    }, [filters.branchId, currentBranchId]);

    const loadMenuItems = useCallback(async () => {
        try {
            setIsLoadingItems(true);
            const response = await menuService.getMenuItemsPage({
                search: filters.search || undefined,
                category: filters.category || undefined,
                branchId: filters.branchId || undefined,
                page: currentPage,
                limit: MENU_PAGE_SIZE,
            });
            setMenuItems(response.items);
            setMenuTotalItems(response.total);
            setMenuTotalPages(response.totalPages);
            if (response.page !== currentPage) {
                setCurrentPage(response.page);
            }
        } catch (error) {
            logger.debug('Failed to load items:', error);
        } finally {
            setIsLoadingItems(false);
        }
    }, [currentPage, filters.branchId, filters.category, filters.search]);

    useEffect(() => {
        loadBranches();
    }, [loadBranches]);

    useEffect(() => {
        if (currentPage !== 1) {
            setCurrentPage(1);
        }
    }, [currentPage, filters.branchId, filters.category, filters.search]);

    useEffect(() => {
        loadMenuItems();
    }, [loadMenuItems]);

    const handleAddStarterMenu = async () => {
        try {
            await operationsService.addStarterData('menu', currentBranchId);
            setToast({ message: 'The starter menu is in this branch', type: 'success', isVisible: true });
            await loadMenuItems();
        } catch (error) {
            setToast({ message: errorMessage(error, 'Failed to add the starter menu'), type: 'error', isVisible: true });
        }
    };

    const handleDelete = async (id: string) => {
        setDeleteConfirm(null);
        try {
            await menuService.deleteMenuItem(id);
            if (menuItems.length === 1 && currentPage > 1) {
                setCurrentPage((previousPage) => previousPage - 1);
            } else {
                await loadMenuItems();
            }
            setToast({
                message: 'Menu item deleted successfully',
                type: 'success',
                isVisible: true,
            });
        } catch (error: unknown) {
            const message = (error as { response?: { data?: { message?: string } } })?.response?.data?.message;
            setToast({
                message: message || 'Failed to delete item',
                type: 'error',
                isVisible: true,
            });
        }
    };

    const handleEnableItem = async (item: MenuItem) => {
        try {
            const updatedItem = await menuService.updateMenuItem(item.id, {
                available: true
            });
            setMenuItems((previous) => previous.map((currentItem) => currentItem.id === item.id ? updatedItem : currentItem));
            setToast({
                message: 'Menu item enabled successfully',
                type: 'success',
                isVisible: true,
            });
        } catch {
            setToast({
                message: 'Failed to update availability',
                type: 'error',
                isVisible: true,
            });
        }
    };

    const activeBranchId = filters.branchId || currentBranchId || (branches.length === 1 ? branches[0].id : '');

    const getVisibleBranchesForItem = useCallback((item: MenuItem) => {
        const visibleBranchIds = getMenuItemVisibleBranchIds(item);
        return visibleBranchIds
            .map((branchId) => branches.find((branch) => branch.id === branchId))
            .filter((branch): branch is Branch => Boolean(branch));
    }, [branches]);

    const getDisabledBranchesForItem = useCallback((item: MenuItem) => {
        const disabledBranchIdSet = new Set(item.disabledBranchIds || []);
        return getVisibleBranchesForItem(item).filter((branch) => disabledBranchIdSet.has(branch.id));
    }, [getVisibleBranchesForItem]);

    const availabilityTarget = useMemo(
        () => menuItems.find((item) => item.id === availabilityTargetId) || null,
        [availabilityTargetId, menuItems]
    );
    const availabilityTargetBranches = availabilityTarget ? getVisibleBranchesForItem(availabilityTarget) : [];

    const openAvailabilityModal = (item: MenuItem) => {
        setAvailabilityTargetId(item.id);
        setPendingDisabledBranchIds(item.disabledBranchIds || []);
    };

    const closeAvailabilityModal = () => {
        if (isSavingDisabledBranches) return;
        setAvailabilityTargetId(null);
        setPendingDisabledBranchIds([]);
    };

    const handleToggleBranchDisabled = (branchId: string) => {
        setPendingDisabledBranchIds((previous) =>
            previous.includes(branchId)
                ? previous.filter((id) => id !== branchId)
                : [...previous, branchId]
        );
    };

    const handleSaveDisabledBranches = async () => {
        if (!availabilityTarget) {
            return;
        }

        try {
            setIsSavingDisabledBranches(true);
            const updatedItem = await menuService.updateMenuItem(availabilityTarget.id, {
                disabledBranchIds: pendingDisabledBranchIds,
            });
            setMenuItems((previous) =>
                previous.map((item) => item.id === updatedItem.id ? updatedItem : item)
            );
            closeAvailabilityModal();
            setToast({
                message: pendingDisabledBranchIds.length > 0
                    ? 'Branch availability updated'
                    : 'Item is now available in all assigned branches',
                type: 'success',
                isVisible: true,
            });
        } catch {
            setToast({
                message: 'Failed to update branch availability',
                type: 'error',
                isVisible: true,
            });
        } finally {
            setIsSavingDisabledBranches(false);
        }
    };

    const filteredItems = menuItems.filter(item =>
        item.name.toLowerCase().includes(filters.search.toLowerCase())
    );

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Spinner size="lg" />
            </div>
        );
    }

    return (
        <div>
            <Toast
                message={toast.message}
                type={toast.type}
                isVisible={toast.isVisible}
                onClose={() => setToast({ ...toast, isVisible: false })}
            />

            <PageHeader title="Menu items" description="Everything customers can order, with prices and availability.">
                <StarterDataButton
                    label="Add starter menu"
                    message="This adds common Nepali cafe dishes and their categories to this branch. Dishes you already have are skipped. Prices are estimates and customers can see and order these dishes straight away, so check the prices afterwards."
                    disabled={!currentBranchId}
                    onConfirm={handleAddStarterMenu}
                />
                <Link href="/admin/menu/new" className="btn-primary inline-flex h-10 items-center rounded-lg px-4 text-sm font-semibold">
                    Add item
                </Link>
            </PageHeader>

            {menuTotalItems > 0 && (
                <div className="mb-4 flex flex-col gap-2 text-sm text-[#111727] sm:flex-row sm:items-center sm:justify-between">
                    <p>
                        Showing page {currentPage} of {menuTotalPages} ({menuTotalItems} items)
                    </p>
                    <p>
                        {filteredItems.length} item{filteredItems.length === 1 ? '' : 's'} on this page
                    </p>
                </div>
            )}

            <div className="grid grid-cols-1 gap-4 min-[460px]:grid-cols-2 sm:gap-6 md:grid-cols-3 xl:grid-cols-4">
                {filteredItems.map((item) => {
                    const imageSrc = resolveImageUrl(item.imageUrl);
                    const sourceBranch = item.branch || branches.find((branch) => branch.id === item.branchId);
                    const isFromOtherBranch = Boolean(activeBranchId && item.branchId && item.branchId !== activeBranchId);
                    const sourceBranchLabel = sourceBranch ? formatBranchLabel(sourceBranch) : 'Another branch';
                    const disabledBranches = getDisabledBranchesForItem(item);
                    const disabledBranchLabels = disabledBranches.map((branch) => formatBranchLabel(branch));
                    const isDisabledInActiveBranch = isMenuItemDisabledForBranch(item, activeBranchId);
                    const badge = !item.available
                        ? { variant: 'danger' as const, label: 'Unavailable' }
                        : disabledBranches.length === 0
                            ? { variant: 'success' as const, label: 'Available' }
                            : disabledBranches.length === getVisibleBranchesForItem(item).length
                                ? { variant: 'warning' as const, label: 'Disabled in all' }
                                : isDisabledInActiveBranch
                                    ? { variant: 'warning' as const, label: 'Disabled here' }
                                    : { variant: 'warning' as const, label: `Disabled in ${disabledBranches.length}` };

                    return (
                        <div key={item.id} className="panel flex flex-col p-3">
                            <div className="relative h-32 w-full overflow-hidden rounded-lg bg-[#f5f7f9] sm:h-36">
                                {imageSrc ? (
                                    <Image
                                        src={imageSrc}
                                        alt={item.name}
                                        fill
                                        sizes="(max-width: 1024px) 100vw, 25vw"
                                        className="object-cover"
                                        unoptimized
                                    />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-[#5b6472]">
                                        <ImageIcon className="h-12 w-12" />
                                    </div>
                                )}
                                <div className="absolute top-2 right-2">
                                    <Badge variant={badge.variant}>
                                        {badge.label}
                                    </Badge>
                                </div>
                            </div>

                            <div className="flex flex-1 flex-col pt-3">
                                <h3 className="break-words text-base font-semibold leading-snug" title={item.name}>
                                    {item.name}
                                </h3>
                                {isFromOtherBranch && (
                                    <div className="mt-2 flex flex-wrap items-center gap-2">
                                        <span className="inline-flex items-center rounded-full bg-[#fff0c2] px-2 py-0.5 text-xs font-medium text-[#6e4a00]">
                                            From other branch
                                        </span>
                                        <span className="text-xs font-medium text-[#5b6472]">
                                            {sourceBranchLabel}
                                        </span>
                                    </div>
                                )}
                                <p className="mt-1 text-sm font-semibold text-brand-700">Rs. {Number(item.price).toFixed(2)}</p>
                                {item.available && disabledBranchLabels.length > 0 && (
                                    <p className="mt-2 text-xs leading-relaxed text-[#5b6472]">
                                        Disabled in: {disabledBranchLabels.join(', ')}
                                    </p>
                                )}
                                <div className="mt-auto flex flex-wrap gap-2 pt-3">
                                    <Link href={`/admin/menu/${item.id}`} className="rounded-md border border-[#e5e8ec] px-3 py-1.5 text-sm font-medium text-[#111727] hover:bg-[#f5f7f9]">
                                        Edit
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => item.available ? openAvailabilityModal(item) : handleEnableItem(item)}
                                        className="rounded-md border border-[#e5e8ec] px-3 py-1.5 text-sm font-medium text-[#111727] hover:bg-[#f5f7f9]"
                                    >
                                        {item.available ? 'Availability' : 'Enable'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDeleteConfirm(item.id)}
                                        className="rounded-md border border-[#e5e8ec] px-3 py-1.5 text-sm font-medium text-[#b42336] hover:bg-[#fde0e3]"
                                    >
                                        Delete
                                    </button>
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {filteredItems.length === 0 && (
                <div className="rounded-xl border border-[#e5e8ec] bg-[#ffffff] py-12 text-center">
                    <p className="mb-4 text-[#111727]">No menu items found</p>
                    <Link
                        href="/admin/menu/new"
                        className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-5 py-2 text-[#ffffff] transition hover:bg-brand-700"
                    >
                        Add First Item
                    </Link>
                </div>
            )}

            {menuTotalItems > 0 && (
                <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-sm text-[#111727]">
                        Page {currentPage} of {menuTotalPages}
                    </p>
                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={() => setCurrentPage((previousPage) => Math.max(previousPage - 1, 1))}
                            disabled={currentPage === 1 || isLoadingItems}
                            className="rounded-lg border border-[#e5e8ec] px-4 py-2 text-sm text-[#111727] transition hover:bg-[#ffffff] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            Previous
                        </button>
                        <button
                            type="button"
                            onClick={() => setCurrentPage((previousPage) => Math.min(previousPage + 1, menuTotalPages))}
                            disabled={currentPage >= menuTotalPages || isLoadingItems}
                            className="rounded-lg bg-brand-600 px-4 py-2 text-sm text-[#ffffff] transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            Next
                        </button>
                    </div>
                </div>
            )}

            <Modal
                isOpen={availabilityTarget !== null}
                onClose={closeAvailabilityModal}
                title="Availability by branch"
                theme="light"
            >
                {availabilityTarget && (
                    <div className="space-y-5 text-gray-900">
                        <div>
                            <p className="text-sm font-medium">
                                Choose which branches should hide <span className="font-semibold">{availabilityTarget.name}</span>.
                            </p>
                            <p className="mt-1 text-sm text-gray-600">
                                The home branch and any shared branches can be disabled independently.
                            </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => setPendingDisabledBranchIds(availabilityTargetBranches.map((branch) => branch.id))}
                                className="rounded-full border border-gray-300 px-3 py-1 text-xs font-medium text-gray-700 transition hover:bg-gray-100"
                            >
                                Select all
                            </button>
                            <button
                                type="button"
                                onClick={() => setPendingDisabledBranchIds([])}
                                className="rounded-full border border-gray-300 px-3 py-1 text-xs font-medium text-gray-700 transition hover:bg-gray-100"
                            >
                                Clear all
                            </button>
                        </div>

                        <div className="grid gap-2">
                            {availabilityTargetBranches.map((branch) => {
                                const checked = pendingDisabledBranchIds.includes(branch.id);

                                return (
                                    <label
                                        key={branch.id}
                                        className="flex items-center gap-3 rounded-xl border border-gray-200 px-4 py-3 text-sm text-gray-800 transition hover:border-gray-300 hover:bg-gray-50"
                                    >
                                        <input
                                            type="checkbox"
                                            checked={checked}
                                            onChange={() => handleToggleBranchDisabled(branch.id)}
                                            className="h-4 w-4 rounded border-gray-300 text-[#111727] focus:ring-brand-500"
                                        />
                                        <span>{formatBranchLabel(branch)}</span>
                                    </label>
                                );
                            })}
                        </div>

                        <p className="text-xs text-gray-500">
                            No branches selected means the item stays available everywhere it is assigned.
                        </p>

                        <div className="flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={closeAvailabilityModal}
                                disabled={isSavingDisabledBranches}
                                className="rounded-lg border border-gray-300 px-4 py-2 text-gray-700 transition hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveDisabledBranches}
                                disabled={isSavingDisabledBranches}
                                className="rounded-lg bg-brand-600 px-4 py-2 text-[#ffffff] transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {isSavingDisabledBranches ? 'Saving...' : 'Save'}
                            </button>
                        </div>
                    </div>
                )}
            </Modal>

            <Modal
                isOpen={deleteConfirm !== null}
                onClose={() => setDeleteConfirm(null)}
                title="Delete Menu Item"
            >
                <p className="text-gray-300 mb-6">
                    Are you sure you want to delete this menu item?
                </p>
                <div className="flex gap-3 justify-end">
                    <button
                        type="button"
                        onClick={() => setDeleteConfirm(null)}
                        className="rounded-lg border border-[#e5e8ec] px-4 py-2 text-[#111727] hover:bg-[#f5f7f9]"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={() => deleteConfirm && handleDelete(deleteConfirm)}
                        className="rounded-lg bg-[#c81e35] px-4 py-2 text-[#ffffff] hover:bg-[#a5162a]"
                    >
                        Delete
                    </button>
                </div>
            </Modal>
        </div>
    );
}

function ImageIcon({ className }: { className?: string }) {
    return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
        </svg>
    );
}
