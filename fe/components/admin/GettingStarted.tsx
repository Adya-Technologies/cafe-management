'use client';

import Link from 'next/link';
import { employeeService } from '@/lib/api/employee-service';
import { menuService } from '@/lib/api/menu-service';
import { tableService } from '@/lib/api/table-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useAuthStore } from '@/lib/store/auth-store';

/** Shows a new owner what to set up, in order, until all of it is done. */
export default function GettingStarted() {
    const branchId = useAuthStore((state) => state.selectedBranchId);
    const branch = useAuthStore((state) => state.user?.branches?.find((entry) => entry.id === state.selectedBranchId));

    const { data } = useLoad(async () => {
        if (!branchId) return { menu: false, tables: false, staff: false };
        const [menu, tables, employees] = await Promise.all([
            menuService.getMenuItems({ branchId }),
            tableService.listTables(branchId),
            employeeService.getEmployees(branchId),
        ]);
        return { menu: menu.length > 0, tables: tables.length > 0, staff: employees.some((person) => person.role !== 'ADMIN') };
    }, [branchId]);

    if (!data) return null;

    const steps = [
        { done: Boolean(branchId), href: '/admin/branches/new', title: 'Add your branch', help: 'The cafe location, table or token service, and your payment QR.' },
        { done: data.menu, href: '/admin/menu', title: 'Add your menu', help: 'Use the starter menu, or add your own dishes.' },
        ...(branch?.hasTokenSystem ? [] : [{ done: data.tables, href: '/admin/tables', title: 'Add tables', help: 'Each table gets a QR code that customers scan to order.' }]),
        { done: data.staff, href: '/admin/employees/new', title: 'Add your staff', help: 'They sign in with their own email to take orders.' },
        { done: Boolean(branch?.paymentQr), href: branchId ? `/admin/branches/${branchId}` : '/admin/branches', title: 'Add your payment QR', help: 'Upload your counter QR. Each bill then gets a QR with the amount filled in.' },
    ];
    if (steps.every((step) => step.done)) return null;
    const next = steps.findIndex((step) => !step.done);

    return (
        <section className="panel mb-3.5">
            <header className="border-b border-[#e5e8ec] px-4 py-3">
                <h2 className="text-[15px] font-semibold">Set up your cafe</h2>
                <p className="text-sm text-[#5b6472]">{steps.filter((step) => step.done).length} of {steps.length} done</p>
            </header>
            <ol className="divide-y divide-[#e5e8ec]">
                {steps.map((step, index) => (
                    <li key={step.title} className="flex items-center gap-3 px-4 py-3">
                        <span aria-hidden="true" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${step.done ? 'bg-green-100 text-green-800' : 'bg-brand-50 text-brand-700'}`}>
                            {step.done ? '✓' : index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                            <p className="font-medium">{step.title}</p>
                            <p className="text-sm text-[#5b6472]">{step.help}</p>
                        </div>
                        {step.done ? (
                            <span className="text-sm text-green-800">Done</span>
                        ) : (branchId || index === 0) && (
                            <Link href={step.href} className={`rounded-lg px-3 py-2 text-sm font-medium ${index === next ? 'bg-brand-600 text-white' : 'text-brand-600'}`}>
                                {index === next ? 'Start' : 'Open'}
                            </Link>
                        )}
                    </li>
                ))}
            </ol>
        </section>
    );
}
