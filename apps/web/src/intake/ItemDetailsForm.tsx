import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { Button } from '@/ui/button';
import { api, type InventoryItem } from '../api/apiClient';
import { parseUsdToCents } from '../api/format';
import { TextField } from '../components/formFields';

function useSaveDetails(itemId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => api.updateItem(itemId, body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['item', itemId] });
      void qc.invalidateQueries({ queryKey: ['items'] });
    },
  });
}

export function ItemDetailsForm({ item }: { item: InventoryItem }) {
  const [title, setTitle] = useState(item.title);
  const cents = item.listing_price_cents;
  const [price, setPrice] = useState(cents === null ? '' : (cents / 100).toFixed(2));
  const save = useSaveDetails(item.id);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    save.mutate({ title, listingPriceCents: parseUsdToCents(price) ?? null });
  };
  return (
    <form onSubmit={submit} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
      <TextField label="Item title" placeholder="Title" value={title} onChange={setTitle} />
      <TextField
        label="Item price ($)"
        placeholder="25.00"
        inputMode="decimal"
        value={price}
        onChange={setPrice}
      />
      <Button type="submit" variant="outline" size="lg" disabled={save.isPending}>
        Save details
      </Button>
      {save.error && <p className="text-sm text-destructive">{save.error.message}</p>}
    </form>
  );
}
