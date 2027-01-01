import { Button } from '@/shared/ui/button';
import { Card } from '@/shared/ui/card';
import { Checkbox } from '@/shared/ui/checkbox';
import { Label } from '@/shared/ui/label';
import { Slider } from '@/shared/ui/slider';
import type { ItemPhoto } from '@/shared/api/apiClient';
import { type Edge, usePhotoEditor } from './usePhotoEditor';

const EDGES: readonly (readonly [Edge, string])[] = [
  ['top', 'Cut top'],
  ['right', 'Cut right'],
  ['bottom', 'Cut bottom'],
  ['left', 'Cut left'],
];

type Editor = ReturnType<typeof usePhotoEditor>;

export function PhotoEditor(props: { photo: ItemPhoto; src: string; onClose: () => void }) {
  const editor = usePhotoEditor(props.photo, props.onClose);
  return (
    <Card arrange="stack-xs" padding="sm">
      <div className="space-y-2 text-sm">
      <img src={props.src} alt="Photo being edited" className="max-h-80 mx-auto" />
      <p className="text-muted-foreground">Each Apply starts from the original photo.</p>
      <Label>
        <Checkbox checked={editor.auto} onCheckedChange={(checked) => editor.setAuto(checked === true)} />
        Auto crop (plain backdrop)
      </Label>
      <Button variant="outline" size="sm" onClick={editor.turn}>
        Rotate ({editor.rotate}°)
      </Button>
      <CropSliders editor={editor} />
      <EditorActions editor={editor} onClose={props.onClose} />
      {editor.error && <p className="text-destructive">{editor.error}</p>}
      </div>
    </Card>
  );
}

function CropSliders({ editor }: { editor: Editor }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {EDGES.map(([edge, label]) => (
        <div key={edge} className="space-y-2">
          <p>
            {label}: {editor.crop[edge]}%
          </p>
          <Slider
            thumbLabel={label}
            min={0}
            max={45}
            value={[editor.crop[edge]]}
            onValueChange={([value = 0]) => editor.setEdge(edge, value)}
          />
        </div>
      ))}
    </div>
  );
}

function EditorActions({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const actions = [
    ['Apply', editor.apply],
    ['Restore original', editor.restore],
    ['Delete photo', editor.remove],
    ['Close', onClose],
  ] as const;
  return (
    <div className="flex flex-wrap gap-2">
      {actions.map(([label, run]) => (
        <Button key={label} variant="outline" size="sm" onClick={run} disabled={editor.busy}>
          {label}
        </Button>
      ))}
    </div>
  );
}
