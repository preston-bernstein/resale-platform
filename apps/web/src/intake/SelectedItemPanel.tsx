import { Camera, Send } from 'lucide-react';
import type { ChangeEvent } from 'react';
import { Button } from '@/ui/button';
import { Card } from '@/ui/card';
import { needsDetails } from '../components/drafts';
import { formatCents } from '../api/format';
import type { InventoryItem, ItemDetail, ItemPhoto } from '../api/apiClient';
import { ItemDetailsForm } from './ItemDetailsForm';

const CROSS_LIST_CHANNELS = [
  'ebay',
  'reverb',
  'discogs',
  'etsy',
  'fb_marketplace',
  'poshmark',
  'mercari',
  'craigslist',
  'offerup',
] as const;

export interface SelectedItemPanelProps {
  detail: ItemDetail;
  uploadingPhoto: boolean;
  onPhotoChange: (e: ChangeEvent<HTMLInputElement>) => void;
  selectedChannels: string[];
  onToggleChannel: (channel: string) => void;
  onCrossList: () => void;
  crossListDisabled: boolean;
}

export function SelectedItemPanel(props: SelectedItemPanelProps) {
  const { detail } = props;
  return (
    <Card asChild tone="selected" arrange="stack-lg">
      <section>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ItemSummary item={detail.item} />
        <AddPhotoButton uploading={props.uploadingPhoto} onChange={props.onPhotoChange} />
      </div>
      <ItemDetailsForm key={detail.item.id} item={detail.item} />
      {detail.photos.length > 0 && <PhotoGrid photos={detail.photos} fallbackAlt={detail.item.title} />}
      <CrossListPicker
        selected={props.selectedChannels}
        onToggle={props.onToggleChannel}
        onCrossList={props.onCrossList}
        disabled={props.crossListDisabled || needsDetails(detail.item)}
      />
    </section>
    </Card>
  );
}

function ItemSummary({ item }: { item: InventoryItem }) {
  return (
    <div>
      <div className="text-xs uppercase font-semibold text-success-foreground">Selected Item</div>
      <h2 className="text-lg font-bold">{item.title}</h2>
      <div className="text-xs text-muted-foreground">
        Status: {item.status} · Ask: {formatCents(item.listing_price_cents)} · Floor:{' '}
        {formatCents(item.floor_price_cents)}
      </div>
    </div>
  );
}

function AddPhotoButton(props: {
  uploading: boolean;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <Button asChild className="cursor-pointer">
      <label>
        <Camera className="w-4 h-4" />
        {props.uploading ? 'Stripping EXIF...' : 'Add Photo'}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          capture="environment"
          onChange={props.onChange}
          className="hidden"
        />
      </label>
    </Button>
  );
}

function PhotoGrid({ photos, fallbackAlt }: { photos: ItemPhoto[]; fallbackAlt: string }) {
  return (
    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
      {photos.map((p) => (
        <img
          key={p.id}
          src={`/api/media/${p.id}`}
          alt={p.alt_tag ?? fallbackAlt}
          className="aspect-square object-cover rounded-lg border border-border"
        />
      ))}
    </div>
  );
}

interface CrossListPickerProps {
  selected: string[];
  onToggle: (channel: string) => void;
  onCrossList: () => void;
  disabled: boolean;
}

function CrossListPicker({ selected, onToggle, onCrossList, disabled }: CrossListPickerProps) {
  return (
    <div className="space-y-2 pt-2 border-t border-muted">
      <div className="text-xs font-semibold text-subtle-foreground">Cross-List Channels</div>
      <div className="flex flex-wrap gap-1.5">
        {CROSS_LIST_CHANNELS.map((ch) => (
          <Button
            key={ch}
            variant={selected.includes(ch) ? 'success' : 'outline'}
            size="xs"
            shape="pill"
            aria-pressed={selected.includes(ch)}
            onClick={() => onToggle(ch)}
          >
            {ch}
          </Button>
        ))}
      </div>
      <Button onClick={onCrossList} disabled={disabled}>
        <Send className="w-4 h-4" /> Cross-List ({selected.length})
      </Button>
    </div>
  );
}
