const toOptions = (values: string[]) => values.map((value) => ({ value, label: value }));

/** Units stock is bought and counted in. */
export const STOCK_UNITS = toOptions(['kg', 'gram', 'litre', 'ml', 'piece', 'dozen', 'packet', 'bottle', 'can', 'jar', 'box', 'crate', 'bundle', 'roll', 'cylinder']);

/** Every unit a recipe can use. Keep in step with UNITS in be/src/utils/units.ts. */
export const ALL_UNITS = [
    'kg', 'gram', 'litre', 'ml', 'small peg', 'large peg', 'glass', 'piece', 'slice', 'clove', 'teaspoon', 'tablespoon', 'cup', 'scoop',
    'dozen', 'packet', 'bottle', 'can', 'jar', 'box', 'crate', 'bundle', 'roll', 'cylinder',
];

/** Help text for the recipe units section, in terms of the unit this item is bought in. */
export const recipeUnitHint = (stockUnit: string, category: string) => {
    if (category === 'Alcohol & Beer') return 'For example, 1 bottle = 750 ml, 1 small peg = 30 ml and 1 large peg = 60 ml.';
    if (['kg', 'gram'].includes(stockUnit)) return 'For example, 1 piece = 120 gram, 1 piece = 8 slice or 1 teaspoon = 4 gram.';
    if (['litre', 'ml'].includes(stockUnit)) return 'Teaspoon, tablespoon and cup already work for liquids.';
    if (['bottle', 'can', 'jar'].includes(stockUnit)) return `For example, 1 ${stockUnit} = 750 ml or 1 ${stockUnit} = 400 gram.`;
    if (stockUnit === 'piece' || stockUnit === 'dozen') return 'For example, 1 piece = 8 slice.';
    return stockUnit ? `For example, 1 ${stockUnit} = 500 gram or 1 ${stockUnit} = 10 piece.` : 'Choose the unit you buy it in first.';
};

/** Stock can hold tiny fractions (one slice of an apple), so show at most 3 decimals. */
export const formatQuantity = (value: string | number) => String(Number(Number(value).toFixed(3)));
