import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Search, Send, Upload } from 'lucide-react';
import { type ChangeEvent, type FormEvent, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, formatCents, parseUsdToCents } from '../api/apiClient';

const CATEGORIES = [
  ['music_gear', 'Music Gear'],
  ['music_media', 'Music Media / Vinyl'],
  ['electronics', 'Electronics'],
  ['book', 'Books'],
  ['clothing', 'Clothing'],
  ['general', 'General'],
] as const;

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

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });
}

export function IntakePage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<string>('music_gear');
  const [description, setDescription] = useState('');
  const [locationId, setLocationId] = useState('');
  const [costUsd, setCostUsd] = useState('');
  const [priceUsd, setPriceUsd] = useState('');
  const [floorUsd, setFloorUsd] = useState('');
  const [selectedChannels, setSelectedChannels] = useState<string[]>(['ebay', 'fb_marketplace']);
  const [lookupCode, setLookupCode] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [activeItemId, setActiveItemId] = useState<string | undefined>(id);

  const { data: locData } = useQuery({ queryKey: ['locations'], queryFn: api.listLocations });
  const { data: itemsData } = useQuery({ queryKey: ['items'], queryFn: () => api.listItems() });
  const currentId = id ?? activeItemId;
  const { data: itemDetail } = useQuery({
    queryKey: ['item', currentId],
    queryFn: () => api.getItem(currentId!),
    enabled: Boolean(currentId),
  });

  const createMut = useMutation({
    mutationFn: () =>
      api.createItem({
        title,
        category,
        description: description || null,
        locationId: locationId || null,
        acquisitionCostCents: parseUsdToCents(costUsd) ?? 0,
        listingPriceCents: parseUsdToCents(priceUsd) ?? null,
        floorPriceCents: parseUsdToCents(floorUsd) ?? null,
      }),
    onSuccess: ({ item }) => {
      setActiveItemId(item.id);
      setTitle('');
      setDescription('');
      setFeedback(`Created "${item.title}". Snap photos or cross-list below.`);
      void qc.invalidateQueries({ queryKey: ['items'] });
    },
    onError: (err: Error) => setFeedback(`Error: ${err.message}`),
  });

  const photoMut = useMutation({
    mutationFn: async (file: File) => {
      if (!currentId) throw new Error('Create or select an item first');
      const b64 = await fileToBase64(file);
      return api.uploadPhoto(currentId, b64, file.name);
    },
    onSuccess: () => {
      setFeedback('Photo uploaded (EXIF & GPS stripped server-side).');
      void qc.invalidateQueries({ queryKey: ['item', currentId] });
    },
    onError: (err: Error) => setFeedback(`Upload error: ${err.message}`),
  });

  const crossListMut = useMutation({
    mutationFn: () => api.crossListItem(currentId!, selectedChannels),
    onSuccess: (res) => {
      setFeedback(
        `Cross-listed! ${res.queuedApiJobs} API job(s) queued, ${res.createdManualTasks.length} Tier-2 Copy Kit(s) created.`,
      );
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (err: Error) => setFeedback(`Cross-list error: ${err.message}`),
  });

  const lookupMut = useMutation({
    mutationFn: () => {
      const cleaned = lookupCode.trim();
      return /^\d{1,9}$/.test(cleaned)
        ? api.lookupCatalog({ discogsReleaseId: cleaned })
        : api.lookupCatalog({ isbn: cleaned });
    },
    onSuccess: ({ result }) => {
      if (!result) {
        setFeedback('No catalog match found.');
        return;
      }
      if (typeof result['title'] === 'string') setTitle(result['title']);
      setFeedback('Catalog metadata loaded into intake form.');
    },
    onError: (err: Error) => setFeedback(`Lookup error: ${err.message}`),
  });

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    createMut.mutate();
  }

  function onFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) photoMut.mutate(file);
  }

  function toggleChannel(ch: string) {
    setSelectedChannels((prev) =>
      prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch],
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Mobile Intake & Photos</h1>
        <p className="text-sm text-slate-600">
          Add 1-of-1 items fast, upload EXIF-stripped photos, and cross-list to all marketplaces.
        </p>
      </div>

      {feedback && (
        <div className="rounded-lg bg-slate-900 text-white px-4 py-2.5 text-sm">{feedback}</div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-3">
        <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">
          Catalog Autofill (ISBN or Discogs Release ID)
        </div>
        <div className="flex gap-2">
          <input
            value={lookupCode}
            onChange={(e) => setLookupCode(e.target.value)}
            placeholder="9780143127550 or 249504"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => lookupMut.mutate()}
            disabled={!lookupCode.trim() || lookupMut.isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 text-slate-800 text-sm font-medium hover:bg-slate-200 disabled:opacity-50"
          >
            <Search className="w-4 h-4" /> Lookup
          </button>
        </div>
      </div>

      <form onSubmit={onSubmit} className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Title *</span>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Roland Juno-106 Analog Synth"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {CATEGORIES.map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-medium text-slate-700">Description</span>
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Condition, accessories, serial/model details..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </label>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Cost ($)</span>
            <input
              inputMode="decimal"
              value={costUsd}
              onChange={(e) => setCostUsd(e.target.value)}
              placeholder="50.00"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">List Price ($)</span>
            <input
              inputMode="decimal"
              value={priceUsd}
              onChange={(e) => setPriceUsd(e.target.value)}
              placeholder="150.00"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Floor ($)</span>
            <input
              inputMode="decimal"
              value={floorUsd}
              onChange={(e) => setFloorUsd(e.target.value)}
              placeholder="115.00"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs font-medium text-slate-700">Bin Location</span>
            <select
              value={locationId}
              onChange={(e) => setLocationId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="">Unassigned</option>
              {(locData?.locations ?? []).map((loc) => (
                <option key={loc.id} value={loc.id}>
                  {loc.code} — {loc.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <button
          type="submit"
          disabled={createMut.isPending}
          className="w-full md:w-auto px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-50"
        >
          {createMut.isPending ? 'Saving...' : 'Save Item'}
        </button>
      </form>

      {currentId && itemDetail && (
        <section className="bg-white rounded-xl border border-emerald-200 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs uppercase font-semibold text-emerald-700">Selected Item</div>
              <h2 className="text-lg font-bold">{itemDetail.item.title}</h2>
              <div className="text-xs text-slate-500">
                Status: {itemDetail.item.status} · Ask:{' '}
                {formatCents(itemDetail.item.listing_price_cents)} · Floor:{' '}
                {formatCents(itemDetail.item.floor_price_cents)}
              </div>
            </div>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium cursor-pointer hover:bg-slate-800">
              <Camera className="w-4 h-4" />
              {photoMut.isPending ? 'Stripping EXIF...' : 'Add Photo'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={onFileChange}
                className="hidden"
              />
            </label>
          </div>

          {itemDetail.photos.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {itemDetail.photos.map((p) => (
                <img
                  key={p.id}
                  src={`/api/media/${p.id}`}
                  alt={p.alt_tag ?? itemDetail.item.title}
                  className="aspect-square object-cover rounded-lg border border-slate-200"
                />
              ))}
            </div>
          )}

          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="text-xs font-semibold text-slate-600">Cross-List Channels</div>
            <div className="flex flex-wrap gap-1.5">
              {CROSS_LIST_CHANNELS.map((ch) => {
                const active = selectedChannels.includes(ch);
                return (
                  <button
                    key={ch}
                    type="button"
                    onClick={() => toggleChannel(ch)}
                    className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                      active
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    {ch}
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => crossListMut.mutate()}
              disabled={selectedChannels.length === 0 || crossListMut.isPending}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-medium disabled:opacity-50"
            >
              <Send className="w-4 h-4" /> Cross-List ({selectedChannels.length})
            </button>
          </div>
        </section>
      )}

      <section className="bg-white rounded-xl border border-slate-200 p-4 space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm text-slate-800">Recent Inventory</h2>
          <span className="text-xs text-slate-400">Tap item to add photos or cross-list</span>
        </div>
        <ul className="divide-y divide-slate-100">
          {(itemsData?.items ?? []).slice(0, 10).map((it) => (
            <li key={it.id} className="py-2 flex items-center justify-between gap-2">
              <Link
                to={`/items/${it.id}`}
                onClick={() => setActiveItemId(it.id)}
                className="flex-1 min-w-0"
              >
                <div className="font-medium text-sm truncate">{it.title}</div>
                <div className="text-xs text-slate-500">
                  {it.status} · {formatCents(it.listing_price_cents)}
                </div>
              </Link>
              <Link
                to={`/items/${it.id}`}
                onClick={() => setActiveItemId(it.id)}
                className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"
              >
                <Upload className="w-3.5 h-3.5" /> Manage
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
