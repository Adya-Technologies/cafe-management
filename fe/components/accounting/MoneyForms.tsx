'use client';

import { useState } from 'react';
import LoadState from '@/components/operations/LoadState';
import { Account, accountingService, MoneyKind } from '@/lib/api/accounting-service';
import { operationsService, Supplier } from '@/lib/api/operations-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useBooks } from '@/lib/store/books-store';
import { toast } from '@/lib/store/toast-store';
import { formatRs } from '@/lib/utils/currency';
import { FormModal, MoneyField, Notice, SelectField, TextField } from './ui';

const KINDS: { value: MoneyKind; label: string; from?: string; to?: string; extra?: string; vat?: boolean }[] = [
    { value: 'SUPPLIER_PAYMENT', label: 'Paid a supplier', from: 'Paid from' },
    { value: 'TRANSFER', label: 'Moved money between accounts', from: 'From', to: 'To', extra: 'Fee taken (Rs.)' },
    { value: 'OWNER_IN', label: 'Owner put money in', from: 'Into' },
    { value: 'OWNER_OUT', label: 'Owner took money out', from: 'From' },
    { value: 'OTHER_INCOME', label: 'Other income', from: 'Into' },
    { value: 'EQUIPMENT', label: 'Bought equipment or furniture', from: 'Paid from' },
    { value: 'LOAN_IN', label: 'Received a loan', from: 'Into' },
    { value: 'LOAN_OUT', label: 'Repaid a loan', from: 'Paid from', extra: 'Interest in that amount (Rs.)' },
    { value: 'VAT_PAYMENT', label: 'Paid VAT to the tax office', from: 'Paid from', vat: true },
];

const moneyOptions = (accounts: Account[]) =>
    accounts.filter((account) => account.isMoney && account.isActive).map((account) => (
        <option key={account.id} value={account.id}>{account.name} ({formatRs(account.balance)})</option>
    ));

interface Props {
    onClose: () => void;
    onSaved: () => void;
}

export function RecordMoney({ onClose, onSaved, kind: firstKind = 'SUPPLIER_PAYMENT', supplierId: firstSupplier = '', amount: firstAmount = '', branchId: forBranch }: Props & { kind?: MoneyKind; supplierId?: string; amount?: string; branchId?: string }) {
    const { settings, branchId: selected, branchName } = useBooks();
    const branchId = forBranch ?? selected;
    const { data, failed, reload } = useLoad(
        async () => ({ accounts: await accountingService.accounts(branchId), suppliers: await operationsService.list<Supplier>('suppliers', branchId), owed: await accountingService.payables(branchId) }),
        [branchId]
    );
    const [kindValue, setKind] = useState<MoneyKind>(firstKind);
    const [form, setForm] = useState({ date: settings.today, amount: firstAmount, accountId: '', toAccountId: '', supplierId: firstSupplier, extra: '', note: '' });
    const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((prev) => ({ ...prev, [key]: event.target.value }));
    const kind = KINDS.find((entry) => entry.value === kindValue)!;
    const owed = data?.owed.rows.find((row) => (row.supplierId ?? '') === form.supplierId)?.owed ?? 0;

    return (
        <FormModal title="Record money" onClose={onClose} onSubmit={async () => {
            await accountingService.recordMoney({
                kind: kindValue, branchId, date: form.date, amount: form.amount, accountId: form.accountId, note: form.note,
                ...(kind.to && { toAccountId: form.toAccountId }),
                ...(kind.extra && form.extra && { extra: form.extra }),
                ...(kindValue === 'SUPPLIER_PAYMENT' && form.supplierId && { supplierId: form.supplierId }),
            });
            toast.success('Recorded in the books');
            onSaved();
        }}>
            {!data ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <>
                    {!forBranch && branchName && <p className="mb-4 text-sm text-[#5b6472]">For {branchName}</p>}
                    <div className="grid gap-4 sm:grid-cols-2">
                        <SelectField label="What happened?" wide value={kindValue} onChange={(event) => setKind(event.target.value as MoneyKind)}>
                            {KINDS.filter((entry) => !entry.vat || settings.vatFrom).map((entry) => <option key={entry.value} value={entry.value}>{entry.label}</option>)}
                        </SelectField>
                        {kindValue === 'SUPPLIER_PAYMENT' && (
                            <SelectField label="Supplier" wide value={form.supplierId} onChange={set('supplierId')} hint={`You owe ${formatRs(owed)}`}>
                                <option value="">No supplier named</option>
                                {data.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                            </SelectField>
                        )}
                        <MoneyField label="Amount (Rs.)" required min="0.01" value={form.amount} onChange={set('amount')} />
                        <TextField label="Date" type="date" required min={settings.startDate} max={settings.today} value={form.date} onChange={set('date')} />
                        <SelectField label={kind.from!} required value={form.accountId} onChange={set('accountId')}>
                            <option value="">Select...</option>
                            {moneyOptions(data.accounts)}
                        </SelectField>
                        {kind.to && (
                            <SelectField label={kind.to} required value={form.toAccountId} onChange={set('toAccountId')}>
                                <option value="">Select...</option>
                                {moneyOptions(data.accounts)}
                            </SelectField>
                        )}
                        {kind.extra && <MoneyField label={kind.extra} value={form.extra} onChange={set('extra')} />}
                        <TextField label="Note" wide maxLength={200} value={form.note} onChange={set('note')} />
                    </div>
                </>
            )}
        </FormModal>
    );
}

export function CountMoney({ onClose, onSaved }: Props) {
    const { branchId, branchName } = useBooks();
    const { data, failed, reload } = useLoad(() => accountingService.accounts(branchId), [branchId]);
    const [accountId, setAccountId] = useState('');
    const [counted, setCounted] = useState('');
    const [note, setNote] = useState('');
    const account = data?.find((entry) => entry.id === accountId) ?? data?.find((entry) => entry.systemKey === 'CASH');
    const difference = account && counted !== '' ? Math.round((Number(counted) - account.balance) * 100) / 100 : null;

    return (
        <FormModal title="Count money" submitLabel="Save count" onClose={onClose} onSubmit={async () => {
            const result = await accountingService.countMoney({ branchId, accountId: account!.id, counted, note });
            toast.success(result.difference ? `Saved. ${formatRs(Math.abs(result.difference))} ${result.difference > 0 ? 'more' : 'less'} than the books` : 'Saved. It matches the books');
            onSaved();
        }}>
            {!data || !account ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <>
                    <p className="mb-4 text-sm text-[#5b6472]">Count the drawer, or look up the balance in your bank or wallet app. Any difference is booked as cash short or over{branchName && ` for ${branchName}`}.</p>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <SelectField label="Where" value={account.id} onChange={(event) => setAccountId(event.target.value)}>{moneyOptions(data)}</SelectField>
                        <MoneyField label="Amount you counted (Rs.)" required value={counted} onChange={(event) => setCounted(event.target.value)} />
                        <TextField label="Note" wide maxLength={200} value={note} onChange={(event) => setNote(event.target.value)} />
                    </div>
                    {account.balance < 0 && (
                        <div className="mt-4">
                            <Notice tone="warn">The books show less than nothing here, which usually means an opening balance or a transfer is missing. Add that first, or this count will show up as profit.</Notice>
                        </div>
                    )}
                    {difference !== null && (
                        <div className="mt-4" aria-live="polite">
                            <Notice tone={difference ? 'warn' : 'info'}>
                                The books say {formatRs(account.balance)}. {difference ? `You have ${formatRs(Math.abs(difference))} ${difference > 0 ? 'more' : 'less'}.` : 'That matches.'}
                            </Notice>
                        </div>
                    )}
                </>
            )}
        </FormModal>
    );
}
