import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { api } from '../../api/apiClient';

const EMPTY_EMAIL = { from: '', subject: '', text: '' };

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

export function useChannelsPage() {
  const { channel: focusChannel } = useParams();
  const [searchParams] = useSearchParams();
  const initialNotice =
    searchParams.get('connected') === '1' && focusChannel
      ? `${focusChannel} OAuth connection completed.`
      : null;
  const [notice, setNotice] = useState<string | null>(initialNotice);
  const { data, isLoading } = useQuery({ queryKey: ['channels'], queryFn: api.listChannels });
  const testPush = useMutation({
    mutationFn: api.sendTestNotification,
    onSuccess: (res) => setNotice(`Test ntfy push sent to topic "${res.topic}".`),
    onError: (err: Error) => setNotice(`ntfy error: ${err.message}`),
  });
  const saleEmail = useSaleEmailIngest(setNotice);
  const channels = (data?.channels ?? []).filter((c) => !focusChannel || c.id === focusChannel);
  return { notice, setNotice, isLoading, channels, testPush, saleEmail };
}
