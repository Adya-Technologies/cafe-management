'use client';

import { FormEvent, ReactNode, useEffect, useState } from 'react';
import SettingsFields, { toForm, toInput } from '@/components/accounting/SettingsFields';
import LoadState from '@/components/operations/LoadState';
import { PageHeader } from '@/components/operations/ui';
import Button from '@/components/ui/Button';
import { accountingService, NoBooks } from '@/lib/api/accounting-service';
import { errorMessage } from '@/lib/api/operations-service';
import { useAuthStore } from '@/lib/store/auth-store';
import { useBooks, useBooksStore } from '@/lib/store/books-store';
import { toast } from '@/lib/store/toast-store';

function Setup({ info }: { info: NoBooks }) {
    const setSettings = useBooksStore((state) => state.setSettings);
    const [form, setForm] = useState(() => toForm({ startDate: `${info.today.slice(0, 7)}-01` }));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const submit = async (event: FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
            setSettings(await accountingService.setup(toInput(form)));
            toast.success('Your books are ready');
        } catch (failure) {
            setError(errorMessage(failure, 'Accounting could not be set up'));
            setBusy(false);
        }
    };

    return (
        <div className="mx-auto max-w-3xl">
            <PageHeader title="Set up accounting" description="Your sales, payments, purchases, expenses and stock will be booked for you from here on." />
            <form onSubmit={submit} className="panel p-5">
                <SettingsFields form={form} onChange={setForm} today={info.today} />
                {error && <p role="alert" className="mt-4 rounded-lg bg-[#fde0e3] px-3 py-2 text-sm text-[#9b1c2c]">{error}</p>}
                <div className="mt-6 flex justify-end"><Button type="submit" size="sm" isLoading={busy}>Start my books</Button></div>
            </form>
        </div>
    );
}

export default function AccountingLayout({ children }: { children: ReactNode }) {
    const user = useAuthStore((state) => state.user);
    const { settings, failed, load, userId } = useBooksStore();
    const { isOwner } = useBooks();
    const id = user?.id;

    useEffect(() => {
        if (id) void load(id);
    }, [id, load]);

    if (!id || userId !== id || !settings) return <LoadState failed={failed} onRetry={() => id && void load(id)} />;
    if (settings.ready) return <>{children}</>;
    if (!isOwner) return <p className="panel p-10 text-center text-sm">Accounting has not been set up yet. Ask the owner of the cafe to do it.</p>;
    return <Setup info={settings} />;
}
