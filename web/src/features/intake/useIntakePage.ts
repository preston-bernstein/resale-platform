import { useQuery } from '@tanstack/react-query';
import { type ChangeEvent, type FormEvent, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  useCatalogLookup,
  useCreateItem,
  useCrossList,
  usePhotoUpload,
} from './useIntakeMutations';
import { useIntakeFields } from './useIntakeFields';
import { getItemQueryOptions, getItemsQueryOptions } from '@/shared/api/inventoryApi';
import { getLocationsQueryOptions } from './api';

const DEFAULT_CHANNELS = ['ebay', 'fb_marketplace'];

export function useIntakePage() {
  const { setFeedback, currentId, ...draft } = useDraftItem();
  const channels = useChannelSelection();
  const lookup = useLookup(setFeedback, (title) => draft.setField('title', title));
  const itemActions = useSelectedItemActions({
    currentId,
    selectedChannels: channels.selected,
    notify: setFeedback,
  });

  return {
    ...useIntakeQueries(currentId),
    ...itemActions,
    ...draft,
    ...lookup,
    selectedItemId: currentId,
    channels,
  };
}

function useIntakeQueries(currentId: string | undefined) {
  const locations = useQuery(getLocationsQueryOptions());
  const items = useQuery(getItemsQueryOptions());
  const detail = useQuery(getItemQueryOptions(currentId));
  return {
    locations: locations.data?.locations ?? [],
    items: items.data?.items ?? [],
    itemDetail: detail.data,
    loadError: locations.error ?? items.error ?? detail.error,
  };
}

function useChannelSelection() {
  const [selected, setSelected] = useState<string[]>(DEFAULT_CHANNELS);
  const toggle = (ch: string) =>
    setSelected((prev) => (prev.includes(ch) ? prev.filter((c) => c !== ch) : [...prev, ch]));
  return { selected, toggle };
}

function useSelectedItemActions(options: {
  currentId: string | undefined;
  selectedChannels: string[];
  notify: (message: string) => void;
}) {
  const photoMut = usePhotoUpload(options);
  const crossListMut = useCrossList(options);
  return {
    uploadingPhoto: photoMut.isPending,
    uploadPhoto: (e: ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) photoMut.mutate(file);
    },
    crossList: () => crossListMut.mutate(),
    crossListDisabled: options.selectedChannels.length === 0 || crossListMut.isPending,
  };
}

function useDraftItem() {
  const { id } = useParams();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [activeItemId, setActiveItemId] = useState<string | undefined>(id);
  const { fields, setField } = useIntakeFields();
  const createMut = useCreateItem({
    fields,
    notify: setFeedback,
    onCreated: (item) => {
      setActiveItemId(item.id);
      setField('title', '');
      setField('description', '');
    },
  });
  return {
    feedback,
    setFeedback,
    fields,
    setField,
    currentId: id ?? activeItemId,
    selectItem: setActiveItemId,
    saving: createMut.isPending,
    submit: (e: FormEvent) => {
      e.preventDefault();
      if (!fields.title.trim()) return;
      createMut.mutate();
    },
  };
}

function useLookup(notify: (message: string) => void, onTitle: (title: string) => void) {
  const [lookupCode, setLookupCode] = useState('');
  const lookupMut = useCatalogLookup({ code: lookupCode, notify, onTitle });
  return {
    lookupCode,
    setLookupCode,
    lookup: () => lookupMut.mutate(),
    lookupDisabled: !lookupCode.trim() || lookupMut.isPending,
  };
}
