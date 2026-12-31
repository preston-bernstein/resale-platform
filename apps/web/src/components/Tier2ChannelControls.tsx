import { ShieldCheck, Webhook } from 'lucide-react';
import { useState } from 'react';
import type { ChannelSummary } from '../api/apiClient';
import { ConnectorButtons } from '../tier2/ConnectorButtons';
import { ConnectorForm } from '../tier2/ConnectorForm';
import {
  useConsentToggle,
  useDeleteConnector,
  useSaveConnector,
  useTestConnector,
} from '../tier2/useTier2Mutations';

interface Props {
  channel: ChannelSummary;
  onNotice: (msg: string) => void;
}

function useBridge({ channel, onNotice }: Props) {
  const existingConnector = channel.externalConnector ?? null;
  const [showForm, setShowForm] = useState(false);
  const [endpointUrl, setEndpointUrl] = useState(existingConnector?.endpointUrl ?? '');
  const [signingSecret, setSigningSecret] = useState('');
  const saveMut = useSaveConnector({
    channel,
    endpointUrl,
    signingSecret,
    onNotice,
    onSaved: () => {
      setSigningSecret('');
      setShowForm(false);
    },
  });
  const testMut = useTestConnector(channel, onNotice);
  const deleteMut = useDeleteConnector({ channel, onNotice, onDeleted: () => setEndpointUrl('') });
  const form = { endpointUrl, onEndpointChange: setEndpointUrl, signingSecret, onSecretChange: setSigningSecret };
  return { existingConnector, showForm, setShowForm, form, saveMut, testMut, deleteMut };
}

export function Tier2ChannelControls({ channel, onNotice }: Props) {
  const { existingConnector, showForm, setShowForm, form, saveMut, testMut, deleteMut } = useBridge({
    channel,
    onNotice,
  });

  return (
    <div className="space-y-2 pt-1">
      <div className="flex flex-wrap items-center gap-2">
        <ConsentButton channel={channel} onNotice={onNotice} />
        <BridgeToggle exists={Boolean(existingConnector)} onToggle={() => setShowForm((v) => !v)} />
        {existingConnector && (
          <ConnectorButtons
            displayName={channel.displayName}
            pinging={testMut.isPending}
            onPing={() => testMut.mutate()}
            onRemove={() => deleteMut.mutate()}
          />
        )}
      </div>
      {existingConnector && !showForm && (
        <p className="text-[11px] text-slate-500 truncate">
          Signed outbound bridge: {existingConnector.endpointUrl}
        </p>
      )}
      {showForm && (
        <ConnectorForm {...form} onSave={() => saveMut.mutate()} saving={saveMut.isPending} />
      )}
    </div>
  );
}

function ConsentButton({ channel, onNotice }: Props) {
  const consentMut = useConsentToggle(channel, onNotice);
  const hasConsent = channel.connection?.has_active_consent;
  return (
    <button
      type="button"
      onClick={() => consentMut.mutate(!hasConsent)}
      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border ${
        hasConsent
          ? 'bg-emerald-600 text-white border-emerald-600'
          : 'bg-white text-slate-700 border-slate-300'
      }`}
    >
      <ShieldCheck className="w-3.5 h-3.5" />
      {hasConsent ? 'Automation Consent Active' : 'Enable Opt-In Automation'}
    </button>
  );
}

function BridgeToggle({ exists, onToggle }: { exists: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-medium hover:bg-slate-50"
    >
      <Webhook className="w-3.5 h-3.5" />
      {exists ? 'Edit Webhook Bridge' : 'Webhook Bridge'}
    </button>
  );
}
