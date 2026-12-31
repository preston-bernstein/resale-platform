import type { ReactNode } from 'react';

const INPUT_CLASS = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';

/** @public */
export function FieldShell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-slate-700">{label}</span>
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
      <input {...input} onChange={(e) => onChange(e.target.value)} className={INPUT_CLASS} />
    </FieldShell>
  );
}

export function TextAreaField({ label, value, onChange, placeholder }: TextFieldProps) {
  return (
    <FieldShell label={label}>
      <textarea
        rows={3}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={INPUT_CLASS}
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
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${INPUT_CLASS} bg-white`}
      >
        {children}
      </select>
    </FieldShell>
  );
}
