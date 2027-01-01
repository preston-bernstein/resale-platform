import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api } from '@/shared/api/apiClient';
import { getChannelsQueryOptions } from '@/shared/api/channelApi';

const EMPTY_EMAIL = { from: '', subject: '', text: '' };

export function useChannelsPage() {
  const { channel: focusChannel } = useParams();
  const [searchParams] = useSearchParams();
  const initialNotice =
    searchParams.get('connected') === '1' && focusChannel
      ? `${focusChannel} OAuth connection completed.`
      : null;
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const { data: catalog, isLoading, error } = useQuery(getChannelsQueryOptions());
  const testPush = useMutation({
    mutationFn: api.sendTestNotification,
    onSuccess: (res) => setNotice(`Test ntfy push sent to topic "${res.topic}".`),
    onError: (err: Error) => setNotice(`ntfy error: ${err.message}`),
  });
  const saleEmail = useSaleEmailIngest(setNotice);
  const channels = (catalog?.channels ?? []).filter((c) => !focusChannel || c.id === focusChannel);
  return { notice, setNotice, isLoading, loadError: error, channels, testPush, saleEmail };
}

function useSaleEmailIngest(setNotice: (message: string) => void) {
  const [show, setShow] = useState(false);
  const [email, setEmail] = useState(EMPTY_EMAIL);
  const ingest = useMutation({
    mutationFn: () =>
      api.ingestSaleEmail({
        messageId: `manual-${Date.now()}`,
        from: email.from.trim(),
        subject: email.subject.trim(),
        text: email.text,
      }),
    onSuccess: (res) => {
      setEmail(EMPTY_EMAIL);
      setShow(false);
      setNotice(`Sale email ingest result: ${res.status}`);
    },
    onError: (err: Error) => setNotice(`Email ingest error: ${err.message}`),
  });
  return {
    show,
    toggle: () => setShow((v) => !v),
    email,
    setEmailField: (key: keyof typeof EMPTY_EMAIL, value: string) =>
      setEmail((prev) => ({ ...prev, [key]: value })),
    ingest,
  };
}
