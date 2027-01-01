import type { ReactNode } from 'react';
import { Input } from '@/ui/input';
import { NativeSelect } from '@/ui/native-select';
import { Textarea } from '@/ui/textarea';

function FieldShell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-foreground-soft">{label}</span>
      {children}
    </label>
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
      <Input {...input} onChange={(e) => onChange(e.target.value)} />
    </FieldShell>
  );
}

export function TextAreaField({ label, value, onChange, placeholder }: TextFieldProps) {
  return (
    <FieldShell label={label}>
      <Textarea
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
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
      <NativeSelect value={value} onChange={(e) => onChange(e.target.value)}>
        {children}
      </NativeSelect>
    </FieldShell>
  );
}
