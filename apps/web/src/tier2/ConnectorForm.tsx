interface ConnectorFormProps {
  endpointUrl: string;
  onEndpointChange: (value: string) => void;
  signingSecret: string;
  onSecretChange: (value: string) => void;
  onSave: () => void;
  saving: boolean;
}

const MIN_SECRET_LENGTH = 8;
const INPUT_CLASS = 'w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs';

export function ConnectorForm(props: ConnectorFormProps) {
  const { endpointUrl, signingSecret, saving } = props;
  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
      <input
        type="url"
        value={endpointUrl}
        onChange={(e) => props.onEndpointChange(e.target.value)}
        placeholder="Connector Endpoint URL (e.g. http://n8n:5678/webhook/channel)"
        className={INPUT_CLASS}
      />
      <input
        type="password"
        value={signingSecret}
        onChange={(e) => props.onSecretChange(e.target.value)}
        placeholder="HMAC-SHA256 Signing Secret (min 8 chars)"
        className={INPUT_CLASS}
      />
      <button
        type="button"
        onClick={props.onSave}
        disabled={!endpointUrl.trim() || signingSecret.trim().length < MIN_SECRET_LENGTH || saving}
        className="px-3 py-1 rounded bg-slate-900 text-white text-xs font-medium hover:bg-slate-800 disabled:opacity-50"
      >
        {saving ? 'Saving...' : 'Save Bridge'}
      </button>
    </div>
  );
}
