import { IntakeForm } from '../intake/IntakeForm';
import { LookupPanel } from '../intake/LookupPanel';
import { RecentInventory } from '../intake/RecentInventory';
import { SelectedItemPanel } from '../intake/SelectedItemPanel';
import { useIntakePage } from '../intake/useIntakePage';

export function IntakePage() {
  const page = useIntakePage();
  return (
    <div className="space-y-6">
      <IntakeHeading />
      {page.feedback && (
        <div className="rounded-lg bg-slate-900 text-white px-4 py-2.5 text-sm">{page.feedback}</div>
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

function IntakeHeading() {
  return (
    <div>
      <h1 className="text-2xl font-bold tracking-tight">Mobile Intake & Photos</h1>
      <p className="text-sm text-slate-600">
        Add 1-of-1 items fast, upload EXIF-stripped photos, and cross-list to all marketplaces.
      </p>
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
