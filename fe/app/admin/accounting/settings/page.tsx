'use client';

import { FormEvent, ReactNode, useState } from 'react';
import SettingsFields, { toForm, toInput } from '@/components/accounting/SettingsFields';
import { MoneyField, Notice, TextField } from '@/components/accounting/ui';
import LoadState from '@/components/operations/LoadState';
import { PageHeader } from '@/components/operations/ui';
import Button from '@/components/ui/Button';
import { Account, accountingService, OpeningBalance } from '@/lib/api/accounting-service';
import { errorMessage, operationsService, Supplier } from '@/lib/api/operations-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useBooks, useBooksStore } from '@/lib/store/books-store';
import { toast } from '@/lib/store/toast-store';
import { dayLabel, shiftDay } from '@/lib/utils/books';

function Panel({ title, description, onSubmit, children, actions }: { title: string; description: string; onSubmit: () => Promise<void>; children: ReactNode; actions: (busy: boolean) => ReactNode }) {
    const [busy, setBusy] = useState(false);
    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
            await onSubmit();
        } catch (error) {
            toast.error(errorMessage(error, 'This could not be saved'));
        } finally {
            setBusy(false);
        }
    };
    return (
        <form onSubmit={submit} className="panel p-5">
            <h2 className="text-[15px] font-semibold">{title}</h2>
            <p className="mb-4 mt-1 text-sm text-[#5b6472]">{description}</p>
            {children}
            <div className="mt-5 flex flex-wrap justify-end gap-2">{actions(busy)}</div>
        </form>
    );
}

const keyOf = (accountId: string, supplierId: string | null) => `${accountId}|${supplierId ?? ''}`;

function OpeningForm({ accounts, suppliers, saved, branchId }: { accounts: Account[]; suppliers: Supplier[]; saved: OpeningBalance[]; branchId: string }) {
    const { branchName, settings } = useBooks();
    const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(saved.map((row) => [keyOf(row.accountId, row.supplierId), String(row.amount)])));
    const payable = accounts.find((account) => account.systemKey === 'PAYABLE');
    const plain = accounts.filter((account) => ['ASSET', 'LIABILITY', 'EQUITY'].includes(account.type) && account.isActive && !['RECEIVABLE', 'STOCK', 'OPENING', 'PAYABLE'].includes(account.systemKey ?? ''));
    const field = (accountId: string, supplierId: string | null, label: string) => {
        const key = keyOf(accountId, supplierId);
        return <MoneyField key={key} label={label} min={undefined} value={values[key] ?? ''} onChange={(event) => setValues((prev) => ({ ...prev, [key]: event.target.value }))} />;
    };
    return (
        <Panel
            title={`Opening balances${branchName && `, ${branchName}`}`}
            description={`What you had and owed at the start of ${dayLabel(settings.startDate)}. Stock and unpaid orders are filled in for you.`}
            onSubmit={async () => {
                const balances = Object.entries(values).filter(([, value]) => Number(value)).map(([key, value]) => {
                    const [accountId, supplierId] = key.split('|');
                    return { accountId, supplierId: supplierId || null, amount: Number(value) };
                });
                await accountingService.setOpeningBalances(branchId, balances);
                toast.success('Opening balances saved');
            }}
            actions={(busy) => <Button type="submit" size="sm" isLoading={busy}>Save balances</Button>}
        >
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{plain.map((account) => field(account.id, null, account.name))}</div>
            {payable && (
                <>
                    <h3 className="mb-3 mt-6 text-sm font-semibold">Owed to suppliers</h3>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {suppliers.map((supplier) => field(payable.id, supplier.id, supplier.name))}
                        {field(payable.id, null, 'No supplier named')}
                    </div>
                </>
            )}
        </Panel>
    );
}

function Opening({ branchId }: { branchId: string }) {
    const { data, failed, reload } = useLoad(async () => ({
        accounts: await accountingService.accounts(branchId),
        suppliers: await operationsService.list<Supplier>('suppliers', branchId),
        saved: await accountingService.openingBalances(branchId),
    }), [branchId]);
    return data ? <OpeningForm {...data} branchId={branchId} /> : <LoadState failed={failed} onRetry={() => void reload()} />;
}

export default function AccountingSettingsPage() {
    const { settings, isOwner, branchId } = useBooks();
    const setSettings = useBooksStore((state) => state.setSettings);
    const [form, setForm] = useState(() => toForm(settings));
    const [closing, setClosing] = useState(settings.lockedThrough ?? '');
    if (!isOwner) return <p className="panel p-10 text-center text-sm">Only the owner can change these settings.</p>;
    const yesterday = shiftDay(settings.today, -1);

    return (
        <div>
            <PageHeader title="Accounting settings" />
            <div className="space-y-3.5">
                <Panel title="Your books" description="Changing the start or VAT date books the affected sales, purchases and expenses again."
                    onSubmit={async () => {
                        setSettings(await accountingService.updateSettings(toInput(form)));
                        toast.success('Settings saved');
                    }}
                    actions={(busy) => <Button type="submit" size="sm" isLoading={busy}>Save</Button>}>
                    <SettingsFields form={form} onChange={setForm} today={settings.today} started={settings.startDate} />
                </Panel>
                {branchId && <Opening key={branchId} branchId={branchId} />}
                <Panel title="Close a period" description="Once your figures are final, such as after filing VAT, close the books so they cannot change. Later corrections land on the first open day."
                    onSubmit={async () => {
                        setSettings(await accountingService.lock(closing));
                        toast.success(`Books closed up to ${dayLabel(closing)}`);
                    }}
                    actions={(busy) => (
                        <>
                            {settings.lockedThrough && <Button type="button" size="sm" variant="outline" onClick={async () => {
                                try {
                                    setSettings(await accountingService.lock(null));
                                    setClosing('');
                                    toast.success('Books reopened');
                                } catch (error) {
                                    toast.error(errorMessage(error, 'The books could not be reopened'));
                                }
                            }}>Reopen</Button>}
                            <Button type="submit" size="sm" isLoading={busy}>Close books</Button>
                        </>
                    )}>
                    {settings.lockedThrough && <Notice>The books are closed up to {dayLabel(settings.lockedThrough)}.</Notice>}
                    <div className="max-w-xs"><TextField label="Close up to and including" type="date" required min={settings.startDate} max={yesterday} value={closing} onChange={(event) => setClosing(event.target.value)} /></div>
                </Panel>
            </div>
        </div>
    );
}
