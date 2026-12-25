'use client';

import Badge from '@/components/ui/Badge';
import ResourcePage, { toDateInput } from '@/components/operations/ResourcePage';
import { Offer } from '@/lib/api/operations-service';
import { formatRs } from '@/lib/utils/currency';
import { formatDate } from '@/lib/utils/format';

const STATES = {
    live: { label: 'Live', variant: 'success' },
    scheduled: { label: 'Scheduled', variant: 'info' },
    expired: { label: 'Expired', variant: 'default' },
    off: { label: 'Off', variant: 'default' },
} as const;

const stateOf = (row: Offer): keyof typeof STATES => {
    const today = toDateInput(new Date());
    if (!row.isActive) return 'off';
    if (row.startsAt && toDateInput(row.startsAt) > today) return 'scheduled';
    if (row.endsAt && toDateInput(row.endsAt) < today) return 'expired';
    return 'live';
};
const day = (value: string | null) => (value ? formatDate(value, 'd MMM yyyy') : null);

export default function OffersPage() {
    return (
        <ResourcePage<Offer>
            resource="offers"
            title="Offers & Coupons"
            description="Keep track of your discount codes. Staff apply the discount by hand when taking an order."
            noun="offer"
            searchText={(row) => `${row.code} ${row.name}`}
            filter={{
                label: 'All offers',
                options: Object.entries(STATES).map(([value, state]) => ({ value, label: state.label })),
                match: (row, value) => stateOf(row) === value,
            }}
            fields={[
                { name: 'code', label: 'Code', required: true, placeholder: 'DASHAIN10' },
                { name: 'name', label: 'Offer name', required: true },
                { name: 'type', label: 'Discount type', type: 'select', required: true, initial: 'PERCENT', options: [{ value: 'PERCENT', label: 'Percentage (%)' }, { value: 'FIXED', label: 'Fixed amount (Rs.)' }] },
                { name: 'value', label: 'Discount', type: 'number', required: true, min: 0.01 },
                { name: 'minOrder', label: 'Minimum order (Rs.)', type: 'number', min: 0 },
                { name: 'startsAt', label: 'Starts', type: 'date' },
                { name: 'endsAt', label: 'Last day', type: 'date' },
                { name: 'isActive', label: 'Offer is on', type: 'checkbox' },
            ]}
            columns={[
                { label: 'Code', render: (row) => row.code },
                { label: 'Offer', render: (row) => row.name },
                { label: 'Discount', numeric: true, render: (row) => (row.type === 'PERCENT' ? `${Number(row.value)}%` : formatRs(row.value)) },
                { label: 'Minimum order', numeric: true, render: (row) => (Number(row.minOrder) ? formatRs(row.minOrder) : '-') },
                { label: 'Dates', render: (row) => [day(row.startsAt) ?? 'Any time', day(row.endsAt) ?? 'no end'].join(' to ') },
                { label: 'Status', render: (row) => <Badge variant={STATES[stateOf(row)].variant}>{STATES[stateOf(row)].label}</Badge> },
            ]}
        />
    );
}
