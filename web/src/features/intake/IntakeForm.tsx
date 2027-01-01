import { NativeSelectOption } from '@/shared/ui/native-select';
import type { FormEvent } from 'react';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import type { LocationEntry } from '@/shared/api/apiClient';
import { CATEGORIES } from '@/shared/lib/categories';
import { SelectField, TextAreaField, TextField } from '@/shared/components/formFields';
import type { IntakeFields } from './useIntakeFields';

interface IntakeFormProps {
  fields: IntakeFields;
  setField: (key: keyof IntakeFields, value: string) => void;
  locations: LocationEntry[];
  saving: boolean;
  onSubmit: (e: FormEvent) => void;
}

export function IntakeForm({ fields, setField, locations, saving, onSubmit }: IntakeFormProps) {
  return (
    <Card asChild arrange="stack-lg">
      <form onSubmit={onSubmit}>
      <TitleAndCategoryFields fields={fields} setField={setField} />
      <TextAreaField
        label="Description"
        value={fields.description}
        onChange={(v) => setField('description', v)}
        placeholder="Condition, accessories, serial/model details..."
      />
      <PriceAndLocationFields fields={fields} setField={setField} locations={locations} />
      <Button type="submit" variant="success" size="lg" disabled={saving} className="w-full md:w-auto">
        {saving ? 'Saving...' : 'Save Item'}
      </Button>
    </form>
    </Card>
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
          <NativeSelectOption key={val} value={val}>
            {label}
          </NativeSelectOption>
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
        <NativeSelectOption value="">Unassigned</NativeSelectOption>
        {locations.map((loc) => (
          <NativeSelectOption key={loc.id} value={loc.id}>
            {loc.code} — {loc.label}
          </NativeSelectOption>
        ))}
      </SelectField>
    </div>
  );
}
