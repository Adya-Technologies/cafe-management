'use client';

import { useState } from 'react';
import { TopItemReport, TrendPoint } from '@/lib/types';
import { formatRs } from '@/lib/utils/currency';
import { cn } from '@/lib/utils/cn';

const dayLabel = (date: string) => new Date(`${date}T00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Rounds an axis maximum up to 1, 2, 2.5 or 5 times a power of ten. */
const niceMax = (value: number, minimum: number) => {
    const target = Math.max(value, minimum);
    const power = 10 ** Math.floor(Math.log10(target));
    return ([1, 2, 2.5, 5, 10].find((step) => step * power >= target) ?? 10) * power;
};

export function SalesChart({ points }: { points: TrendPoint[] }) {
    const [metric, setMetric] = useState<'sales' | 'orders'>('sales');
    const [active, setActive] = useState<number | null>(null);
    const max = niceMax(Math.max(0, ...points.map((point) => point[metric])), metric === 'sales' ? 100 : 4);
    const every = Math.ceil(points.length / 8);
    const current = active === null ? null : points[active];

    return (
        <section className="panel flex flex-col">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e5e8ec] px-4 py-3">
                <div>
                    <h2 className="text-[15px] font-semibold">Sales overview</h2>
                    <p className="text-[13px] text-[#5b6472]" aria-live="polite">
                        {current ? `${dayLabel(current.date)}: ${formatRs(current.sales)}, ${current.orders} orders` : 'Completed orders by day'}
                    </p>
                </div>
                <div className="flex overflow-hidden rounded-lg border border-[#d5dae1] text-sm font-medium">
                    {(['sales', 'orders'] as const).map((key) => (
                        <button key={key} type="button" aria-pressed={metric === key} onClick={() => setMetric(key)} className={cn('min-h-9 px-3', metric === key && 'bg-[#5b6472] text-white')}>
                            {key === 'sales' ? 'Sales' : 'Orders'}
                        </button>
                    ))}
                </div>
            </header>
            <div className="flex min-h-[300px] flex-1 gap-2 p-4">
                <div className="flex flex-col justify-between pb-6 text-right text-xs tabular-nums text-[#5b6472]" aria-hidden="true">
                    {[4, 3, 2, 1, 0].map((step) => <span key={step} className="-my-2">{((max * step) / 4).toLocaleString('en-IN', { notation: 'compact' })}</span>)}
                </div>
                <div className="relative min-w-0 flex-1" onPointerLeave={() => setActive(null)}>
                    <div className="absolute inset-x-0 bottom-6 top-0 flex flex-col justify-between" aria-hidden="true">
                        {[0, 1, 2, 3, 4].map((line) => <span key={line} className="h-px bg-[#e5e8ec]" />)}
                    </div>
                    <div className="absolute inset-0 flex">
                        {points.map((point, index) => (
                            <button
                                key={point.date}
                                type="button"
                                onPointerEnter={() => setActive(index)}
                                onFocus={() => setActive(index)}
                                onBlur={() => setActive(null)}
                                aria-label={`${dayLabel(point.date)}: ${formatRs(point.sales)}, ${point.orders} orders`}
                                className="group relative flex h-full min-w-0 flex-1 flex-col items-center"
                            >
                                <span className="flex w-full flex-1 items-end justify-center px-px">
                                    <span
                                        className={cn('w-[62%] max-w-12 rounded-t bg-brand-500 group-hover:opacity-100', index === points.length - 1 ? 'opacity-100' : 'opacity-60')}
                                        style={{ height: `${(point[metric] / max) * 100}%` }}
                                    />
                                </span>
                                <span className="flex h-6 items-end whitespace-nowrap text-xs text-[#5b6472]">{(points.length - 1 - index) % every === 0 ? dayLabel(point.date) : ''}</span>
                            </button>
                        ))}
                    </div>
                </div>
            </div>
        </section>
    );
}

const COLORS = ['#1e8ed6', '#f59e0b', '#16a34a', '#a855f7'];
const OTHER = '#94a3b8';

export function ItemShare({ items, total }: { items: TopItemReport[]; total: number }) {
    const top = items.slice(0, 4);
    const rest = total - top.reduce((sum, item) => sum + item.revenue, 0);
    const slices = [
        ...top.map((item, index) => ({ name: item.name, value: item.revenue, color: COLORS[index] })),
        ...(rest > 0.5 ? [{ name: 'Others', value: rest, color: OTHER }] : []),
    ];
    const starts = slices.map((_, index) => slices.slice(0, index).reduce((sum, slice) => sum + (slice.value / total) * 100, 0));
    const gap = slices.length > 1 ? 0.7 : 0;

    return (
        <section className="panel">
            <header className="border-b border-[#e5e8ec] px-4 py-3"><h2 className="text-[15px] font-semibold">Sales by item</h2></header>
            {total <= 0 ? <p className="px-4 py-16 text-center text-sm text-[#5b6472]">No items sold in this period.</p> : (
                <div className="p-4">
                    <svg viewBox="0 0 120 120" className="mx-auto w-44" role="img" aria-label="Share of sales by item">
                        {slices.map((slice, index) => {
                            const share = (slice.value / total) * 100;
                            const drawn = Math.max(share - gap, 0.3);
                            return (
                                <circle key={index} cx="60" cy="60" r="46" fill="none" stroke={slice.color} strokeWidth="20" pathLength="100" strokeDasharray={`${drawn} ${100 - drawn}`} strokeDashoffset={-starts[index]} transform="rotate(-90 60 60)">
                                    <title>{`${slice.name}: ${formatRs(slice.value)}`}</title>
                                </circle>
                            );
                        })}
                    </svg>
                    <ul className="mt-4 space-y-2 text-sm">
                        {slices.map((slice, index) => (
                            <li key={index} className="flex items-center gap-2">
                                <span className="h-2.5 w-2.5 flex-none rounded-sm" style={{ background: slice.color }} />
                                <span className="min-w-0 flex-1 truncate">{slice.name}</span>
                                <b>{((slice.value / total) * 100).toFixed(1)}%</b>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
        </section>
    );
}

export function PopularItems({ items }: { items: TopItemReport[] }) {
    return (
        <section className="panel min-w-0">
            <header className="border-b border-[#e5e8ec] px-4 py-3"><h2 className="text-[15px] font-semibold">Popular menu items</h2></header>
            {items.length === 0 ? <p className="px-4 py-12 text-center text-sm text-[#5b6472]">No items sold in this period.</p> : (
                <table className="w-full text-left text-sm">
                    <thead>
                        <tr className="border-b border-[#e5e8ec] text-[13px] text-[#5b6472]">
                            <th className="px-4 py-3 font-medium">Item</th>
                            <th className="px-4 py-3 text-right font-medium">Sold</th>
                            <th className="px-4 py-3 text-right font-medium">Revenue</th>
                        </tr>
                    </thead>
                    <tbody>
                        {items.map((item) => (
                            <tr key={item.menuItemId} className="border-b border-[#e5e8ec] last:border-0">
                                <td className="px-4 py-3 font-semibold">{item.name}</td>
                                <td className="px-4 py-3 text-right tabular-nums">{item.quantity}</td>
                                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">{formatRs(item.revenue)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            )}
        </section>
    );
}
