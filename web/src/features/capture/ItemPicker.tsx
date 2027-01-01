import { NativeSelectOption } from '@/shared/ui/native-select';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import type { InventoryItem } from '@/shared/api/apiClient';
import { CATEGORIES } from '@/shared/lib/categories';
import { SelectField, TextField } from '@/shared/components/formFields';
import { needsDetails } from '@/shared/lib/drafts';
import type { useCaptureSession } from './useCaptureSession';

type Session = ReturnType<typeof useCaptureSession>;

export function ItemPicker({ session }: { session: Session }) {
  return (
    <Card arrange="stack">
      <SelectField
        label="New item category (cannot change later)"
        value={session.category}
        onChange={(v) => session.setCategory(v as InventoryItem['category'])}
      >
        {CATEGORIES.map(([value, label]) => (
          <NativeSelectOption key={value} value={value}>
            {label}
          </NativeSelectOption>
        ))}
      </SelectField>
      <Button
        variant="success"
        size="lg"
        onClick={session.newItem}
        disabled={session.creating}
        className="w-full"
      >
        New item
      </Button>
      {session.error && <p className="text-sm text-destructive">{session.error}</p>}
      <TextField
        label="Find an existing item"
        placeholder="Title"
        value={session.search}
        onChange={session.setSearch}
      />
      <Matches items={session.matches} onPick={session.pick} />
    </Card>
  );
}

function Matches({ items, onPick }: { items: InventoryItem[]; onPick: (i: InventoryItem) => void }) {
  return (
    <ul className="divide-y divide-muted">
      {items.slice(0, 10).map((item) => (
        <li key={item.id} className="py-2 flex items-center justify-between gap-2">
          <Button variant="ghost" onClick={() => onPick(item)} className="flex-1 justify-start">
            {item.title}
          </Button>
          {needsDetails(item) && <span className="text-xs text-warning-strong">needs details</span>}
        </li>
      ))}
    </ul>
  );
}
