'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import Image from 'next/image';
import Link from 'next/link';
import { authService } from '@/lib/api/auth-service';
import { useAuthStore } from '@/lib/store/auth-store';
import { registerSchema, RegisterFormData } from '@/lib/utils/validation';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';

export default function RegisterPage() {
    const router = useRouter();
    const setAuth = useAuthStore((state) => state.setAuth);
    const [error, setError] = useState<string>('');
    const [isLoading, setIsLoading] = useState(false);

    const {
        register,
        handleSubmit,
        formState: { errors },
    } = useForm<RegisterFormData>({
        resolver: zodResolver(registerSchema),
    });

    const onSubmit = async (data: RegisterFormData) => {
        try {
            setIsLoading(true);
            setError('');

            const response = await authService.register(data);
            setAuth(response.user, response.accessToken, response.refreshToken);

            // New sign-ups are always the ADMIN/owner of a fresh cafe.
            router.push('/admin');
        } catch (err: unknown) {
            const message = err instanceof Error ? err.message : 'Registration failed. Please try again.';
            setError(message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="app-shell flex min-h-screen items-center justify-center p-4">
            <div className="w-full max-w-sm">
                <div className="panel p-7">
                    <div className="mb-6">
                        <Image src="/logo.png" alt="ST Technology, your end-to-end IT partner" width={599} height={339} priority className="mx-auto mb-7 h-auto w-44" />
                        <h1 className="text-2xl font-bold">Create your cafe</h1>
                        <p className="mt-1 text-sm text-[#5b6472]">For owners. You add your staff after signing up.</p>
                    </div>

                    {error && <div role="alert" className="mb-5 rounded-lg bg-[#fde0e3] p-3 text-sm text-[#9b1c2c]">{error}</div>}

                    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
                        <Input label="Cafe name" autoComplete="organization" floatingLabel={false} placeholder="Himalayan Coffee House" {...register('cafeName')} error={errors.cafeName?.message} />
                        <Input label="Your name" autoComplete="name" floatingLabel={false} placeholder="Full name" {...register('name')} error={errors.name?.message} />
                        <Input label="Email" type="email" autoComplete="email" floatingLabel={false} placeholder="name@example.com" {...register('email')} error={errors.email?.message} />
                        <Input label="Password" type="password" autoComplete="new-password" floatingLabel={false} placeholder="At least 6 characters" {...register('password')} error={errors.password?.message} />
                        <Button type="submit" fullWidth isLoading={isLoading} className="mt-6">Create account</Button>
                    </form>
                    <p className="mt-6 border-t border-[#e5e8ec] pt-5 text-center text-sm text-[#5b6472]">
                        Already have an account? <Link href="/login" className="font-semibold text-brand-600">Sign in</Link>
                    </p>
                </div>
                <p className="mt-5 text-center text-sm text-[#5b6472]">Cafe Management System © 2026</p>
            </div>
        </div>
    );
}
