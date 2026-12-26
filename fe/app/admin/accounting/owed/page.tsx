'use client';

import Link from 'next/link';
import { useState } from 'react';
import { RecordMoney } from '@/components/accounting/MoneyForms';
import { Amount, BranchToggle, FormModal, Notice } from '@/components/accounting/ui';
import LoadState from '@/components/operations/LoadState';
import { DataTable, PageHeader, RowButton } from '@/components/operations/ui';
import { accountingService, Aging, Payables, Receivables } from '@/lib/api/accounting-service';
import { useLoad } from '@/lib/hooks/use-load';
import { useBooks } from '@/lib/store/books-store';
import { toast } from '@/lib/store/toast-store';
import { dayLabel } from '@/lib/utils/books';
import { formatRs } from '@/lib/utils/currency';

const AGES: [keyof Aging, string][] = [['current', 'Up to 30 days'], ['over30', '31 to 60'], ['over60', '61 to 90'], ['over90', 'Over 90 days']];

function Ages({ aging, total }: { aging: Aging; total: number }) {
    return (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-b border-[#e5e8ec] px-4 py-3 text-sm sm:grid-cols-5">
            {AGES.map(([key, label]) => <div key={key}><dt className="text-[13px] text-[#5b6472]">{label}</dt><dd><Amount value={aging[key]} /></dd></div>)}
            <div><dt className="text-[13px] text-[#5b6472]">Total</dt><dd><Amount value={total} strong /></dd></div>
        </dl>
    );
}

export default function OwedPage() {
    const { viewBranch, isOwner } = useBooks();
    const { data, failed, reload } = useLoad(async () => ({ customers: await accountingService.receivables(viewBranch), suppliers: await accountingService.payables(viewBranch) }), [viewBranch]);
    const [paying, setPaying] = useState<Payables['rows'][number] | null>(null);
    const [writingOff, setWritingOff] = useState<Receivables['rows'][number] | null>(null);
    const orderName = (row: Receivables['rows'][number]) => `#${row.tokenNumber ?? row.id.slice(-6).toUpperCase()}`;

    return (
        <div>
            <PageHeader title="Money owed" description="What customers still have to pay you, and what you still have to pay suppliers."><BranchToggle /></PageHeader>
            {data && failed && <Notice tone="warn">This could not be updated. Showing the last figures that loaded.</Notice>}
            {!data ? <LoadState failed={failed} onRetry={() => void reload()} /> : (
                <div className="space-y-3.5">
                    <section className="panel">
                        <header className="border-b border-[#e5e8ec] px-4 py-3"><h2 className="text-[15px] font-semibold">We owe suppliers</h2></header>
                        <Ages aging={data.suppliers.aging} total={data.suppliers.total} />
                        <DataTable rows={data.suppliers.rows} empty="You owe nothing to suppliers." columns={[
                            { label: 'Supplier', render: (row) => row.name },
                            { label: 'Billed', numeric: true, render: (row) => <Amount value={row.billed} /> },
                            { label: 'Paid', numeric: true, render: (row) => <Amount value={row.paid} /> },
                            { label: 'Over 30 days', numeric: true, render: (row) => <Amount value={row.aging.over30 + row.aging.over60 + row.aging.over90} /> },
                            { label: 'Owed', numeric: true, render: (row) => <Amount value={row.owed} strong /> },
                        ]} actions={(row) => row.owed > 0 && <RowButton onClick={() => setPaying(row)}>Pay</RowButton>} />
                    </section>
                    <section className="panel">
                        <header className="flex items-center justify-between border-b border-[#e5e8ec] px-4 py-3">
                            <h2 className="text-[15px] font-semibold">Customers owe us</h2>
                            <Link href="/staff/payments" className="text-[13px] font-semibold text-brand-600">Collect payment</Link>
                        </header>
                        <Ages aging={data.customers.aging} total={data.customers.total} />
                        <DataTable rows={data.customers.rows} empty="Every served order is paid." columns={[
                            { label: 'Order', render: orderName },
                            { label: 'Customer', render: (row) => [row.customerName || 'Guest', row.customerPhone].filter(Boolean).join(', ') },
                            { label: 'Branch', render: (row) => row.branch },
                            { label: 'Served', render: (row) => dayLabel(row.date) },
                            { label: 'Amount', numeric: true, render: (row) => <Amount value={row.amount} strong /> },
                        ]} actions={isOwner ? (row) => <RowButton danger onClick={() => setWritingOff(row)}>Write off</RowButton> : undefined} />
                    </section>
                </div>
            )}
            {paying && <RecordMoney supplierId={paying.supplierId ?? ''} amount={String(paying.owed)} branchId={paying.branchId} onClose={() => setPaying(null)} onSaved={() => { setPaying(null); void reload(); }} />}
            {writingOff && (
                <FormModal title="Write off this bill?" size="sm" submitLabel="Write off" onClose={() => setWritingOff(null)} onSubmit={async () => {
                    await accountingService.writeOff(writingOff.id);
                    toast.success('Bill written off');
                    setWritingOff(null);
                    void reload();
                }}>
                    <p className="text-sm">{formatRs(writingOff.amount)} for order {orderName(writingOff)} becomes a cost. If the customer pays later, collect the payment as usual and this is undone for you.</p>
                </FormModal>
            )}
        </div>
    );
}
