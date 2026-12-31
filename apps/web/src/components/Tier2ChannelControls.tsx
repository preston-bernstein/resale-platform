import { ShieldCheck, Webhook } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/ui/button';
import type { ChannelSummary } from '../api/apiClient';
import {
  useConsentToggle,
  useDeleteConnector,
  useSaveConnector,
  useTestConnector,
} from '../tier2/useTier2Mutations';
import { ConnectorButtons } from '../tier2/ConnectorButtons';
import { ConnectorForm } from '../tier2/ConnectorForm';

interface Props {
  channel: ChannelSummary;
  onNotice: (msg: string) => void;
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
        <p className="text-2xs text-muted-foreground truncate">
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
    <Button
      variant={hasConsent ? 'success' : 'outline'}
      size="sm"
      aria-pressed={Boolean(hasConsent)}
      onClick={() => consentMut.mutate(!hasConsent)}
    >
      <ShieldCheck className="w-3.5 h-3.5" />
      {hasConsent ? 'Automation Consent Active' : 'Enable Opt-In Automation'}
    </Button>
  );
}

function BridgeToggle({ exists, onToggle }: { exists: boolean; onToggle: () => void }) {
  return (
    <Button variant="outline" size="sm" onClick={onToggle}>
      <Webhook className="w-3.5 h-3.5" />
      {exists ? 'Edit Webhook Bridge' : 'Webhook Bridge'}
    </Button>
  );
}

function useBridge({ channel, onNotice }: Props) {
  const existingConnector = channel.externalConnector ?? null;
  const [showForm, setShowForm] = useState(false);
  // WHY: undefined until the operator types, so the field follows the server until then.
  const [draftUrl, setDraftUrl] = useState<string>();
  const endpointUrl = draftUrl ?? existingConnector?.endpointUrl ?? '';
  const [signingSecret, setSigningSecret] = useState('');
  const saveMut = useSaveConnector({
    channel,
    endpointUrl,
    signingSecret,
    onNotice,
    onSaved: () => {
      setSigningSecret('');
      setDraftUrl(undefined);
      setShowForm(false);
    },
  });
  const testMut = useTestConnector(channel, onNotice);
  const deleteMut = useDeleteConnector({ channel, onNotice, onDeleted: () => setDraftUrl(undefined) });
  const form = { endpointUrl, onEndpointChange: setDraftUrl, signingSecret, onSecretChange: setSigningSecret };
  return { existingConnector, showForm, setShowForm, form, saveMut, testMut, deleteMut };
}
