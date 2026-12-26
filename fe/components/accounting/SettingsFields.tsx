'use client';

import { BooksSettings, SettingsInput } from '@/lib/api/accounting-service';
import { SelectField, TextField } from './ui';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export interface SettingsForm extends Omit<SettingsInput, 'vatFrom'> {
    vatRegistered: boolean;
    vatFrom: string;
}

export const toForm = (settings: Partial<BooksSettings> & { startDate: string }): SettingsForm => ({
    startDate: settings.startDate,
    vatRegistered: Boolean(settings.vatFrom),
    vatFrom: settings.vatFrom ?? settings.startDate,
    panNumber: settings.panNumber ?? '',
    fiscalMonth: settings.fiscalMonth ?? 7,
    fiscalDay: settings.fiscalDay ?? 17,
});
export const toInput = ({ vatRegistered, vatFrom, ...form }: SettingsForm): SettingsInput => ({ ...form, vatFrom: vatRegistered ? vatFrom : null });

export default function SettingsFields({ form, onChange, today, started }: { form: SettingsForm; onChange: (form: SettingsForm) => void; today: string; started?: string }) {
    const set = (patch: Partial<SettingsForm>) => onChange({ ...form, ...patch });
    return (
        <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Books start on" type="date" required max={started ?? today} value={form.startDate} onChange={(event) => set({ startDate: event.target.value })}
                hint={started ? 'You can move this earlier, but not later.' : 'Sales, purchases and expenses from this day on are added for you. Later you can only move it earlier.'} />
            <TextField label="PAN / VAT number" inputMode="numeric" maxLength={9} pattern="\d{9}" title="9 digits" value={form.panNumber} onChange={(event) => set({ panNumber: event.target.value })} required={form.vatRegistered} hint="Printed on customer bills." />
            <label className="flex min-h-11 items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={form.vatRegistered} onChange={(event) => set({ vatRegistered: event.target.checked })} className="h-4 w-4 accent-brand-600" />
                Registered for VAT (13%)
            </label>
            {form.vatRegistered && (
                <TextField label="VAT registered from" type="date" required value={form.vatFrom} onChange={(event) => set({ vatFrom: event.target.value })} hint="Your menu prices are treated as including VAT." />
            )}
            <div className="sm:col-span-2 grid gap-4 sm:grid-cols-2">
                <SelectField label="Financial year starts: month" value={form.fiscalMonth} onChange={(event) => set({ fiscalMonth: Number(event.target.value) })}>
                    {MONTHS.map((month, index) => <option key={month} value={index + 1}>{month}</option>)}
                </SelectField>
                <SelectField label="Day" value={form.fiscalDay} onChange={(event) => set({ fiscalDay: Number(event.target.value) })} hint="1 Shrawan falls on 16 or 17 July.">
                    {Array.from({ length: 28 }, (_, index) => <option key={index} value={index + 1}>{index + 1}</option>)}
                </SelectField>
            </div>
        </div>
    );
}
