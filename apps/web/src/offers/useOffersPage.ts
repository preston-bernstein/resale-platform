import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api/apiClient';
import { getOffersQueryOptions } from '../api/queries';
import { writeClipboard } from '../components/clipboard';

const COPIED_RESET_MS = 2000;

export interface RespondParams {
  threadId: string;
  expectedVersion: number;
  decision: 'accept' | 'counter' | 'decline';
  counterCents?: number | undefined;
}

export function useOffersPage() {
  const { threadId } = useParams();
  const [counterInputs, setCounterInputs] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const { data, isLoading, error } = useQuery(getOffersQueryOptions());
  const respondMut = useRespondToOffer(setBanner);

  async function copyReply(id: string, text: string) {
    await writeClipboard(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), COPIED_RESET_MS);
  }

  return {
    banner,
    isLoading,
    loadError: error,
    offers: (data?.offers ?? []).filter((o) => !threadId || o.thread.id === threadId),
    counterInputs,
    setCounterInput: (id: string, value: string) =>
      setCounterInputs((prev) => ({ ...prev, [id]: value })),
    copiedId,
    copyReply,
    respond: respondMut.mutate,
    responding: respondMut.isPending,
  };
}

function useRespondToOffer(setBanner: (message: string) => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (params: RespondParams) =>
      api.respondOffer(params.threadId, {
        expectedVersion: params.expectedVersion,
        decision: params.decision,
        counterCents: params.counterCents,
      }),
    onSuccess: (res) => {
      setBanner(
        res.reservationId
          ? `Offer accepted! Acquired 1-of-1 hold (${res.reservationId}).`
          : `Offer decision "${res.decision}" recorded.`,
      );
      void qc.invalidateQueries({ queryKey: ['offers'] });
      void qc.invalidateQueries({ queryKey: ['dashboard'] });
      void qc.invalidateQueries({ queryKey: ['reservations'] });
    },
    onError: (err: Error) => setBanner(`Error: ${err.message}`),
  });
}
