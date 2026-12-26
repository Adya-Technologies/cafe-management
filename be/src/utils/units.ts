import { Prisma } from '@prisma/client';

/** "1 from = quantity to", e.g. { from: 'piece', quantity: 8, to: 'slice' }. */
export interface UnitConversion {
    from: string;
    quantity: number;
    to: string;
}

/** Keep in step with fe/lib/utils/units.ts. */
export const UNITS = [
    'kg', 'gram', 'litre', 'ml', 'small peg', 'large peg', 'glass', 'piece', 'slice', 'clove', 'teaspoon', 'tablespoon', 'cup', 'scoop',
    'dozen', 'packet', 'bottle', 'can', 'jar', 'box', 'crate', 'bundle', 'roll', 'cylinder',
];

/** True for every ingredient, so nobody has to enter them. */
const STANDARD: UnitConversion[] = [
    { from: 'kg', quantity: 1000, to: 'gram' },
    { from: 'litre', quantity: 1000, to: 'ml' },
    { from: 'dozen', quantity: 12, to: 'piece' },
    { from: 'teaspoon', quantity: 5, to: 'ml' },
    { from: 'tablespoon', quantity: 15, to: 'ml' },
    { from: 'cup', quantity: 240, to: 'ml' },
];

const MAX_CONVERSIONS = 10;

/** Grams per ml. Puffed rice is about 0.06 and honey 1.4, so anything outside this is a typing or AI mistake. */
const MIN_DENSITY = 0.02;
const MAX_DENSITY = 3;

export class UnitError extends Error {}

/** How many stock units one of each reachable unit is worth, e.g. for kg: gram -> 0.001. */
export const unitFactors = (stockUnit: string, conversions: UnitConversion[]): Map<string, Prisma.Decimal> => {
    const factors = new Map([[stockUnit, new Prisma.Decimal(1)]]);
    const edges = [...STANDARD, ...conversions];
    for (let grew = true; grew; ) {
        grew = false;
        for (const { from, quantity, to } of edges) {
            const fromFactor = factors.get(from);
            const toFactor = factors.get(to);
            if (fromFactor && !toFactor) factors.set(to, fromFactor.div(quantity));
            else if (toFactor && !fromFactor) factors.set(from, toFactor.mul(quantity));
            else continue;
            grew = true;
        }
    }
    return factors;
};

/** Amount in the stock unit, or null when the units have no known relation. */
export const toStockUnit = (
    quantity: Prisma.Decimal.Value,
    unit: string | null | undefined,
    item: { unit: string; unitConversions: unknown }
): Prisma.Decimal | null => {
    const factor = unitFactors(item.unit, readConversions(item.unitConversions)).get(unit || item.unit);
    return factor ? factor.mul(quantity) : null;
};

/** Units worth offering in a recipe: sugar gets spoons but not litres, milk gets ml but not grams. */
export const recipeUnits = (item: { unit: string; unitConversions: unknown }): string[] => {
    const conversions = readConversions(item.unitConversions);
    const named = new Set([item.unit, ...conversions.flatMap(({ from, to }) => [from, to])]);
    const hidden = new Set<string>();
    for (const family of [['kg', 'gram'], ['litre', 'ml'], ['dozen']])
        if (!family.some((unit) => named.has(unit))) family.forEach((unit) => hidden.add(unit));
    const reachable = unitFactors(item.unit, conversions);
    const order = (unit: string) => (unit === item.unit ? -1 : UNITS.indexOf(unit));
    return [...reachable.keys()].filter((unit) => !hidden.has(unit)).sort((a, b) => order(a) - order(b));
};

const isConversion = (row: any): row is UnitConversion =>
    typeof row?.from === 'string' && typeof row?.to === 'string' && typeof row?.quantity === 'number' && row.quantity > 0;

export const readConversions = (raw: unknown): UnitConversion[] => (Array.isArray(raw) ? raw.filter(isConversion) : []);

/** Checks conversions typed by a person or suggested by AI. Throws UnitError with a message for the user. */
export const parseConversions = (raw: unknown, stockUnit: string): UnitConversion[] => {
    if (!Array.isArray(raw)) throw new UnitError('Unit conversions must be a list');
    if (raw.length > MAX_CONVERSIONS) throw new UnitError(`Add at most ${MAX_CONVERSIONS} unit conversions`);
    const rows = raw.map((row): UnitConversion => {
        const from = String(row?.from ?? '').trim();
        const to = String(row?.to ?? '').trim();
        const quantity = Number(row?.quantity);
        for (const unit of [from, to])
            if (!UNITS.includes(unit) && unit !== stockUnit) throw new UnitError(`"${unit}" is not a known unit`);
        if (from === to) throw new UnitError(`Choose two different units, not ${from} twice`);
        if (!Number.isFinite(quantity) || quantity < 0.001 || quantity > 1_000_000)
            throw new UnitError(`Enter how many ${to} are in 1 ${from}`);
        return { from, quantity, to };
    });

    // Each row must add a new link. A second route between two units could contradict the first.
    rows.forEach((row, index) => {
        if (unitFactors(row.from, rows.slice(0, index)).has(row.to))
            throw new UnitError(`${row.from} to ${row.to} is already known, so remove that line`);
    });
    const reachable = unitFactors(stockUnit, rows);
    for (const { from, to } of rows)
        if (!reachable.has(from))
            throw new UnitError(`1 ${from} = ... ${to} is not linked to ${stockUnit}. Add a line that links it, such as 1 ${stockUnit} = ... ${from}`);
    const gram = reachable.get('gram');
    const ml = reachable.get('ml');
    if (gram && ml) {
        const density = ml.div(gram).toNumber();
        if (density < MIN_DENSITY || density > MAX_DENSITY)
            throw new UnitError(`These units would make 1 cup weigh ${Number((density * 240).toPrecision(2))} gram. Check the amounts`);
    }
    return rows;
};

/** Keeps the valid rows of an untrusted suggestion and drops the rest. */
export const keepValidConversions = (raw: unknown, stockUnit: string): UnitConversion[] => {
    let pending = Array.isArray(raw) ? raw.slice(0, MAX_CONVERSIONS) : [];
    const kept: UnitConversion[] = [];
    // Repeat, because a row can depend on one that comes later (piece to slice before kg to piece).
    for (let grew = true; grew; ) {
        grew = false;
        pending = pending.filter((row) => {
            try {
                const next = parseConversions([...kept, row], stockUnit);
                kept.splice(0, kept.length, ...next);
                grew = true;
                return false;
            } catch {
                return true;
            }
        });
    }
    return kept;
};
