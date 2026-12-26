'use client';

import { FormEvent, ReactNode, useCallback, useEffect, useId, useState } from 'react';
import Button from '@/components/ui/Button';
import Modal from '@/components/ui/Modal';
import Spinner from '@/components/ui/Spinner';
import Toast from '@/components/ui/Toast';
import Icon from '@/components/shell/Icon';
import { BaseRecord, errorMessage, operationsService, ResourceName } from '@/lib/api/operations-service';
import { useAuthStore } from '@/lib/store/auth-store';
import { Column, DataTable, PageHeader, RowButton, Stat, StatCards } from './ui';

export interface Option {
    value: string;
    label: string;
}

export interface Field {
    name: string;
    label: string;
    type?: 'text' | 'number' | 'date' | 'datetime-local' | 'tel' | 'email' | 'select' | 'textarea' | 'checkbox';
    required?: boolean;
    options?: Option[];
    /** Select only: keep showing a saved value that is not one of the options. */
    keepSaved?: boolean;
    min?: number;
    step?: string;
    placeholder?: string;
    initial?: string | boolean;
    wide?: boolean;
}

type Values = Record<string, string | boolean>;

export interface RowTools {
    /** Runs a change, reloads the list and reports the outcome. */
    run: (action: () => Promise<unknown>, success: string) => Promise<void>;
}

interface ResourcePageProps<T extends BaseRecord> {
    resource: ResourceName;
    title: string;
    description: string;
    /** Singular name used in buttons and messages, e.g. "supplier". */
    noun: string;
    fields: Field[];
    columns: Column<T>[];
    searchText: (row: T) => string;
    stats?: (rows: T[]) => Stat[];
    filter?: { label: string; options: Option[]; match: (row: T, value: string) => boolean };
    /** Extra buttons beside "Add". */
    headerActions?: (tools: RowTools) => ReactNode;
    rowActions?: (row: T, tools: RowTools) => ReactNode;
    canEdit?: (row: T) => boolean;
    canDelete?: (row: T) => boolean;
    /** Extra form content whose values are merged into the saved record. */
    extraForm?: {
        initial: (row: T | null) => unknown;
        /** `values` holds what is typed in the other fields. */
        render: (value: unknown, onChange: (value: unknown) => void, values: Values) => ReactNode;
        toPayload: (value: unknown) => Record<string, unknown>;
    };
}

const PAGE_SIZE = 25;
const pad = (value: number) => String(value).padStart(2, '0');

/** Local date/time in the shape the browser's date inputs expect. */
export const toDateInput = (value: string | Date, withTime = false) => {
    const date = new Date(value);
    const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    return withTime ? `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}` : day;
};

const initialValues = (fields: Field[], row: BaseRecord | null): Values =>
    Object.fromEntries(
        fields.map((field) => {
            const raw = row ? (row as unknown as Record<string, unknown>)[field.name] : undefined;
            if (row && raw !== undefined) {
                if (field.type === 'checkbox') return [field.name, Boolean(raw)];
                if (raw === null) return [field.name, ''];
                if (field.type === 'date' || field.type === 'datetime-local')
                    return [field.name, toDateInput(String(raw), field.type === 'datetime-local')];
                return [field.name, String(raw)];
            }
            return [field.name, field.initial ?? (field.type === 'checkbox' ? true : '')];
        })
    );

const toPayload = (fields: Field[], values: Values) =>
    Object.fromEntries(
        fields.map((field) => {
            const value = values[field.name];
            if ((field.type === 'date' || field.type === 'datetime-local') && value) {
                // Without a time the browser would read the date as UTC and can shift it by a day.
                const local = field.type === 'date' ? `${value}T00:00` : String(value);
                return [field.name, new Date(local).toISOString()];
            }
            return [field.name, value === '' ? null : value];
        })
    );

export default function ResourcePage<T extends BaseRecord>(props: ResourcePageProps<T>) {
    const { resource, title, description, noun, fields, columns, searchText, stats, filter, headerActions, rowActions, canEdit, canDelete, extraForm } = props;
    const branchId = useAuthStore((state) => state.selectedBranchId);
    const formId = useId();
    const [rows, setRows] = useState<T[]>([]);
    const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
    const [query, setQuery] = useState('');
    const [filterValue, setFilterValue] = useState('');
    const [visible, setVisible] = useState(PAGE_SIZE);
    const [editing, setEditing] = useState<T | 'new' | null>(null);
    const [deleting, setDeleting] = useState<T | null>(null);
    const [values, setValues] = useState<Values>({});
    const [extra, setExtra] = useState<unknown>(null);
    const [formError, setFormError] = useState('');
    const [busy, setBusy] = useState(false);
    const [toast, setToast] = useState<{ message: string; type: 'success' | 'error'; isVisible: boolean }>({ message: '', type: 'success', isVisible: false });

    const load = useCallback(async () => {
        try {
            setRows(await operationsService.list<T>(resource, branchId));
            setState('ready');
        } catch {
            setState('error');
        }
    }, [resource, branchId]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the request resolves
        void load();
    }, [load]);

    const notify = (message: string, type: 'success' | 'error') => setToast({ message, type, isVisible: true });

    const run: RowTools['run'] = async (action, success) => {
        if (busy) return;
        setBusy(true);
        try {
            await action();
            notify(success, 'success');
        } catch (error) {
            notify(errorMessage(error, 'That did not work. Please try again.'), 'error');
        } finally {
            await load();
            setBusy(false);
        }
    };

    const openForm = (row: T | null) => {
        setValues(initialValues(fields, row));
        setExtra(extraForm?.initial(row) ?? null);
        setFormError('');
        setEditing(row ?? 'new');
    };

    const save = async (event: FormEvent) => {
        event.preventDefault();
        if (busy || !editing) return;
        setBusy(true);
        setFormError('');
        const payload = { ...toPayload(fields, values), ...(extraForm?.toPayload(extra) ?? {}) };
        try {
            if (editing === 'new') await operationsService.create(resource, { ...payload, branchId });
            else await operationsService.update(resource, editing.id, payload);
            setEditing(null);
            notify(editing === 'new' ? `Added ${noun}` : `Saved ${noun}`, 'success');
            await load();
        } catch (error) {
            setFormError(errorMessage(error, `Could not save this ${noun}`));
        } finally {
            setBusy(false);
        }
    };

    const remove = async () => {
        if (!deleting) return;
        const { id } = deleting;
        setDeleting(null);
        await run(() => operationsService.remove(resource, id), `Deleted ${noun}`);
    };

    const needle = query.trim().toLowerCase();
    const matching = rows.filter(
        (row) => (!needle || searchText(row).toLowerCase().includes(needle)) && (!filterValue || filter?.match(row, filterValue))
    );

    return (
        <div>
            <Toast message={toast.message} type={toast.type} isVisible={toast.isVisible} onClose={() => setToast((prev) => ({ ...prev, isVisible: false }))} />
            <PageHeader title={title} description={description}>
                {headerActions?.({ run })}
                <Button size="sm" onClick={() => openForm(null)} disabled={!branchId} className="min-h-10">
                    <Icon name="plus" /> Add {noun}
                </Button>
            </PageHeader>

            {!branchId && <p className="panel mb-4 p-4 text-sm">Add a branch first. Records on this page belong to a branch.</p>}

            {state === 'loading' && <div className="flex h-64 items-center justify-center"><Spinner size="lg" /></div>}
            {state === 'error' && (
                <div className="panel p-10 text-center">
                    <p className="mb-4 text-sm">This list could not be loaded.</p>
                    <Button size="sm" variant="outline" onClick={() => void load()}>Try again</Button>
                </div>
            )}
            {state === 'ready' && (
                <>
                    {stats && <StatCards stats={stats(rows)} />}
                    <section className="panel">
                        <div className="flex flex-wrap gap-2 border-b border-[#e5e8ec] p-3">
                            <input type="search" value={query} onChange={(event) => { setQuery(event.target.value); setVisible(PAGE_SIZE); }} placeholder={`Search ${title.toLowerCase()}`} aria-label={`Search ${title.toLowerCase()}`} className="h-10 min-w-0 flex-1 rounded-lg border px-3 text-sm sm:max-w-xs" />
                            {filter && (
                                <select value={filterValue} onChange={(event) => { setFilterValue(event.target.value); setVisible(PAGE_SIZE); }} aria-label={filter.label} className="h-10 rounded-lg border px-3 text-sm">
                                    <option value="">{filter.label}</option>
                                    {filter.options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                                </select>
                            )}
                        </div>
                        <DataTable
                            columns={columns}
                            rows={matching.slice(0, visible)}
                            empty={rows.length ? 'Nothing matches your search.' : `Nothing here yet. Use "Add ${noun}" to create the first one.`}
                            actions={(row) => (
                                <>
                                    {rowActions?.(row, { run })}
                                    {(canEdit?.(row) ?? true) && <RowButton onClick={() => openForm(row)}>Edit</RowButton>}
                                    {(canDelete?.(row) ?? true) && <RowButton danger onClick={() => setDeleting(row)}>Delete</RowButton>}
                                </>
                            )}
                        />
                        {matching.length > visible && (
                            <div className="border-t border-[#e5e8ec] p-3 text-center">
                                <Button size="sm" variant="outline" onClick={() => setVisible(visible + PAGE_SIZE)}>Show more ({matching.length - visible} left)</Button>
                            </div>
                        )}
                    </section>
                </>
            )}

            <Modal isOpen={editing !== null} onClose={() => setEditing(null)} title={editing === 'new' ? `Add ${noun}` : `Edit ${noun}`} size="lg" theme="light">
                <form onSubmit={save}>
                    <div className="-m-1 grid max-h-[62vh] gap-4 overflow-y-auto p-1 sm:grid-cols-2">
                        {fields.map((field) => {
                            const id = `${formId}-${field.name}`;
                            const set = (value: string | boolean) => setValues((prev) => ({ ...prev, [field.name]: value }));
                            const value = values[field.name] ?? '';
                            if (field.type === 'checkbox')
                                return (
                                    <label key={field.name} className="flex min-h-11 items-center gap-2 self-end text-sm font-medium">
                                        <input type="checkbox" checked={Boolean(value)} onChange={(event) => set(event.target.checked)} className="h-4 w-4 accent-brand-600" />
                                        {field.label}
                                    </label>
                                );
                            const common = { id, required: field.required, value: String(value), className: 'w-full rounded-lg border px-3 text-sm' };
                            return (
                                <div key={field.name} className={field.wide || field.type === 'textarea' ? 'sm:col-span-2' : ''}>
                                    <label htmlFor={id} className="mb-1 block text-sm font-medium">{field.label}{field.required && <span className="text-[#b42336]"> *</span>}</label>
                                    {field.type === 'select' ? (
                                        <select {...common} onChange={(event) => set(event.target.value)} className={`${common.className} h-11`}>
                                            {(!field.required || !value) && <option value="">{field.required ? 'Select...' : 'None'}</option>}
                                            {field.keepSaved && value && !field.options?.some((option) => option.value === value) && <option value={String(value)}>{String(value)}</option>}
                                            {field.options?.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                                        </select>
                                    ) : field.type === 'textarea' ? (
                                        <textarea {...common} rows={3} onChange={(event) => set(event.target.value)} className={`${common.className} py-2`} />
                                    ) : (
                                        <input {...common} type={field.type ?? 'text'} min={field.min} step={field.step ?? (field.type === 'number' ? 'any' : undefined)} placeholder={field.placeholder} onChange={(event) => set(event.target.value)} className={`${common.className} h-11`} />
                                    )}
                                </div>
                            );
                        })}
                        {extraForm && <div className="sm:col-span-2">{extraForm.render(extra, setExtra, values)}</div>}
                    </div>
                    {formError && <p role="alert" className="mt-4 rounded-lg bg-[#fde0e3] px-3 py-2 text-sm text-[#9b1c2c]">{formError}</p>}
                    <div className="mt-6 flex justify-end gap-2">
                        <Button type="button" size="sm" variant="outline" onClick={() => setEditing(null)}>Cancel</Button>
                        <Button type="submit" size="sm" isLoading={busy}>Save</Button>
                    </div>
                </form>
            </Modal>

            <Modal isOpen={deleting !== null} onClose={() => setDeleting(null)} title={`Delete ${noun}?`} size="sm" theme="light">
                <p className="mb-6 text-sm">This cannot be undone.</p>
                <div className="flex justify-end gap-2">
                    <Button size="sm" variant="outline" onClick={() => setDeleting(null)}>Cancel</Button>
                    <Button size="sm" variant="danger" onClick={() => void remove()}>Delete</Button>
                </div>
            </Modal>
        </div>
    );
}
