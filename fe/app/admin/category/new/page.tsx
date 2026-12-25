'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function CategoryRedirectPage() {
    const router = useRouter();

    useEffect(() => {
        router.replace('/admin/category');
    }, [router]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-[#f5f7f9] text-[#111727]">
            Redirecting to categories...
        </div>
    );
}
