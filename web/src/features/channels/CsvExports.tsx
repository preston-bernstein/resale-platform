import { Download } from 'lucide-react';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { api } from '@/shared/api/apiClient';

const CSV_FORMATS = [
  ['generic', 'Generic CSV'],
  ['poshmark', 'Poshmark Bulk CSV'],
  ['fb_commerce', 'FB Commerce CSV'],
] as const;

export function CsvExports() {
  return (
    <Card padding="sm" arrange="row">
      <div className="text-xs text-subtle-foreground">
        <span className="font-semibold text-foreground">Official CSV Bulk Exports:</span> Export your inventory for bulk upload without sharing passwords.
      </div>
      <div className="flex flex-wrap gap-2">
        {CSV_FORMATS.map(([fmt, label]) => (
          <Button key={fmt} asChild variant="outline" size="xs">
            <a href={api.getCsvExportUrl(fmt)} download={`resale-${fmt}.csv`}>
              <Download className="w-3.5 h-3.5" />
              {label}
            </a>
          </Button>
        ))}
      </div>
    </Card>
  );
}
