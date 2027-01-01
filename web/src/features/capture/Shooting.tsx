import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import type { ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import type { InventoryItem } from '@/shared/api/apiClient';

interface ShootingProps {
  item: InventoryItem;
  onFiles: (files: File[]) => void;
  onNext: () => void;
}

export function Shooting({ item, onFiles, onNext }: ShootingProps) {
  const take = (e: ChangeEvent<HTMLInputElement>) => {
    onFiles(Array.from(e.target.files ?? []));
    // WHY: Clearing the input lets the same file be chosen again.
    e.target.value = '';
  };
  return (
    <Card tone="selected" arrange="stack">
      <h2 className="font-semibold">Shooting: {item.title}</h2>
      <FileButton label="Take photo" camera onChange={take} />
      <FileButton label="Choose photos" onChange={take} />
      <div className="flex justify-between items-center">
        <Link to={`/items/${item.id}`} className="text-sm text-success-foreground">
          Edit details and photos
        </Link>
        <Button variant="outline" size="lg" onClick={onNext}>
          Next item
        </Button>
      </div>
    </Card>
  );
}

function FileButton(props: {
  label: string;
  camera?: boolean;
  onChange: (e: ChangeEvent<HTMLInputElement>) => void;
}) {
  return (
    <Button asChild size="lg" className="w-full">
      <Label>
      {props.label}
      <Input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture={props.camera ? 'environment' : undefined}
        multiple={!props.camera}
        onChange={props.onChange}
        className="hidden"
      />
      </Label>
    </Button>
  );
}
