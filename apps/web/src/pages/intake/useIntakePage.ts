import { useQuery } from '@tanstack/react-query';
import { type ChangeEvent, type FormEvent, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../../api/apiClient';
import {
  useCatalogLookup,
  useCreateItem,
  useCrossList,
  usePhotoUpload,
} from './useIntakeMutations';
import { useIntakeFields } from './useIntakeFields';

const DEFAULT_CHANNELS = ['ebay', 'fb_marketplace'];

function useIntakeQueries(currentId: string | undefined) {
  const { data: locData } = useQuery({ queryKey: ['locations'], queryFn: api.listLocations });
  const { data: itemsData } = useQuery({ queryKey: ['items'], queryFn: () => api.listItems() });
  const { data: itemDetail } = useQuery({
    queryKey: ['item', currentId],
    queryFn: () => api.getItem(currentId!),
    enabled: Boolean(currentId),
  });
  return { locations: locData?.locations ?? [], items: itemsData?.items ?? [], itemDetail };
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

export function useIntakePage() {
  const { id } = useParams();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [activeItemId, setActiveItemId] = useState<string | undefined>(id);
  const [lookupCode, setLookupCode] = useState('');
  const { fields, setField } = useIntakeFields();
  const channels = useChannelSelection();
  const currentId = id ?? activeItemId;
  const createMut = useCreateItem({
    fields,
    notify: setFeedback,
    onCreated: (item) => {
      setActiveItemId(item.id);
      setField('title', '');
      setField('description', '');
    },
  });
  const lookupMut = useCatalogLookup({
    code: lookupCode,
    notify: setFeedback,
    onTitle: (title) => setField('title', title),
  });
  const itemActions = useSelectedItemActions({
    currentId,
    selectedChannels: channels.selected,
    notify: setFeedback,
  });

  return {
    ...useIntakeQueries(currentId),
    ...itemActions,
    feedback,
    fields,
    setField,
    lookupCode,
    setLookupCode,
    lookup: () => lookupMut.mutate(),
    lookupDisabled: !lookupCode.trim() || lookupMut.isPending,
    saving: createMut.isPending,
    submit: (e: FormEvent) => {
      e.preventDefault();
      if (!fields.title.trim()) return;
      createMut.mutate();
    },
    selectedItemId: currentId,
    selectItem: setActiveItemId,
    channels,
  };
}
