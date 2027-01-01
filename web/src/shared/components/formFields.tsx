import { type ReactNode, useId } from 'react';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { NativeSelect } from '@/shared/ui/native-select';
import { Textarea } from '@/shared/ui/textarea';

function FieldShell({ label, children }: { label: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return (
    <div className="space-y-1">
      <Label htmlFor={id}>{label}</Label>
      {children(id)}
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  required?: boolean;
  inputMode?: 'decimal';
}

export function TextField({ label, onChange, ...input }: TextFieldProps) {
  return (
    <FieldShell label={label}>
      {(id) => <Input id={id} {...input} onChange={(e) => onChange(e.target.value)} />}
    </FieldShell>
  );
}

export function TextAreaField({ label, value, onChange, placeholder }: TextFieldProps) {
  return (
    <FieldShell label={label}>
      {(id) => (
        <Textarea
          id={id}
          rows={3}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
      )}
    </FieldShell>
  );
}

interface SelectFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
}

export function SelectField({ label, value, onChange, children }: SelectFieldProps) {
  return (
    <FieldShell label={label}>
      {(id) => (
        <NativeSelect id={id} value={value} onChange={(e) => onChange(e.target.value)}>
          {children}
        </NativeSelect>
      )}
    </FieldShell>
  );
}
