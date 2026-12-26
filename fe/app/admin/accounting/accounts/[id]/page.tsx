'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { Amount, BranchToggle, Notice, PeriodPicker, startPeriod } from '@/components/accounting/ui';
import LoadState from '@/components/operations/LoadState';
import { DataTable, PageHeader } from '@/components/operations/ui';
import Button from '@/components/ui/Button';
import { accountingService } from '@/lib/api/accounting-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useBooks } from '@/lib/store/books-store';
import { dayLabel, downloadCsv, ENTRY_TYPES, side } from '@/lib/utils/books';
import { formatRs } from '@/lib/utils/currency';

export default function LedgerPage() {
    const { id } = useParams<{ id: string }>();
    const { settings, viewBranch } = useBooks();
    const [period, setPeriod] = useState(() => startPeriod(settings));
    const { data, failed, reload } = useLoad(() => accountingService.ledger(id, period.from, period.to, viewBranch), [id, period, viewBranch]);

    return (
        <div>
            <Link href="/admin/accounting/accounts" className="print-hide mb-2 inline-block text-sm font-semibold text-brand-600">All accounts</Link>
            <PageHeader title={data?.account.name ?? 'Account'} description={data ? `Opening balance ${formatRs(data.opening)}, closing balance ${formatRs(data.closing)}` : undefined}>
                <BranchToggle />
                <PeriodPicker value={period} onChange={setPeriod} />
                <Button size="sm" variant="outline" className="min-h-10" disabled={!data} onClick={() => data && downloadCsv(`${data.account.name} ${period.from} to ${period.to}`, [
                    ['Date', 'Entry', 'Kind', 'Description', 'Debit', 'Credit', 'Balance'],
                    [period.from, '', '', 'Opening balance', '', '', data.opening],
                    ...data.rows.map((row) => [row.date, row.number, ENTRY_TYPES[row.type] ?? row.type, row.memo, row.debit, row.credit, row.balance]),
                ])}>Download</Button>
            </PageHeader>
            {data && failed && <Notice tone="warn">This could not be updated. Showing the last period that loaded.</Notice>}
            {data?.truncated && <Notice tone="warn">Only the first 1,000 entries are listed. Choose a shorter period to see the rest.</Notice>}
            {!data ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <section className="panel">
                    <DataTable rows={data.rows} empty="Nothing in this period." columns={[
                        { label: 'Date', render: (row) => <span className="whitespace-nowrap">{dayLabel(row.date)}</span> },
                        { label: 'Entry', render: (row) => `#${row.number}` },
                        { label: 'Description', render: (row) => row.memo },
                        { label: 'Debit', numeric: true, render: (row) => side(row.debit) },
                        { label: 'Credit', numeric: true, render: (row) => side(row.credit) },
                        { label: 'Balance', numeric: true, render: (row) => <Amount value={row.balance} /> },
                    ]} />
                </section>
            )}
        </div>
    );
}
