import { IntakeForm, LookupPanel, RecentInventory, SelectedItemPanel, useIntakePage } from '@/features/intake';
import { LoadError } from '@/shared/components/LoadError';
import { PageHeader } from '@/shared/components/PageHeader';
import { Alert } from '@/shared/ui/alert';

export function IntakePage() {
  const page = useIntakePage();
  return (
    <div className="space-y-6">
      <PageHeader
        title="Mobile Intake & Photos"
        description="Add 1-of-1 items fast, upload EXIF-stripped photos, and cross-list to all marketplaces."
      />
      <LoadError error={page.loadError} />
      {page.feedback && (
        <Alert>{page.feedback}</Alert>
      )}
      <LookupPanel
        code={page.lookupCode}
        onCodeChange={page.setLookupCode}
        onLookup={page.lookup}
        disabled={page.lookupDisabled}
      />
      <IntakeForm
        fields={page.fields}
        setField={page.setField}
        locations={page.locations}
        saving={page.saving}
        onSubmit={page.submit}
      />
      <SelectedItem page={page} />
      <RecentInventory items={page.items} onSelect={page.selectItem} />
    </div>
  );
}

function SelectedItem({ page }: { page: ReturnType<typeof useIntakePage> }) {
  if (!page.selectedItemId || !page.itemDetail) return null;
  return (
    <SelectedItemPanel
      detail={page.itemDetail}
      uploadingPhoto={page.uploadingPhoto}
      onPhotoChange={page.uploadPhoto}
      selectedChannels={page.channels.selected}
      onToggleChannel={page.channels.toggle}
      onCrossList={page.crossList}
      crossListDisabled={page.crossListDisabled}
    />
  );
}
