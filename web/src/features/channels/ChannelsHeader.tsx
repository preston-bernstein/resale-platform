import { BellRing, Mail } from 'lucide-react';
import { PageHeader } from '@/shared/components/PageHeader';
import { Button } from '@/shared/ui/button';

interface ChannelsHeaderProps {
  onToggleEmailIngest: () => void;
  onTestPush: () => void;
  pushPending: boolean;
}

export function ChannelsHeader({ onToggleEmailIngest, onTestPush, pushPending }: ChannelsHeaderProps) {
  return (
    <PageHeader
      title="Channels & Alerts"
      description="Connect Tier-1 APIs (PAT or BYO OAuth2 PKCE), export official CSV packs, sync sale emails, or attach signed webhook bridges."
      actions={
        <>
          <Button variant="outline" onClick={onToggleEmailIngest}>
            <Mail className="w-3.5 h-3.5" />
            Ingest Sale Email
          </Button>
          <Button onClick={onTestPush} disabled={pushPending}>
            <BellRing className="w-3.5 h-3.5 text-brand-highlight" />
            {pushPending ? 'Testing...' : 'Send Test ntfy Push'}
          </Button>
        </>
      }
    />
  );
}
