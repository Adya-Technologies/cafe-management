'use client';

import { useState } from 'react';
import Button from '@/components/ui/Button';
import { errorMessage, operationsService } from '@/lib/api/operations-service';
import { ALL_UNITS, recipeUnitHint } from '@/lib/utils/units';
import { RowButton } from './ui';

export interface ConversionRow {
    from: string;
    quantity: string;
    to: string;
}

interface ConversionEditorProps {
    rows: ConversionRow[];
    onChange: (rows: ConversionRow[]) => void;
    item: { name: string; category: string; unit: string };
}

const NOTES = {
    ai: 'Suggested by AI. These are averages, so check them before you save.',
    typical: 'AI could not answer, so these are typical values. Check them before you save.',
    none: 'No reliable suggestion for this item. Add a line yourself if you need one.',
    empty: 'This item needs no extra units.',
};

/** Lets the user say what 1 kg, piece or packet of this item is in the units recipes use. */
export default function ConversionEditor({ rows, onChange, item }: ConversionEditorProps) {
    const [busy, setBusy] = useState(false);
    const [note, setNote] = useState('');
    const units = item.unit && !ALL_UNITS.includes(item.unit) ? [item.unit, ...ALL_UNITS] : ALL_UNITS;
    const update = (index: number, change: Partial<ConversionRow>) =>
        onChange(rows.map((row, i) => (i === index ? { ...row, ...change } : row)));

    const suggest = async () => {
        setBusy(true);
        setNote('');
        try {
            const { source, conversions, understoodAs } = await operationsService.suggestUnits(item);
            // Keep what the user has when there is nothing to replace it with.
            if (conversions.length) onChange(conversions.map((row) => ({ ...row, quantity: String(row.quantity) })));
            const message = source === 'ai' && !conversions.length ? NOTES.empty : NOTES[source];
            setNote(understoodAs ? `AI read this as: ${understoodAs.replace(/\.$/, '')}. ${message}` : message);
        } catch (error) {
            setNote(errorMessage(error, 'Could not get a suggestion. Please try again.'));
        } finally {
            setBusy(false);
        }
    };

    const unitSelect = (index: number, key: 'from' | 'to', label: string) => (
        <select required disabled={busy} aria-label={`${label}, line ${index + 1}`} value={rows[index][key]} onChange={(event) => update(index, { [key]: event.target.value })} className="h-11 min-w-0 flex-1 rounded-lg border px-2 text-sm">
            <option value="">Unit...</option>
            {units.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
        </select>
    );

    return (
        <fieldset>
            <legend className="mb-1 text-sm font-medium">Units for recipes</legend>
            <p className="mb-2 text-sm text-[#5b6472]">
                Set these if you buy in one unit but cook or serve in another. {recipeUnitHint(item.unit, item.category)}
            </p>
            <div className="space-y-2">
                {rows.map((row, index) => (
                    <div key={index} className="flex items-center gap-2">
                        <span className="text-sm">1</span>
                        {unitSelect(index, 'from', 'From unit')}
                        <span className="text-sm">=</span>
                        <input required disabled={busy} type="number" min={0.001} step="any" aria-label={`Amount, line ${index + 1}`} value={row.quantity} onChange={(event) => update(index, { quantity: event.target.value })} className="h-11 w-20 rounded-lg border px-2 text-sm" />
                        {unitSelect(index, 'to', 'To unit')}
                        <RowButton danger disabled={busy} onClick={() => onChange(rows.filter((_, i) => i !== index))}>Remove</RowButton>
                    </div>
                ))}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
                <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => onChange([...rows, { from: rows.length ? '' : item.unit, quantity: '', to: '' }])}>Add unit</Button>
                <Button type="button" size="sm" variant="outline" isLoading={busy} disabled={!item.name.trim() || !item.unit} onClick={() => void suggest()}>Suggest with AI</Button>
            </div>
            {(!item.name.trim() || !item.unit) && <p className="mt-2 text-sm text-[#5b6472]">Enter the item name and unit first to get a suggestion.</p>}
            {note && <p role="status" className="mt-2 text-sm text-[#5b6472]">{note}</p>}
        </fieldset>
    );
}
