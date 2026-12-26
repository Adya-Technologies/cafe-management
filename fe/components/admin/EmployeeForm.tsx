'use client';

import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { User, UserRole, Branch } from '@/lib/types';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Select from '@/components/ui/Select';
import { ChangeEvent, useEffect, useRef, useState } from 'react';
import { branchService } from '@/lib/api/branch-service';
import { formatBranchLabel } from '@/lib/utils/format';
import { resolveImageUrl } from '@/lib/utils/image';
import { useAuthStore } from '@/lib/store/auth-store';

const employeeSchema = z.object({
    name: z.string().min(2, 'Name must be at least 2 characters'),
    email: z.string().email('Invalid email address'),
    password: z.string().optional(),
    role: z.nativeEnum(UserRole),
    branchIds: z.array(z.string()).optional(),
    branchId: z.string().optional(), // Legacy for single branch roles
});

export type EmployeeFormData = z.infer<typeof employeeSchema> & {
    imageFile?: File | null;
};

interface EmployeeFormProps {
    initialData?: User;
    onSubmit: (data: EmployeeFormData) => Promise<void>;
    isLoading: boolean;
    isEdit?: boolean;
}



export default function EmployeeForm({ initialData, onSubmit, isLoading, isEdit = false }: EmployeeFormProps) {
    const [branches, setBranches] = useState<Branch[]>([]);
    const [selectedImageFile, setSelectedImageFile] = useState<File | null>(null);
    const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(
        resolveImageUrl(initialData?.imageUrl) ?? null
    );
    const selectedBranchId = useAuthStore((state) => state.selectedBranchId);
    const fileInputRef = useRef<HTMLInputElement | null>(null);

    const {
        register,
        handleSubmit,
        formState: { errors },
        setError,
        setValue,
        getValues,
        reset,
        control,
    } = useForm<EmployeeFormData>({
        resolver: zodResolver(employeeSchema),
        defaultValues: {
            name: initialData?.name || '',
            email: initialData?.email || '',
            role: initialData?.role || UserRole.EMPLOYEE,
            branchIds: initialData?.branchIds || [],
            branchId: initialData?.branchIds?.[0] || '',
            password: '',
        },
    });

    const selectedRole = useWatch({ control, name: 'role' });

    useEffect(() => {
        reset({
            name: initialData?.name || '',
            email: initialData?.email || '',
            role: initialData?.role || UserRole.EMPLOYEE,
            branchIds: initialData?.branchIds || [],
            branchId: initialData?.branchIds?.[0] || '',
            password: '',
        });
    }, [initialData, reset]);

    useEffect(() => {
        return () => {
            if (imagePreviewUrl?.startsWith('blob:')) {
                URL.revokeObjectURL(imagePreviewUrl);
            }
        };
    }, [imagePreviewUrl]);

    useEffect(() => {
        const loadBranches = async () => {
            try {
                const data = await branchService.getBranches();
                setBranches(data);
            } catch (error) {
                console.error('Failed to load branches:', error);
            }
        };
        loadBranches();
    }, []);

    // The options only exist once branches have loaded, so the choice is set here.
    useEffect(() => {
        if (branches.length === 0) return;
        const usual = branches.some((branch) => branch.id === selectedBranchId) ? selectedBranchId! : branches[0].id;
        setValue('branchId', getValues('branchId') || (isEdit ? '' : usual));
        if (!isEdit && !getValues('branchIds')?.length) setValue('branchIds', [usual]);
    }, [branches, selectedBranchId, isEdit, getValues, setValue]);

    const liveName = useWatch({ control, name: 'name' });
    const handleFormSubmit = async (data: EmployeeFormData) => {
        if (!isEdit && !data.password) {
            setError('password', {
                type: 'manual',
                message: 'Password is required for new employees',
            });
            return;
        }

        // Handle the mismatch between single branchId and multiple branchIds
        const finalData = {
            ...data,
            branchIds: data.role === UserRole.MANAGER ? data.branchIds : (data.branchId ? [data.branchId] : []),
            imageFile: selectedImageFile,
        };

        // Staff without a branch sign in to an empty screen. Admins see every branch.
        if (data.role !== UserRole.ADMIN && !finalData.branchIds?.length) {
            setError(data.role === UserRole.MANAGER ? 'branchIds' : 'branchId', {
                type: 'manual',
                message: branches.length ? 'Choose the branch this person works in' : 'Add a branch first, then add your staff',
            });
            return;
        }

        await onSubmit(finalData);
    };

    const handleImageChange = (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) {
            return;
        }

        if (!file.type.startsWith('image/')) {
            return;
        }

        const nextPreviewUrl = URL.createObjectURL(file);
        setSelectedImageFile(file);
        setImagePreviewUrl((currentPreviewUrl) => {
            if (currentPreviewUrl?.startsWith('blob:')) {
                URL.revokeObjectURL(currentPreviewUrl);
            }

            return nextPreviewUrl;
        });
    };

    const handleResetSelectedImage = () => {
        setSelectedImageFile(null);
        setImagePreviewUrl((currentPreviewUrl) => {
            if (currentPreviewUrl?.startsWith('blob:')) {
                URL.revokeObjectURL(currentPreviewUrl);
            }

            return resolveImageUrl(initialData?.imageUrl) ?? null;
        });

        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };

    const previewInitial = (liveName || initialData?.name || 'E').trim().charAt(0).toUpperCase() || 'E';

    return (
        <form
            onSubmit={handleSubmit(handleFormSubmit)}
            className="space-y-6 text-[#111727] [&_label]:!text-[#111727] [&_input]:!text-[#111727] [&_input]:!bg-white [&_input]:!border-[#e5e8ec] [&_select]:!text-[#111727] [&_select]:!bg-white [&_select]:!border-[#e5e8ec] [&_option]:!text-[#111727] [&_option]:!bg-white [&_button[type='button']]:!text-[#111727] [&_p.text-sm.text-gray-500]:!text-[#111727]"
        >
            <div className="space-y-4">
                <div className="rounded-2xl border border-[#e5e8ec] bg-[#ffffff] p-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                        <div className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-full border border-[#e5e8ec] bg-white shadow-sm">
                            {imagePreviewUrl ? (
                                <div
                                    className="h-full w-full bg-cover bg-center"
                                    style={{ backgroundImage: `url(${imagePreviewUrl})` }}
                                />
                            ) : (
                                <span className="text-3xl font-semibold text-[#111727]">{previewInitial}</span>
                            )}
                        </div>
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-[#111727]">Employee Photo</p>
                            <p className="mt-1 text-xs text-[#5b6472]">
                                Upload an optional profile photo. JPG, PNG, and WebP are supported up to 5MB.
                            </p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    onChange={handleImageChange}
                                    className="hidden"
                                />
                                <Button
                                    type="button"
                                    variant="outline"
                                    className="border-[#e5e8ec] bg-white hover:bg-[#ffffff]"
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    {imagePreviewUrl ? 'Change Photo' : 'Upload Photo'}
                                </Button>
                                {(selectedImageFile || initialData?.imageUrl) && (
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        className="bg-[#f5f7f9] hover:bg-[#f5f7f9]"
                                        onClick={handleResetSelectedImage}
                                    >
                                        {selectedImageFile ? 'Remove Selection' : 'Reset Preview'}
                                    </Button>
                                )}
                            </div>
                            {selectedImageFile && (
                                <p className="mt-2 text-xs text-[#5b6472]">{selectedImageFile.name}</p>
                            )}
                        </div>
                    </div>
                </div>

                <Input
                    label="Full Name"
                    floatingLabel={false}
                    {...register('name')}
                    error={errors.name?.message}
                    placeholder="John Doe"
                />

                <Input
                    label="Email Address"
                    type="email"
                    floatingLabel={false}
                    {...register('email')}
                    error={errors.email?.message}
                    placeholder="john@example.com"
                    readOnly={isEdit}
                    helperText={isEdit ? 'The sign-in email cannot be changed' : undefined}
                />

                {!isEdit && (
                    <Input
                        label="Password"
                        type="password"
                        floatingLabel={false}
                        {...register('password')}
                        error={errors.password?.message}
                        placeholder="••••••••"
                        helperText="At least 6 characters"
                    />
                )}

                <Select
                    label="Role"
                    {...register('role')}
                    error={errors.role?.message}
                    options={[
                        { value: UserRole.EMPLOYEE, label: 'Employee' },
                        { value: UserRole.MANAGER, label: 'Manager' },
                        { value: UserRole.ADMIN, label: 'Admin' },
                    ]}
                />

                {selectedRole === UserRole.MANAGER ? (
                    <div className="space-y-3">
                        <label className="text-sm font-medium text-[#111727]">Assigned Branches</label>
                        <div className="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto p-4 border rounded-lg bg-gray-50">
                            {branches.map((branch) => (
                                <label key={branch.id} className="flex items-center space-x-2 text-sm">
                                    <input
                                        type="checkbox"
                                        value={branch.id}
                                        {...register('branchIds')}
                                        className="rounded border-gray-300 text-brown-600 focus:ring-brown-500"
                                    />
                                    <span>{formatBranchLabel(branch)}</span>
                                </label>
                            ))}
                        </div>
                        {errors.branchIds?.message && (
                            <p className="text-xs text-red-500 mt-1">{errors.branchIds.message}</p>
                        )}
                    </div>
                ) : (
                    <Select
                        label={selectedRole === UserRole.ADMIN ? 'Branch (Optional)' : 'Branch'}
                        {...register('branchId')}
                        error={errors.branchId?.message}
                        options={[
                            { value: '', label: 'No Branch Assigned' },
                            ...branches.map((b) => ({ value: b.id, label: formatBranchLabel(b) })),
                        ]}
                    />
                )}
            </div>

            <div className="flex justify-end gap-4 pt-4">
                <Button type="submit" isLoading={isLoading} fullWidth>
                    {isEdit ? 'Update Employee' : 'Create Employee'}
                </Button>
            </div>
        </form>
    );
}
