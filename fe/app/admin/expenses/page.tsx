'use client';

import ResourcePage, { toDateInput } from '@/components/operations/ResourcePage';
import { accountingService } from '@/lib/api/accounting-service';
import { Expense } from '@/lib/api/operations-service';
import { useLoad } from '@/lib/hooks/use-load';
import { formatRs } from '@/lib/utils/currency';
import { formatDate } from '@/lib/utils/format';
import { paymentLabel, paymentOptions } from '@/lib/utils/payment-methods';

const standard = ['Rent', 'Salaries', 'Utilities', 'Supplies', 'Maintenance', 'Marketing', 'Transport', 'Other'].map((name) => ({ value: name, label: name }));
const sum = (rows: Expense[]) => rows.reduce((total, row) => total + Number(row.amount), 0);

export default function ExpensesPage() {
    // Cost accounts added under Accounting can be chosen here too.
    const { data } = useLoad(() => accountingService.expenseCategories(), []);
    const categories = data?.length ? data.map(({ category, name }) => ({ value: category, label: name })) : standard;
    const categoryName = (value: string) => categories.find((category) => category.value === value)?.label ?? value;
    return (
        <ResourcePage<Expense>
            resource="expenses"
            title="Expenses"
            description="Running costs for this branch, such as rent, salaries and utilities."
            noun="expense"
            searchText={(row) => `${row.title} ${row.category} ${row.notes ?? ''}`}
            stats={(rows) => {
                const today = toDateInput(new Date());
                const thisMonth = rows.filter((row) => toDateInput(row.spentAt).slice(0, 7) === today.slice(0, 7));
                return [
                    { label: 'This month', value: formatRs(sum(thisMonth)), icon: 'wallet', note: `${thisMonth.length} ${thisMonth.length === 1 ? 'expense' : 'expenses'}` },
                    { label: 'Today', value: formatRs(sum(rows.filter((row) => toDateInput(row.spentAt) === today))), icon: 'calendar' },
                    { label: 'All time', value: formatRs(sum(rows)), icon: 'cash' },
                ];
            }}
            filter={{ label: 'All categories', options: categories, match: (row, value) => row.category === value }}
            fields={[
                { name: 'title', label: 'What was it for?', required: true },
                { name: 'category', label: 'Category', type: 'select', required: true, options: categories, keepSaved: true },
                { name: 'amount', label: 'Amount (Rs.)', type: 'number', required: true, min: 0.01 },
                { name: 'spentAt', label: 'Date', type: 'date', required: true, initial: toDateInput(new Date()) },
                { name: 'paymentMethod', label: 'Paid by', type: 'select', required: true, options: paymentOptions, initial: 'CASH_PAYMENT' },
                { name: 'vatAmount', label: 'VAT included in the amount (Rs.)', type: 'number', min: 0 },
                { name: 'billNumber', label: 'Bill number' },
                { name: 'notes', label: 'Notes', type: 'textarea' },
            ]}
            columns={[
                { label: 'Expense', render: (row) => row.title },
                { label: 'Category', render: (row) => categoryName(row.category) },
                { label: 'Date', render: (row) => formatDate(row.spentAt, 'd MMM yyyy') },
                { label: 'Paid by', render: (row) => paymentLabel(row.paymentMethod) },
                { label: 'Amount', numeric: true, render: (row) => formatRs(row.amount) },
            ]}
        />
    );
}
