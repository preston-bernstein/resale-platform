import type { FormEvent } from 'react';
import type { LocationEntry } from '../api/apiClient';
import { SelectField, TextAreaField, TextField } from './formFields';
import type { IntakeFields } from './useIntakeFields';

const CATEGORIES = [
  ['music_gear', 'Music Gear'],
  ['music_media', 'Music Media / Vinyl'],
  ['electronics', 'Electronics'],
  ['book', 'Books'],
  ['clothing', 'Clothing'],
  ['general', 'General'],
] as const;

interface IntakeFormProps {
  fields: IntakeFields;
  setField: (key: keyof IntakeFields, value: string) => void;
  locations: LocationEntry[];
  saving: boolean;
  onSubmit: (e: FormEvent) => void;
}

export function IntakeForm({ fields, setField, locations, saving, onSubmit }: IntakeFormProps) {
  return (
    <form onSubmit={onSubmit} className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
      <TitleAndCategoryFields fields={fields} setField={setField} />
      <TextAreaField
        label="Description"
        value={fields.description}
        onChange={(v) => setField('description', v)}
        placeholder="Condition, accessories, serial/model details..."
      />
      <PriceAndLocationFields fields={fields} setField={setField} locations={locations} />
      <button
        type="submit"
        disabled={saving}
        className="w-full md:w-auto px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
      >
        {saving ? 'Saving...' : 'Save Item'}
      </button>
    </form>
  );
}

function TitleAndCategoryFields({ fields, setField }: Pick<IntakeFormProps, 'fields' | 'setField'>) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
      <TextField
        label="Title *"
        required
        value={fields.title}
        onChange={(v) => setField('title', v)}
        placeholder="e.g., Roland Juno-106 Analog Synth"
      />
      <SelectField label="Category" value={fields.category} onChange={(v) => setField('category', v)}>
        {CATEGORIES.map(([val, label]) => (
          <option key={val} value={val}>
            {label}
          </option>
        ))}
      </SelectField>
    </div>
  );
}

type PriceFieldsProps = Pick<IntakeFormProps, 'fields' | 'setField' | 'locations'>;

function PriceAndLocationFields({ fields, setField, locations }: PriceFieldsProps) {
  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
      <TextField
        label="Cost ($)"
        inputMode="decimal"
        value={fields.costUsd}
        onChange={(v) => setField('costUsd', v)}
        placeholder="50.00"
      />
      <TextField
        label="List Price ($)"
        inputMode="decimal"
        value={fields.priceUsd}
        onChange={(v) => setField('priceUsd', v)}
        placeholder="150.00"
      />
      <TextField
        label="Floor ($)"
        inputMode="decimal"
        value={fields.floorUsd}
        onChange={(v) => setField('floorUsd', v)}
        placeholder="115.00"
      />
      <SelectField label="Bin Location" value={fields.locationId} onChange={(v) => setField('locationId', v)}>
        <option value="">Unassigned</option>
        {locations.map((loc) => (
          <option key={loc.id} value={loc.id}>
            {loc.code} — {loc.label}
          </option>
        ))}
      </SelectField>
    </div>
  );
}
