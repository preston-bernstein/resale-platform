import { ItemPicker, Shooting, UploadTray, useCaptureSession } from '@/features/capture';

export function CapturePage() {
  const session = useCaptureSession();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight">Capture</h1>
      {session.item ? (
        <Shooting item={session.item} onFiles={session.addFiles} onNext={session.next} />
      ) : (
        <ItemPicker session={session} />
      )}
      <UploadTray uploads={session.uploads} onRetry={session.retry} />
    </div>
  );
}
