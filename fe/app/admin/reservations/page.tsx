'use client';

import Badge from '@/components/ui/Badge';
import ResourcePage, { toDateInput } from '@/components/operations/ResourcePage';
import { RowButton } from '@/components/operations/ui';
import { useOptions } from '@/components/operations/useOptions';
import { operationsService, Reservation, ReservationStatus } from '@/lib/api/operations-service';
import { tableService } from '@/lib/api/table-service';
import { formatDate } from '@/lib/utils/format';

const STATUS: Record<ReservationStatus, { label: string; variant: 'default' | 'success' | 'warning' | 'danger' | 'info' }> = {
    PENDING: { label: 'Pending', variant: 'warning' },
    CONFIRMED: { label: 'Confirmed', variant: 'info' },
    SEATED: { label: 'Seated', variant: 'success' },
    COMPLETED: { label: 'Completed', variant: 'default' },
    CANCELLED: { label: 'Cancelled', variant: 'danger' },
    NO_SHOW: { label: 'No show', variant: 'danger' },
};

/** The usual next step for a booking, offered as a one-tap button. */
const NEXT: Partial<Record<ReservationStatus, { status: ReservationStatus; label: string }>> = {
    PENDING: { status: 'CONFIRMED', label: 'Confirm' },
    CONFIRMED: { status: 'SEATED', label: 'Seat' },
    SEATED: { status: 'COMPLETED', label: 'Complete' },
};

const statusOptions = Object.entries(STATUS).map(([value, status]) => ({ value, label: status.label }));
const isToday = (value: string) => toDateInput(value) === toDateInput(new Date());
const isOpen = (row: Reservation) => row.status === 'PENDING' || row.status === 'CONFIRMED';

export default function ReservationsPage() {
    const tables = useOptions(tableService.listTables, (row) => ({ value: row.id, label: `Table ${row.label}` }));

    return (
        <ResourcePage<Reservation>
            resource="reservations"
            title="Reservations"
            description="Table bookings for this branch."
            noun="reservation"
            searchText={(row) => `${row.customerName} ${row.customerPhone} ${row.table?.label ?? ''}`}
            stats={(rows) => {
                const today = rows.filter((row) => isToday(row.reservedAt) && row.status !== 'CANCELLED');
                return [
                    { label: 'Today', value: today.length, icon: 'calendar' },
                    { label: 'Guests today', value: today.reduce((sum, row) => sum + row.partySize, 0), icon: 'users' },
                    { label: 'Waiting to confirm', value: rows.filter((row) => row.status === 'PENDING').length, icon: 'clock' },
                    { label: 'Upcoming', value: rows.filter((row) => isOpen(row) && new Date(row.reservedAt) > new Date()).length, icon: 'trend' },
                ];
            }}
            filter={{ label: 'All statuses', options: statusOptions, match: (row, value) => row.status === value }}
            fields={[
                { name: 'customerName', label: 'Guest name', required: true },
                { name: 'customerPhone', label: 'Phone', type: 'tel', required: true },
                { name: 'reservedAt', label: 'Date and time', type: 'datetime-local', required: true },
                { name: 'partySize', label: 'Number of guests', type: 'number', required: true, min: 1, step: '1', initial: '2' },
                { name: 'tableId', label: 'Table', type: 'select', options: tables },
                { name: 'status', label: 'Status', type: 'select', required: true, options: statusOptions, initial: 'PENDING' },
                { name: 'notes', label: 'Notes', type: 'textarea' },
            ]}
            columns={[
                { label: 'Guest', render: (row) => row.customerName },
                { label: 'Phone', render: (row) => row.customerPhone },
                { label: 'When', render: (row) => formatDate(row.reservedAt, 'd MMM yyyy, h:mm a') },
                { label: 'Guests', numeric: true, render: (row) => row.partySize },
                { label: 'Table', render: (row) => row.table?.label || 'Not assigned' },
                { label: 'Status', render: (row) => <Badge variant={STATUS[row.status].variant}>{STATUS[row.status].label}</Badge> },
            ]}
            rowActions={(row, { run }) => {
                const next = NEXT[row.status];
                return (
                    next && (
                        <RowButton onClick={() => void run(() => operationsService.update('reservations', row.id, { status: next.status }), `Reservation ${STATUS[next.status].label.toLowerCase()}`)}>
                            {next.label}
                        </RowButton>
                    )
                );
            }}
        />
    );
}
