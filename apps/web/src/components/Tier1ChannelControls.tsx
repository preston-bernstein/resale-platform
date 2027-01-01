import { useState } from 'react';
import { NativeSelect, NativeSelectOption } from '@/ui/native-select';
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
  const [picked, setEnvironment] = useState<string>();
  const environment = picked ?? channel.connection?.environment ?? envChoices[0] ?? 'production';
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
    <div className="flex items-center gap-2 text-xs text-subtle-foreground">
      <span>Environment:</span>
      <NativeSelect
        aria-label={label}
        size="xs"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-auto"
      >
        {choices.map((env) => (
          <NativeSelectOption key={env} value={env}>
            {env}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </div>
  );
}
