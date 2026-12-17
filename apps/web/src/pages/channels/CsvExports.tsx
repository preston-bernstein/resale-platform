import { Download } from 'lucide-react';
import { api } from '../../api/apiClient';

const CSV_FORMATS = [
  ['generic', 'Generic CSV'],
  ['poshmark', 'Poshmark Bulk CSV'],
  ['fb_commerce', 'FB Commerce CSV'],
] as const;

export function CsvExports() {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3">
      <div className="text-xs text-slate-600">
        <span className="font-semibold text-slate-800">Official CSV Bulk Exports:</span> Export your inventory for bulk upload without sharing passwords.
      </div>
      <div className="flex flex-wrap gap-2">
        {CSV_FORMATS.map(([fmt, label]) => (
          <a
            key={fmt}
            href={api.getCsvExportUrl(fmt)}
            download={`resale-${fmt}.csv`}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-slate-50 text-slate-800 text-xs font-medium hover:bg-slate-100"
          >
            <Download className="w-3.5 h-3.5" />
            {label}
          </a>
        ))}
      </div>
    </div>
  );
}
