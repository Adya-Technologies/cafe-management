const paths = {
    home: 'M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6',
    pos: 'M5 3h14v18H5zM8 7h8v3H8zM8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01M16 17h.01',
    orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
    calendar: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4',
    table: 'M3 8h18M5 8l-1 12M19 8l1 12M8 8v6h8V8',
    menu: 'M6 3v7a2 2 0 004 0V3M8 12v9M17 3c-2 2-3 5-3 8h3v10',
    tag: 'M3 12V4h8l10 10-8 8zM7.5 8h.01',
    flame: 'M12 3c1 4 6 6 6 11a6 6 0 01-12 0c0-2 1-4 2-5 0 2 1 3 2 3 1-3 0-6 2-9z',
    users: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 3.5a4 4 0 010 7M18 15c3 .6 4 3 4 6',
    staff: 'M4 4h16v16H4zM12 12a2.5 2.5 0 100-5 2.5 2.5 0 000 5zM7.5 17c.6-2 2.300-3 4.500-3s3.900 1 4.500 3',
    shop: 'M4 21V9M20 21V9M3 9l2-6h14l2 6zM9 21v-7h6v7M2 21h20',
    box: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9',
    truck: 'M2 6h12v11H2zM14 10h4l4 4v3h-8M6 20a2 2 0 100-4 2 2 0 000 4zM18 20a2 2 0 100-4 2 2 0 000 4z',
    bag: 'M5 8h14l1 13H4zM8 8V7a4 4 0 018 0v1M9 14l2 2 4-4',
    book: 'M12 6c-2-2-5-2-9-2v15c4 0 7 0 9 2 2-2 5-2 9-2V4c-4 0-7 0-9 2zM12 6v15',
    card: 'M3 6h18v13H3zM3 10h18M7 15h3',
    wallet: 'M4 6h14v3M4 6v13h16V9H4M16 14h.01',
    chart: 'M4 20V10M10 20V4M16 20v-8M21 20H3',
    bell: 'M18 11a6 6 0 10-12 0c0 5-2 6-2 6h16s-2-1-2-6M10 21h4',
    cash: 'M3 6h18v12H3zM12 15a3 3 0 100-6 3 3 0 000 6',
    check: 'M4 12l5 5L20 6',
    clock: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 7v5l3 2',
    trend: 'M4 17l6-6 4 4 7-8M16 7h5v5',
    search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
    bars: 'M4 6h16M4 12h16M4 18h16',
    close: 'M6 6l12 12M18 6L6 18',
    chevron: 'M9 6l6 6-6 6',
    plus: 'M12 5v14M5 12h14',
    logout: 'M10 4H4v16h6M15 8l4 4-4 4M19 12H9',
    cup: 'M4 8h13v6a5 5 0 01-5 5H9a5 5 0 01-5-5zM17 10h2a2 2 0 010 5h-2M8 2v3M12 2v3',
} as const;

export type IconName = keyof typeof paths;

export default function Icon({ name, className = 'h-[18px] w-[18px]' }: { name: IconName; className?: string }) {
    return (
        <svg className={`${className} flex-none`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d={paths[name]} />
        </svg>
    );
}
