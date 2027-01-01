import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';

interface ConnectorFormProps {
  endpointUrl: string;
  onEndpointChange: (value: string) => void;
  signingSecret: string;
  onSecretChange: (value: string) => void;
  onSave: () => void;
  saving: boolean;
}

const MIN_SECRET_LENGTH = 8;

export function ConnectorForm(props: ConnectorFormProps) {
  const { endpointUrl, signingSecret, saving } = props;
  return (
    <div className="rounded-lg border border-border bg-background p-2.5 space-y-1.5">
      <Input
        size="xs"
        type="url"
        value={endpointUrl}
        onChange={(e) => props.onEndpointChange(e.target.value)}
        placeholder="Connector Endpoint URL (e.g. http://n8n:5678/webhook/channel)"
      />
      <Input
        size="xs"
        type="password"
        value={signingSecret}
        onChange={(e) => props.onSecretChange(e.target.value)}
        placeholder="HMAC-SHA256 Signing Secret (min 8 chars)"
      />
      <Button
        size="xs"
        onClick={props.onSave}
        disabled={!endpointUrl.trim() || signingSecret.trim().length < MIN_SECRET_LENGTH || saving}
      >
        {saving ? 'Saving...' : 'Save Bridge'}
      </Button>
    </div>
  );
}
