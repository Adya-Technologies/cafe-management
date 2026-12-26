'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Amount, BranchToggle, FormModal, Notice, SelectField, TextField } from '@/components/accounting/ui';
import LoadState from '@/components/operations/LoadState';
import { DataTable, PageHeader, RowButton } from '@/components/operations/ui';
import Button from '@/components/ui/Button';
import { Account, accountingService, AccountType } from '@/lib/api/accounting-service';
import { errorMessage } from '@/lib/api/operations-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useBooks } from '@/lib/store/books-store';
import { toast } from '@/lib/store/toast-store';

const GROUPS: { type: AccountType; title: string; example: string; code: string }[] = [
    { type: 'ASSET', title: 'What the cafe has', example: 'Money or things you own', code: '1' },
    { type: 'LIABILITY', title: 'What the cafe owes', example: 'Money you owe', code: '2' },
    { type: 'EQUITY', title: "Owner's share", example: "Owner's share", code: '3' },
    { type: 'INCOME', title: 'Income', example: 'Income', code: '4' },
    { type: 'EXPENSE', title: 'Costs', example: 'Costs', code: '6' },
];

export default function AccountsPage() {
    const { viewBranch, isOwner } = useBooks();
    const { data, failed, reload } = useLoad(() => accountingService.accounts(viewBranch), [viewBranch]);
    const [showHidden, setShowHidden] = useState(false);
    const [renaming, setRenaming] = useState<Account | null>(null);
    const [adding, setAdding] = useState<{ type: AccountType; code: string; isMoney: boolean } | null>(null);
    const [name, setName] = useState('');

    const nextCode = (type: AccountType) => {
        const first = GROUPS.find((group) => group.type === type)!.code;
        const used = (data ?? []).filter((account) => account.code.startsWith(first) && account.code.length === 4).map((account) => Number(account.code));
        return String(Math.max(Number(`${first}000`), ...used) + 10);
    };
    const toggle = async (account: Account) => {
        try {
            await accountingService.updateAccount(account.id, { isActive: !account.isActive });
            toast.success(account.isActive ? `${account.name} hidden` : `${account.name} is back`);
            void reload();
        } catch (error) {
            toast.error(errorMessage(error, 'That did not work'));
        }
    };

    return (
        <div>
            <PageHeader title="Accounts" description="Open an account to see everything that went in and out.">
                <BranchToggle />
                {isOwner && <Button size="sm" className="min-h-10" disabled={!data} onClick={() => { setName(''); setAdding({ type: 'ASSET', code: nextCode('ASSET'), isMoney: true }); }}>Add account</Button>}
            </PageHeader>
            {data && failed && <Notice tone="warn">This could not be updated. Showing the last balances that loaded.</Notice>}
            {!data ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <div className="space-y-3.5">
                    {GROUPS.map((group) => (
                        <section key={group.type} className="panel">
                            <header className="border-b border-[#e5e8ec] px-4 py-3"><h2 className="text-[15px] font-semibold">{group.title}</h2></header>
                            <DataTable
                                rows={data.filter((account) => account.type === group.type && (showHidden || account.isActive))}
                                empty="No accounts."
                                columns={[
                                    { label: 'Account', render: (row) => <Link href={`/admin/accounting/accounts/${row.id}`} className="text-brand-600 hover:underline">{row.name}</Link> },
                                    { label: 'Code', render: (row) => row.code },
                                    { label: 'Balance (Rs.)', numeric: true, render: (row) => <Amount value={row.balance} /> },
                                ]}
                                actions={isOwner ? (row) => (
                                    <>
                                        <RowButton onClick={() => { setName(row.name); setRenaming(row); }}>Rename</RowButton>
                                        {!row.systemKey && <RowButton onClick={() => void toggle(row)}>{row.isActive ? 'Hide' : 'Show'}</RowButton>}
                                    </>
                                ) : undefined}
                            />
                        </section>
                    ))}
                    <label className="flex min-h-11 items-center gap-2 text-sm">
                        <input type="checkbox" checked={showHidden} onChange={(event) => setShowHidden(event.target.checked)} className="h-4 w-4 accent-brand-600" /> Include hidden accounts
                    </label>
                </div>
            )}
            {renaming && (
                <FormModal title="Rename account" size="sm" onClose={() => setRenaming(null)} onSubmit={async () => {
                    await accountingService.updateAccount(renaming.id, { name });
                    setRenaming(null);
                    void reload();
                }}>
                    <TextField label="Name" required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} />
                </FormModal>
            )}
            {adding && (
                <FormModal title="Add account" size="md" onClose={() => setAdding(null)} onSubmit={async () => {
                    await accountingService.createAccount({ ...adding, name });
                    toast.success(`${name} added`);
                    setAdding(null);
                    void reload();
                }}>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <TextField label="Name" wide required maxLength={80} value={name} onChange={(event) => setName(event.target.value)} placeholder="Such as Nabil Bank" />
                        <SelectField label="Kind" value={adding.isMoney ? 'MONEY' : adding.type} onChange={(event) => {
                            const isMoney = event.target.value === 'MONEY';
                            const type = isMoney ? 'ASSET' : (event.target.value as AccountType);
                            setAdding({ type, isMoney, code: nextCode(type) });
                        }} hint={adding.type === 'EXPENSE' ? 'You can pick this on the Expenses page.' : undefined}>
                            <option value="MONEY">Cash, bank or wallet</option>
                            {GROUPS.map((group) => <option key={group.type} value={group.type}>{group.type === 'ASSET' ? 'Something else you own' : group.example}</option>)}
                        </SelectField>
                        <TextField label="Code" required pattern="\d{3,10}" title="3 to 10 digits" value={adding.code} onChange={(event) => setAdding({ ...adding, code: event.target.value })} />
                    </div>
                </FormModal>
            )}
        </div>
    );
}
