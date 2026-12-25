import { ReactNode } from 'react';
import Icon, { IconName } from '@/components/shell/Icon';
import { cn } from '@/lib/utils/cn';

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
    return (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
                <h1 className="text-2xl font-bold leading-tight">{title}</h1>
                {description && <p className="mt-1 text-sm text-[#5b6472]">{description}</p>}
            </div>
            {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
        </div>
    );
}

export interface Stat {
    label: string;
    value: string | number;
    icon: IconName;
    note?: string;
    tone?: 'up' | 'down' | 'warn';
}

const toneClass = { up: 'text-[#15703f]', down: 'text-[#b42336]', warn: 'text-[#8a5300]' };

export function StatCards({ stats }: { stats: Stat[] }) {
    return (
        <div className="mb-4 grid grid-cols-2 gap-3.5 md:grid-cols-[repeat(auto-fit,minmax(160px,1fr))]">
            {stats.map((stat) => (
                <div key={stat.label} className="panel p-4">
                    <span className="mb-3 grid h-9 w-9 place-items-center rounded-lg bg-brand-100 text-brand-600">
                        <Icon name={stat.icon} />
                    </span>
                    <p className="text-[13px] text-[#5b6472]">{stat.label}</p>
                    <p className="text-xl font-bold leading-snug sm:text-[22px]">{stat.value}</p>
                    {stat.note && (
                        <p className={cn('text-[13px] font-semibold', stat.tone ? toneClass[stat.tone] : 'text-[#5b6472]')}>{stat.note}</p>
                    )}
                </div>
            ))}
        </div>
    );
}

export interface Column<T> {
    label: string;
    render: (row: T) => ReactNode;
    numeric?: boolean;
}

export function DataTable<T extends { id: string }>({ columns, rows, empty, actions }: {
    columns: Column<T>[];
    rows: T[];
    empty: string;
    actions?: (row: T) => ReactNode;
}) {
    if (rows.length === 0) return <p className="px-4 py-12 text-center text-sm text-[#5b6472]">{empty}</p>;
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
                <thead>
                    <tr className="border-b border-[#e5e8ec] text-[13px] text-[#5b6472]">
                        {columns.map((column) => (
                            <th key={column.label} className={cn('whitespace-nowrap px-4 py-3 font-medium', column.numeric && 'text-right')}>{column.label}</th>
                        ))}
                        {actions && <th className="px-4 py-3 text-right font-medium">Actions</th>}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row.id} className="border-b border-[#e5e8ec] last:border-0 hover:bg-[#fafbfc]">
                            {columns.map((column, index) => (
                                <td key={column.label} className={cn('px-4 py-3', index === 0 && 'font-semibold', column.numeric && 'whitespace-nowrap text-right tabular-nums')}>
                                    {column.render(row)}
                                </td>
                            ))}
                            {actions && <td className="whitespace-nowrap px-4 py-2 text-right">{actions(row)}</td>}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

export function RowButton({ danger, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { danger?: boolean }) {
    return (
        <button
            type="button"
            {...props}
            className={cn(
                'min-h-9 rounded-md px-2.5 text-[13px] font-semibold hover:bg-[#f0f2f5] disabled:opacity-50',
                danger ? 'text-[#b42336]' : 'text-brand-600'
            )}
        />
    );
}
