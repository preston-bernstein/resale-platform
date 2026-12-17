import { Camera, Send } from 'lucide-react';
import type { ChangeEvent } from 'react';
import { formatCents, type InventoryItem, type ItemPhoto } from '../../api/apiClient';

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
  detail: { item: InventoryItem; photos: ItemPhoto[] };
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
    <section className="bg-white rounded-xl border border-emerald-200 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <ItemSummary item={detail.item} />
        <AddPhotoButton uploading={props.uploadingPhoto} onChange={props.onPhotoChange} />
      </div>
      {detail.photos.length > 0 && <PhotoGrid photos={detail.photos} fallbackAlt={detail.item.title} />}
      <CrossListPicker
        selected={props.selectedChannels}
        onToggle={props.onToggleChannel}
        onCrossList={props.onCrossList}
        disabled={props.crossListDisabled}
      />
    </section>
  );
}

function ItemSummary({ item }: { item: InventoryItem }) {
  return (
    <div>
      <div className="text-xs uppercase font-semibold text-emerald-700">Selected Item</div>
      <h2 className="text-lg font-bold">{item.title}</h2>
      <div className="text-xs text-slate-500">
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
    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium cursor-pointer hover:bg-slate-800">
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
          className="aspect-square object-cover rounded-lg border border-slate-200"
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
    <div className="space-y-2 pt-2 border-t border-slate-100">
      <div className="text-xs font-semibold text-slate-600">Cross-List Channels</div>
      <div className="flex flex-wrap gap-1.5">
        {CROSS_LIST_CHANNELS.map((ch) => (
          <button
            key={ch}
            type="button"
            onClick={() => onToggle(ch)}
            className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
              selected.includes(ch)
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white text-slate-700 border-slate-300'
            }`}
          >
            {ch}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={onCrossList}
        disabled={disabled}
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium disabled:opacity-50"
      >
        <Send className="w-4 h-4" /> Cross-List ({selected.length})
      </button>
    </div>
  );
}
