'use client';

import { PageHeader } from '@/components/operations/ui';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { employeeService } from '@/lib/api/employee-service';
import { User } from '@/lib/types';
import Button from '@/components/ui/Button';
import Spinner from '@/components/ui/Spinner';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import Toast from '@/components/ui/Toast';
import { useAuthStore } from '@/lib/store/auth-store';
import UserAvatar from '@/components/ui/UserAvatar';

export default function EmployeesPage() {
    const { selectedBranchId } = useAuthStore();
    const [employees, setEmployees] = useState<User[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; isVisible: boolean }>({
        message: '',
        type: 'success',
        isVisible: false,
    });

    const loadEmployees = useCallback(async () => {
        try {
            setIsLoading(true);
            const data = await employeeService.getEmployees(selectedBranchId || undefined);
            setEmployees(data);
        } catch (error: unknown) {
            console.error('Failed to load employees:', error);
            setToast({
                message: 'Failed to load employees',
                type: 'error',
                isVisible: true,
            });
        } finally {
            setIsLoading(false);
        }
    }, [selectedBranchId]);

    useEffect(() => {
        loadEmployees();
    }, [loadEmployees]);

    const handleDelete = async (id: string) => {
        try {
            await employeeService.deleteEmployee(id);
            setEmployees(employees.filter((emp) => emp.id !== id));
            setDeleteConfirm(null);
            setToast({
                message: 'Employee deleted successfully',
                type: 'success',
                isVisible: true,
            });
        } catch (error: unknown) {
            // Close first: the message would sit blurred behind the dialog.
            setDeleteConfirm(null);
            setToast({
                message: error instanceof Error ? error.message : 'Failed to delete employee',
                type: 'error',
                isVisible: true,
            });
        }
    };

    const filteredEmployees = employees.filter(
        (emp) =>
            emp.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            emp.email.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (isLoading) {
        return (
            <div className="min-h-[70vh] bg-[#f5f7f9] px-4 py-6">
                <div className="mx-auto max-w-7xl rounded-md border border-[#e5e8ec] bg-[#f5f7f9] p-5">
                    <div className="flex h-64 items-center justify-center">
                        <Spinner size="lg" />
                    </div>
                </div>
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

            <div>
                <PageHeader title="Staff & employees" description="People who can sign in, and what they can do.">
                    <input
                        type="search"
                        aria-label="Search employees"
                        placeholder="Search employees"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="h-10 w-60 rounded-lg border px-3 text-sm"
                    />
                    <Link href="/admin/employees/new">
                        <Button size="sm">
                            <PlusIcon className="h-4 w-4" />
                            Add employee
                        </Button>
                    </Link>
                </PageHeader>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                    {filteredEmployees.map((employee) => (
                        <div key={employee.id} className="panel p-4">
                            <Link href={`/admin/employees/${employee.id}`} className="flex items-center gap-3">
                                <UserAvatar
                                    imageUrl={employee.imageUrl}
                                    name={employee.name}
                                    className="h-12 w-12 shrink-0 bg-brand-50 text-brand-700"
                                    textClassName="text-lg"
                                    sizes="48px"
                                />
                                <div className="min-w-0 flex-1">
                                    <p className="truncate font-semibold">{employee.name}</p>
                                    <p className="truncate text-sm text-[#5b6472]">{employee.email}</p>
                                    {employee.role !== 'ADMIN' && !employee.branchIds?.length && (
                                        <p className="text-sm text-[#b42336]">No branch yet. Edit to choose one.</p>
                                    )}
                                </div>
                                <Badge variant={employee.role === 'ADMIN' ? 'info' : 'default'}>
                                    {employee.role === 'ADMIN' ? 'Admin' : employee.role === 'MANAGER' ? 'Manager' : 'Staff'}
                                </Badge>
                            </Link>

                            <div className="mt-4 flex gap-2">
                                <Link href={`/admin/employees/${employee.id}`} className="flex-1">
                                    <Button size="sm" variant="outline" className="w-full">
                                        <EditIcon className="h-4 w-4" />
                                        Edit
                                    </Button>
                                </Link>
                                <Button
                                    size="sm"
                                    variant="outline"
                                    aria-label={`Delete ${employee.name}`}
                                    onClick={() => setDeleteConfirm(employee.id)}
                                    className="px-3"
                                >
                                    <TrashIcon className="h-4 w-4 text-[#b42336]" />
                                </Button>
                            </div>
                        </div>
                    ))}
                </div>

                {filteredEmployees.length === 0 && (
                    <div className="rounded-lg border border-[#e5e8ec] bg-[#f5f7f9] py-16 text-center">
                        <p className="text-2xl font-semibold text-[#111727]">No employees found</p>
                        <p className="mt-2 text-[#111727]">Create your first employee to get started.</p>
                        <Link href="/admin/employees/new">
                            <Button className="mt-6">
                                <PlusIcon className="mr-2 h-5 w-5" />
                                Add Employee
                            </Button>
                        </Link>
                    </div>
                )}
            </div>

            <Modal isOpen={deleteConfirm !== null} onClose={() => setDeleteConfirm(null)} title="Delete Employee">
                <p className="mb-6 leading-relaxed text-gray-300">
                    Delete {employees.find((employee) => employee.id === deleteConfirm)?.name}? They will no longer be able to sign in.
                </p>
                <div className="flex justify-end gap-3">
                    <Button variant="ghost" onClick={() => setDeleteConfirm(null)}>
                        Cancel
                    </Button>
                    <Button variant="danger" onClick={() => deleteConfirm && handleDelete(deleteConfirm)}>
                        Delete Employee
                    </Button>
                </div>
            </Modal>
        </div>
    );
}

function PlusIcon({ className }: { className?: string }) {
    return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
        </svg>
    );
}

function EditIcon({ className }: { className?: string }) {
    return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
            />
        </svg>
    );
}

function TrashIcon({ className }: { className?: string }) {
    return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
            />
        </svg>
    );
}
