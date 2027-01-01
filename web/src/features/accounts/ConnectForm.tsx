import { type FormEvent, useId, useState } from 'react';
import { Alert } from '@/shared/ui/alert';
import { Button } from '@/shared/ui/button';
import { Checkbox } from '@/shared/ui/checkbox';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import type { FlowKind, FlowRequest } from './api';
import { type AccountField, FLOWS } from './fields';

interface Props {
  pending: boolean;
  error: Error | null;
  onSubmit: (request: FlowRequest) => void;
}

export function ConnectForm({ pending, error, onSubmit }: Props) {
  const form = useConnectForm(onSubmit);
  return (
    <form className="space-y-3" onSubmit={form.submit}>
      <KindTabs kind={form.kind} onChange={form.setKind} />
      <div key={form.kind} className="space-y-2 motion-safe:animate-enter">
        {FLOWS[form.kind].fields.map((field) => (
          <Field key={field.name} field={field} value={form.values[field.name] ?? ''} onChange={form.setValue} />
        ))}
      </div>
      <Consent checked={form.consent} onChange={form.setConsent} />
      {error && <Alert variant="danger">{error.message}</Alert>}
      <Button type="submit" disabled={!form.consent || pending}>
        {FLOWS[form.kind].action}
      </Button>
    </form>
  );
}

function useConnectForm(onSubmit: Props['onSubmit']) {
  const [kind, setKind] = useState<FlowKind>('sign_in');
  const [values, setValues] = useState<Record<string, string>>({});
  const [consent, setConsent] = useState(false);
  const setValue = (name: string, value: string) => setValues((old) => ({ ...old, [name]: value }));
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const entries = FLOWS[kind].fields.map(({ name }) => [name, values[name] ?? ''] as const);
    onSubmit({ kind, consent, ...Object.fromEntries(entries) });
  };
  return { kind, setKind, values, setValue, consent, setConsent, submit };
}

function KindTabs({ kind, onChange }: { kind: FlowKind; onChange: (kind: FlowKind) => void }) {
  return (
    <div className="flex gap-1">
      {(Object.keys(FLOWS) as FlowKind[]).map((option) => (
        <Button
          key={option}
          type="button"
          size="sm"
          variant={option === kind ? 'default' : 'outline'}
          aria-pressed={option === kind}
          onClick={() => onChange(option)}
        >
          {FLOWS[option].tab}
        </Button>
      ))}
    </div>
  );
}

function Field({ field, value, onChange }: { field: AccountField; value: string; onChange: (name: string, value: string) => void }) {
  const id = useId();
  const { name, label, ...input } = field;
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} {...input} required value={value} onChange={(e) => onChange(name, e.target.value)} />
    </div>
  );
}

function Consent({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  const id = useId();
  return (
    <div className="flex items-start gap-2">
      <Checkbox id={id} checked={checked} onCheckedChange={(value) => onChange(value === true)} />
      <Label htmlFor={id}>
        Let the app operate this account for me. Marketplaces may limit accounts that use automation.
      </Label>
    </div>
  );
}
