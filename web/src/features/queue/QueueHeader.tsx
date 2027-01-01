import { BellRing, Camera } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '@/shared/components/PageHeader';
import { Button } from '@/shared/ui/button';

export function QueueHeader(props: { onTestPush: () => void; pushPending: boolean }) {
  return (
    <PageHeader
      title="Action Queue"
      description="Urgent delists, buyer offers, local holds, and channel alerts in one place."
      actions={
        <>
          <Button asChild>
            <Link to="/intake">
              <Camera className="w-4 h-4" /> Quick Intake
            </Link>
          </Button>
          <Button variant="outline" onClick={props.onTestPush} disabled={props.pushPending}>
            <BellRing className="w-4 h-4 text-success" />
            {props.pushPending ? 'Sending...' : 'Test ntfy'}
          </Button>
        </>
      }
    />
  );
}
