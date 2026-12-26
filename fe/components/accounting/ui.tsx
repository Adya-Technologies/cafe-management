'use client';

import { FormEvent, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, useId, useState } from 'react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import { BooksSettings } from '@/lib/api/accounting-service';
import { errorMessage } from '@/lib/api/operations-service';
import { useBooks, useBooksStore } from '@/lib/store/books-store';
import { useAuthStore } from '@/lib/store/auth-store';
import { amount, Period, periodFor, PERIODS } from '@/lib/utils/books';
import { cn } from '@/lib/utils/cn';

const control = 'h-11 w-full rounded-lg border px-3 text-sm';

export function Labelled({ label, hint, wide, children }: { label: string; hint?: ReactNode; wide?: boolean; children: (id: string) => ReactNode }) {
    const id = useId();
    return (
        <div className={wide ? 'sm:col-span-2' : ''}>
            <label htmlFor={id} className="mb-1 block text-sm font-medium">{label}</label>
            {children(id)}
            {hint && <p className="mt-1 text-[13px] text-[#5b6472]">{hint}</p>}
        </div>
    );
}

export function TextField({ label, hint, wide, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; wide?: boolean }) {
    return <Labelled label={label} hint={hint} wide={wide}>{(id) => <input id={id} {...props} className={control} />}</Labelled>;
}

export function MoneyField(props: Parameters<typeof TextField>[0]) {
    return <TextField type="number" inputMode="decimal" step="0.01" min="0" {...props} />;
}

export function SelectField({ label, hint, wide, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string; hint?: ReactNode; wide?: boolean }) {
    return <Labelled label={label} hint={hint} wide={wide}>{(id) => <select id={id} {...props} className={control}>{children}</select>}</Labelled>;
}

/** A form in a dialog that shows the server's own words when something is wrong. */
export function FormModal({ title, onClose, onSubmit, submitLabel = 'Save', size = 'lg', children }: {
    title: string;
    onClose: () => void;
    onSubmit: () => Promise<unknown>;
    submitLabel?: string;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    children: ReactNode;
}) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const submit = async (event: FormEvent) => {
        event.preventDefault();
        if (busy) return;
        setBusy(true);
        setError('');
        try {
            await onSubmit();
        } catch (failure) {
            setError(errorMessage(failure, 'This could not be saved'));
        } finally {
            setBusy(false);
        }
    };
    return (
        <Modal isOpen onClose={onClose} title={title} size={size} theme="light">
            <form onSubmit={submit}>
                <div className="-m-1 max-h-[62vh] overflow-y-auto p-1">{children}</div>
                {error && <p role="alert" className="mt-4 rounded-lg bg-[#fde0e3] px-3 py-2 text-sm text-[#9b1c2c]">{error}</p>}
                <div className="mt-6 flex justify-end gap-2">
                    <Button type="button" size="sm" variant="outline" onClick={onClose}>Cancel</Button>
                    <Button type="submit" size="sm" isLoading={busy}>{submitLabel}</Button>
                </div>
            </form>
        </Modal>
    );
}

/** This branch or all of them. Managers only ever see their own branch. */
export function BranchToggle() {
    const { isOwner, branchName } = useBooks();
    const branches = useAuthStore((state) => state.user?.branches?.length ?? 0);
    const { allBranches, setAllBranches } = useBooksStore();
    if (!isOwner || branches < 2) return null;
    return (
        <select value={allBranches ? 'all' : 'one'} onChange={(event) => setAllBranches(event.target.value === 'all')} aria-label="Branches shown" className="h-10 max-w-52 rounded-lg border px-3 text-sm">
            <option value="all">All branches</option>
            <option value="one">{branchName}</option>
        </select>
    );
}

export interface PeriodState extends Period {
    preset: string;
}
export const startPeriod = (settings: BooksSettings, preset = 'month'): PeriodState => ({ preset, ...periodFor(preset, settings) });

export function PeriodPicker({ value, onChange, asOf }: { value: PeriodState; onChange: (value: PeriodState) => void; asOf?: boolean }) {
    const { settings } = useBooks();
    const pick = (key: 'from' | 'to', day: string) => day && onChange({ ...value, preset: 'custom', [key]: day });
    const input = 'h-10 rounded-lg border px-3 text-sm';
    return (
        <>
            <select value={value.preset} onChange={(event) => event.target.value !== 'custom' && onChange(startPeriod(settings, event.target.value))} aria-label="Period" className={input}>
                {PERIODS.map((period) => <option key={period.value} value={period.value}>{period.label}</option>)}
                <option value="custom">Custom dates</option>
            </select>
            {!asOf && <input type="date" aria-label="From" value={value.from} max={value.to} onChange={(event) => pick('from', event.target.value)} className={input} />}
            <input type="date" aria-label={asOf ? 'As of' : 'To'} value={value.to} min={asOf ? undefined : value.from} onChange={(event) => pick('to', event.target.value)} className={input} />
        </>
    );
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'warn'; children: ReactNode }) {
    return <div className={cn('mb-4 rounded-lg px-4 py-3 text-sm', tone === 'warn' ? 'bg-[#fff0c2] text-[#6e4a00]' : 'bg-brand-50 text-brand-900')}>{children}</div>;
}

export function Amount({ value, strong }: { value: number; strong?: boolean }) {
    return <span className={cn('tabular-nums', strong && 'font-bold', value < 0 && 'text-[#b42336]')}>{amount(value)}</span>;
}
