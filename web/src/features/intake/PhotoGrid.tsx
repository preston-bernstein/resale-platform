import { useState } from 'react';
import { Button } from '@/shared/ui/button';
import type { ItemPhoto } from '@/shared/api/apiClient';
import { PhotoEditor } from './PhotoEditor';

/** The file size changes with every edit, so it busts the browser cache for that photo. */
const mediaUrl = (p: ItemPhoto) => `/api/media/${p.id}${p.size_bytes ? `?v=${p.size_bytes}` : ''}`;

export function PhotoGrid({ photos, fallbackAlt }: { photos: ItemPhoto[]; fallbackAlt: string }) {
  const [editing, setEditing] = useState<string | null>(null);
  const selected = photos.find((p) => p.id === editing);
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
        {photos.map((p, index) => (
          <figure key={p.id} className="space-y-1">
            <img
              src={mediaUrl(p)}
              alt={p.alt_tag ?? fallbackAlt}
              className="w-full aspect-square object-cover rounded-lg border border-border"
            />
            <Button variant="outline" size="xs" onClick={() => setEditing(p.id)}>
              Edit photo {index + 1}
            </Button>
          </figure>
        ))}
      </div>
      {selected && (
        <PhotoEditor
          key={selected.id}
          photo={selected}
          src={mediaUrl(selected)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
