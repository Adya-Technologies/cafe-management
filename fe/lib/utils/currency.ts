const formatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

/** "Rs. 1,82,000" - the one way money is shown across the admin and staff screens. */
export const formatRs = (value: number | string | null | undefined) => {
    const amount = Number(value ?? 0) || 0;
    return `${amount < 0 ? '-' : ''}Rs. ${formatter.format(Math.abs(amount))}`;
};
