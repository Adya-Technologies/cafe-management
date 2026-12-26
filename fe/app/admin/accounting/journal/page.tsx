'use client';

import { useState } from 'react';
import { BranchToggle, FormModal, Notice, PeriodPicker, startPeriod, TextField } from '@/components/accounting/ui';
import LoadState from '@/components/operations/LoadState';
import { PageHeader, RowButton } from '@/components/operations/ui';
import Badge from '@/components/ui/Badge';
import Button from '@/components/ui/Button';
import { accountingService, JournalEntry } from '@/lib/api/accounting-service';
import { operationsService, Supplier } from '@/lib/api/operations-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useBooks } from '@/lib/store/books-store';
import { toast } from '@/lib/store/toast-store';
import { amount, dayLabel, ENTRY_TYPES, isReversible, side } from '@/lib/utils/books';

const emptyLine = () => ({ accountId: '', supplierId: '', debit: '', credit: '' });
const cents = (value: string) => Math.round(Number(value || 0) * 100);

function NewEntry({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
    const { settings, branchId, branchName } = useBooks();
    const { data, failed, reload } = useLoad(
        async () => ({ accounts: await accountingService.accounts(branchId), suppliers: await operationsService.list<Supplier>('suppliers', branchId) }),
        [branchId]
    );
    const [date, setDate] = useState(settings.today);
    const [memo, setMemo] = useState('');
    const [lines, setLines] = useState([emptyLine(), emptyLine()]);
    const update = (index: number, patch: Partial<(typeof lines)[number]>) => setLines((prev) => prev.map((line, at) => (at === index ? { ...line, ...patch } : line)));
    const debit = lines.reduce((sum, line) => sum + cents(line.debit), 0);
    const credit = lines.reduce((sum, line) => sum + cents(line.credit), 0);
    const usable = data?.accounts.filter((account) => account.isActive && !['RECEIVABLE', 'STOCK'].includes(account.systemKey ?? '')) ?? [];
    const input = 'h-10 w-full rounded-lg border px-2 text-sm';

    return (
        <FormModal title="New entry" size="xl" submitLabel="Post entry" onClose={onClose} onSubmit={async () => {
            await accountingService.createJournal({ branchId, date, memo, lines: lines.filter((line) => line.accountId || line.debit || line.credit) });
            toast.success('Entry posted');
            onSaved();
        }}>
            {!data ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <>
                    <p className="mb-4 text-sm text-[#5b6472]">For things the app cannot know, such as depreciation or salaries still to pay{branchName && `. This is for ${branchName}`}.</p>
                    <div className="mb-4 grid gap-4 sm:grid-cols-2">
                        <TextField label="Date" type="date" required min={settings.startDate} max={settings.today} value={date} onChange={(event) => setDate(event.target.value)} />
                        <TextField label="Description" required maxLength={200} value={memo} onChange={(event) => setMemo(event.target.value)} />
                    </div>
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[560px] text-sm">
                            <thead><tr className="text-left text-[13px] text-[#5b6472]"><th className="pb-2 font-medium">Account</th><th className="w-32 pb-2 pl-2 font-medium">Debit</th><th className="w-32 pb-2 pl-2 font-medium">Credit</th><th className="w-20" /></tr></thead>
                            <tbody>
                                {lines.map((line, index) => (
                                    <tr key={index} className="align-top">
                                        <td className="pb-2">
                                            <select aria-label={`Account, line ${index + 1}`} value={line.accountId} onChange={(event) => update(index, { accountId: event.target.value, supplierId: '' })} className={input}>
                                                <option value="">Select account...</option>
                                                {usable.map((account) => <option key={account.id} value={account.id}>{account.code} {account.name}</option>)}
                                            </select>
                                            {usable.find((account) => account.id === line.accountId)?.systemKey === 'PAYABLE' && (
                                                <select aria-label={`Supplier, line ${index + 1}`} value={line.supplierId} onChange={(event) => update(index, { supplierId: event.target.value })} className={`${input} mt-1`}>
                                                    <option value="">No supplier named</option>
                                                    {data.suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                                                </select>
                                            )}
                                        </td>
                                        <td className="pb-2 pl-2"><input type="number" min="0" step="0.01" aria-label={`Debit, line ${index + 1}`} value={line.debit} onChange={(event) => update(index, { debit: event.target.value, credit: '' })} className={input} /></td>
                                        <td className="pb-2 pl-2"><input type="number" min="0" step="0.01" aria-label={`Credit, line ${index + 1}`} value={line.credit} onChange={(event) => update(index, { credit: event.target.value, debit: '' })} className={input} /></td>
                                        <td className="pb-2 pl-1">{lines.length > 2 && <RowButton danger type="button" onClick={() => setLines(lines.filter((_, at) => at !== index))}>Remove</RowButton>}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="font-semibold tabular-nums">
                                    <td><RowButton type="button" onClick={() => setLines([...lines, emptyLine()])}>Add line</RowButton></td>
                                    <td className="px-4 py-2">{amount(debit / 100)}</td>
                                    <td className="px-4 py-2">{amount(credit / 100)}</td>
                                    <td />
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                    {debit !== credit && <Notice tone="warn">Debits and credits must be equal. They differ by Rs. {amount(Math.abs(debit - credit) / 100)}.</Notice>}
                </>
            )}
        </FormModal>
    );
}

export default function JournalPage() {
    const { settings, viewBranch, isOwner, branchId } = useBooks();
    const [period, setPeriod] = useState(() => startPeriod(settings));
    const [type, setType] = useState('');
    const [typed, setTyped] = useState('');
    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [adding, setAdding] = useState(false);
    const [reversing, setReversing] = useState<JournalEntry | null>(null);
    const { data, failed, reload } = useLoad(
        () => accountingService.journal({ from: period.from, to: period.to, type: type || undefined, search: search || undefined, page, branchId: viewBranch }),
        [period, type, search, page, viewBranch]
    );

    return (
        <div>
            <PageHeader title="Journal" description="Every entry in your books. Entries are never edited; a mistake is reversed.">
                <BranchToggle />
                <PeriodPicker value={period} onChange={(value) => { setPeriod(value); setPage(1); }} />
                {isOwner && <Button size="sm" className="min-h-10" disabled={!branchId} onClick={() => setAdding(true)}>New entry</Button>}
            </PageHeader>
            {data && failed && <Notice tone="warn">This could not be updated. Showing the last entries that loaded.</Notice>}
            <section className="panel">
                <form onSubmit={(event) => { event.preventDefault(); setSearch(typed.trim()); setPage(1); }} className="flex flex-wrap gap-2 border-b border-[#e5e8ec] p-3">
                    <input type="search" value={typed} onChange={(event) => { setTyped(event.target.value); if (!event.target.value) { setSearch(''); setPage(1); } }} placeholder="Description or number" aria-label="Search entries" className="h-10 min-w-0 flex-1 rounded-lg border px-3 text-sm sm:max-w-xs" />
                    <Button type="submit" size="sm" variant="outline">Search</Button>
                    <select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }} aria-label="Kind of entry" className="h-10 rounded-lg border px-3 text-sm">
                        <option value="">All kinds</option>
                        {Object.entries(ENTRY_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </form>
                {!data ? <LoadState failed={failed} onRetry={() => void reload()} /> : data.entries.length === 0 ? <p className="px-4 py-12 text-center text-sm text-[#5b6472]">No entries in this period.</p> : (
                    <ul>
                        {data.entries.map((entry) => (
                            <li key={entry.id} className="border-b border-[#e5e8ec] px-4 py-3 last:border-0">
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                                    <b className="tabular-nums">#{entry.number}</b>
                                    <span className="text-[#5b6472]">{dayLabel(entry.date)}</span>
                                    <Badge variant="default">{ENTRY_TYPES[entry.type] ?? entry.type}</Badge>
                                    {entry.reversedBy && <Badge variant="warning">Reversed by #{entry.reversedBy}</Badge>}
                                    {entry.reverses && <Badge variant="info">Reverses #{entry.reverses}</Badge>}
                                    <span className="ml-auto text-[13px] text-[#5b6472]">{[entry.branch, entry.createdBy].filter(Boolean).join(', ')}</span>
                                    {isOwner && isReversible(entry.type) && !entry.reverses && !entry.reversedBy && <RowButton danger onClick={() => setReversing(entry)}>Reverse</RowButton>}
                                </div>
                                <p className="mt-1 text-sm">{entry.memo}</p>
                                <table className="mt-2 w-full text-sm">
                                    <tbody>
                                        {entry.lines.map((line) => (
                                            <tr key={line.id} className="text-[#3b4454]">
                                                <td className={line.credit ? 'py-0.5 pl-6' : 'py-0.5'}>{line.account}{line.supplier && `, ${line.supplier}`}</td>
                                                <td className="w-28 text-right tabular-nums">{side(line.debit)}</td>
                                                <td className="w-28 text-right tabular-nums">{side(line.credit)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </li>
                        ))}
                    </ul>
                )}
                {data && data.pages > 1 && (
                    <div className="flex items-center justify-between border-t border-[#e5e8ec] p-3 text-sm">
                        <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Newer</Button>
                        <span>Page {page} of {data.pages}, {data.total} entries</span>
                        <Button size="sm" variant="outline" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Older</Button>
                    </div>
                )}
            </section>
            {adding && <NewEntry onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void reload(); }} />}
            {reversing && (
                <FormModal title={`Reverse #${reversing.number}?`} size="sm" submitLabel="Reverse" onClose={() => setReversing(null)} onSubmit={async () => {
                    await accountingService.reverse(reversing.id);
                    toast.success(`Entry #${reversing.number} reversed`);
                    setReversing(null);
                    void reload();
                }}>
                    <p className="text-sm">A new entry will cancel &ldquo;{reversing.memo}&rdquo;. Both stay in the journal.</p>
                </FormModal>
            )}
        </div>
    );
}
