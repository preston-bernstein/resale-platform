import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api, type ItemPhoto, type PhotoEdit } from '@/shared/api/apiClient';
import { getItemDetailsQueryKey } from '@/shared/api/inventoryApi';

export type Edge = 'top' | 'right' | 'bottom' | 'left';

const NO_CROP = { top: 0, right: 0, bottom: 0, left: 0 };
const QUARTER_TURN = 90;
const FULL_TURN = 360;

function useChoices() {
  const [auto, setAuto] = useState(false);
  const [rotate, setRotate] = useState(0);
  const [crop, setCrop] = useState(NO_CROP);
  return {
    auto,
    setAuto,
    rotate,
    crop,
    turn: () => setRotate((r) => (r + QUARTER_TURN) % FULL_TURN),
    setEdge: (edge: Edge, value: number) => setCrop((c) => ({ ...c, [edge]: value })),
  };
}

export function usePhotoEditor(photo: ItemPhoto, onDeleted: () => void) {
  const qc = useQueryClient();
  const choices = useChoices();
  const refresh = () => void qc.invalidateQueries({ queryKey: getItemDetailsQueryKey() });
  const edit = useMutation({
    mutationFn: (body: PhotoEdit) => api.editPhoto(photo.id, body),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: () => api.deletePhoto(photo.id),
    onSuccess: () => {
      onDeleted();
      refresh();
    },
  });
  const { auto, rotate, crop } = choices;

  return {
    ...choices,
    busy: edit.isPending || remove.isPending,
    error: edit.error?.message ?? remove.error?.message,
    apply: () => edit.mutate({ auto, rotate, crop }),
    restore: () => edit.mutate({}),
    remove: () => {
      if (window.confirm('Delete this photo? This cannot be undone.')) remove.mutate();
    },
  };
}
