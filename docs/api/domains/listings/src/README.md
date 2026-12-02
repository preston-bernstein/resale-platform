# domains/listings/src

## Interfaces

- [ChannelDraft](interfaces/ChannelDraft.md)
- [ChannelFeeProfile](interfaces/ChannelFeeProfile.md)
- [ClaimedSyncJob](interfaces/ClaimedSyncJob.md)
- [ExportableInventoryItem](interfaces/ExportableInventoryItem.md)
- [ExternalSaleInput](interfaces/ExternalSaleInput.md)
- [IngestSaleEmailParams](interfaces/IngestSaleEmailParams.md)
- [IngestSaleEmailResult](interfaces/IngestSaleEmailResult.md)
- [ListingsDashboardCounts](interfaces/ListingsDashboardCounts.md)
- [ManualTaskListRow](interfaces/ManualTaskListRow.md)
- [ParsedSaleNotification](interfaces/ParsedSaleNotification.md)
- [ReconcileActionResult](interfaces/ReconcileActionResult.md)
- [SaleConflictRow](interfaces/SaleConflictRow.md)
- [SaleFanoutResult](interfaces/SaleFanoutResult.md)
- [SaleNotificationEmailInput](interfaces/SaleNotificationEmailInput.md)
- [TranslateChannelInput](interfaces/TranslateChannelInput.md)

## Type Aliases

- [ChannelListingStatus](type-aliases/ChannelListingStatus.md)
- [CsvExportFormat](type-aliases/CsvExportFormat.md)
- [ManualTaskType](type-aliases/ManualTaskType.md)
- [SyncJobExecutor](type-aliases/SyncJobExecutor.md)
- [SyncJobStatus](type-aliases/SyncJobStatus.md)
- [SyncJobType](type-aliases/SyncJobType.md)

## Variables

- [DEFAULT\_FEE\_PROFILES](variables/DEFAULT_FEE_PROFILES.md)
- [isCategoryEligible](variables/isCategoryEligible.md)

## Functions

- [claimNextSyncJob](functions/claimNextSyncJob.md)
- [completeAndReconcileManualTask](functions/completeAndReconcileManualTask.md)
- [completeSyncJob](functions/completeSyncJob.md)
- [computeChannelAskPriceCents](functions/computeChannelAskPriceCents.md)
- [crossListItem](functions/crossListItem.md)
- [enqueueOutboxSyncForItem](functions/enqueueOutboxSyncForItem.md)
- [enqueueSyncJob](functions/enqueueSyncJob.md)
- [exportInventoryCsv](functions/exportInventoryCsv.md)
- [failOrRescheduleSyncJob](functions/failOrRescheduleSyncJob.md)
- [getListingsDashboardCounts](functions/getListingsDashboardCounts.md)
- [getManualTaskDetail](functions/getManualTaskDetail.md)
- [ingestSaleNotificationEmail](functions/ingestSaleNotificationEmail.md)
- [listManualTasks](functions/listManualTasks.md)
- [listSaleConflicts](functions/listSaleConflicts.md)
- [listUnreconciledCompletedManualTasks](functions/listUnreconciledCompletedManualTasks.md)
- [mapConditionForChannel](functions/mapConditionForChannel.md)
- [neutralizeCsvCell](functions/neutralizeCsvCell.md)
- [parseSaleNotificationEmail](functions/parseSaleNotificationEmail.md)
- [processClaimedSyncJob](functions/processClaimedSyncJob.md)
- [reapExpiredLeases](functions/reapExpiredLeases.md)
- [reconcileCompletedManualTask](functions/reconcileCompletedManualTask.md)
- [reconcileListingAgainstRemote](functions/reconcileListingAgainstRemote.md)
- [recordExternalSaleAndFanout](functions/recordExternalSaleAndFanout.md)
- [renderInventoryCsv](functions/renderInventoryCsv.md)
- [resolveSaleConflict](functions/resolveSaleConflict.md)
- [translateForChannel](functions/translateForChannel.md)
- [truncateOnWordBoundary](functions/truncateOnWordBoundary.md)

## References

### ExecutionMode

Re-exports [ExecutionMode](../../../shared/src/type-aliases/ExecutionMode.md)

***

### RemoteListingState

Re-exports [RemoteListingState](../../../shared/src/interfaces/RemoteListingState.md)
