'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { orderService } from '@/lib/api/order-service';
import { PageHeader, StatCards } from '@/components/operations/ui';
import { OrderStatus } from '@/lib/types';
import Modal from '@/components/ui/Modal';
import Spinner from '@/components/ui/Spinner';
import { useAuthStore } from '@/lib/store/auth-store';

export default function StaffDashboardPage() {
    const { user, selectedBranchId } = useAuthStore();
    const [stats, setStats] = useState({ waiting: 0, preparing: 0, ready: 0 });
    const [isLoading, setIsLoading] = useState(true);
    const [loadFailed, setLoadFailed] = useState(false);
    const [isQrModalOpen, setIsQrModalOpen] = useState(false);

    const currentBranch = user?.branches?.find(b => b.id === selectedBranchId) || user?.branches?.[0];
    const branchName = currentBranch?.name || 'Your branch';
    const branchQrCode = currentBranch?.qrCode;

    useEffect(() => {
        let ignore = false;
        orderService
            .getActiveOrders(selectedBranchId ?? undefined)
            .then((orders) => {
                if (ignore) return;
                const count = (status: OrderStatus) => orders.filter((order) => order.status === status).length;
                setStats({
                    waiting: count(OrderStatus.PENDING),
                    preparing: count(OrderStatus.PREPARING),
                    ready: count(OrderStatus.READY),
                });
                setLoadFailed(false);
            })
            .catch(() => {
                if (!ignore) setLoadFailed(true);
            })
            .finally(() => {
                if (!ignore) setIsLoading(false);
            });
        return () => {
            ignore = true;
        };
    }, [selectedBranchId]);

    if (isLoading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Spinner size="lg" />
            </div>
        );
    }

    return (
        <div className="space-y-5">
            <PageHeader title="Ready for service" description={`Live orders at ${branchName}.`} />

            {loadFailed ? (
                <p role="alert" className="panel p-5 text-sm text-[#b42336]">Orders could not be loaded. Refresh the page to try again.</p>
            ) : (
                <StatCards
                    stats={[
                        { label: 'Waiting to start', value: stats.waiting, icon: 'clock' },
                        { label: 'Preparing', value: stats.preparing, icon: 'flame' },
                        { label: 'Ready to serve', value: stats.ready, icon: 'check' },
                    ]}
                />
            )}

            <div className="rounded-lg border border-[#e5e8ec] bg-[#ffffff] p-5">
                <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
                    <div>
                        <h2 className="text-base font-semibold text-[#111727]">Manage Active Orders</h2>
                        <p className="text-sm text-[#5b6472] mt-2">
                            View incoming tickets and keep order statuses updated in real time.
                        </p>
                    </div>
                    <Link
                        href="/staff/orders"
                        className="inline-flex items-center justify-center rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-[#ffffff] transition-colors hover:bg-brand-700"
                    >
                        Go to Active Orders
                    </Link>
                </div>
            </div>

            <div className="rounded-lg border border-[#e5e8ec] bg-[#ffffff] p-5">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                    <div>
                        <h2 className="text-base font-semibold text-[#111727]">Your Branch QR</h2>
                        <p className="text-sm text-[#5b6472] mt-2">
                            Share this QR to open the menu for {branchName}.
                        </p>
                    </div>

                    {branchQrCode ? (
                        <button
                            type="button"
                            onClick={() => setIsQrModalOpen(true)}
                            className="self-start rounded-2xl border border-[#e5e8ec] bg-[#ffffff] p-3 shadow-sm transition hover:scale-[1.02]"
                            aria-label={`Open large QR for ${branchName}`}
                        >
                            <Image
                                src={branchQrCode}
                                alt={`${branchName} QR code`}
                                width={112}
                                height={112}
                                unoptimized
                                className="h-28 w-28 rounded-lg object-contain"
                            />
                            <p className="mt-2 text-center text-xs font-semibold text-[#111727]">Tap to enlarge</p>
                        </button>
                    ) : (
                        <p className="text-sm text-[#5b6472]">No QR code is available for this branch yet.</p>
                    )}
                </div>
            </div>

            <Modal
                isOpen={isQrModalOpen}
                onClose={() => setIsQrModalOpen(false)}
                title={`${branchName} QR`}
                size="lg"
                theme="light"
            >
                <div className="flex flex-col items-center gap-3">
                    {branchQrCode && (
                        <Image
                            src={branchQrCode}
                            alt={`${branchName} large QR code`}
                            width={420}
                            height={420}
                            unoptimized
                            className="w-full max-w-md rounded-2xl border border-[#e5e8ec] bg-[#ffffff] p-3 object-contain"
                        />
                    )}
                    <p className="text-center text-sm text-[#5b6472]">
                        Scan to open menu of {branchName}.
                    </p>
                </div>
            </Modal>
        </div>
    );
}
