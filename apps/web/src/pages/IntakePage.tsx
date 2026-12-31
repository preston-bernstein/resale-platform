import { IntakeForm } from '../intake/IntakeForm';
import { LookupPanel } from '../intake/LookupPanel';
import { RecentInventory } from '../intake/RecentInventory';
import { SelectedItemPanel } from '../intake/SelectedItemPanel';
import { useIntakePage } from '../intake/useIntakePage';
import { LoadError } from '../ui/LoadError';
import { PageHeader } from '../ui/PageHeader';
import { Alert } from '@/ui/alert';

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
