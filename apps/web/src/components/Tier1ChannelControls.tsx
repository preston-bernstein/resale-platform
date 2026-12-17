import { useState } from 'react';
import type { ChannelSummary } from '../api/apiClient';
import { ConnectionTest } from '../tier1/ConnectionTest';
import { OAuthControls } from '../tier1/OAuthControls';
import { PatForm } from '../tier1/PatForm';

interface Props {
  channel: ChannelSummary;
  onNotice: (msg: string) => void;
}

const ENV_OPTIONS: Record<string, string[]> = {
  reverb: ['production', 'sandbox'],
  discogs: ['production'],
  ebay: ['production', 'sandbox'],
  etsy: ['production', 'draft_only'],
};

export function Tier1ChannelControls({ channel, onNotice }: Props) {
  const envChoices = ENV_OPTIONS[channel.id] ?? ['production'];
  const [environment, setEnvironment] = useState(
    channel.connection?.environment ?? envChoices[0] ?? 'production',
  );
  const ctx = { channel, environment, onNotice };
  return (
    <div className="space-y-2.5 pt-1">
      {envChoices.length > 1 && (
        <EnvironmentSelect
          label={`${channel.displayName} environment`}
          value={environment}
          choices={envChoices}
          onChange={setEnvironment}
        />
      )}
      {channel.authMethod === 'pat' ? <PatForm {...ctx} /> : <OAuthControls {...ctx} />}
      {channel.hasCredentials && <ConnectionTest {...ctx} />}
    </div>
  );
}

interface EnvironmentSelectProps {
  label: string;
  value: string;
  choices: string[];
  onChange: (value: string) => void;
}

function EnvironmentSelect({ label, value, choices, onChange }: EnvironmentSelectProps) {
  return (
    <div className="flex items-center gap-2 text-xs text-slate-600">
      <span>Environment:</span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="rounded border border-slate-300 bg-white px-2 py-0.5 text-xs"
      >
        {choices.map((env) => (
          <option key={env} value={env}>
            {env}
          </option>
        ))}
      </select>
    </div>
  );
}
