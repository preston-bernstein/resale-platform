# domains/inventory/src

## Interfaces

- [BookDetails](interfaces/BookDetails.md)
- [CanonicalItem](interfaces/CanonicalItem.md)
- [ClothingDetails](interfaces/ClothingDetails.md)
- [DiscogsLookupResult](interfaces/DiscogsLookupResult.md)
- [ElectronicsDetails](interfaces/ElectronicsDetails.md)
- [GeneralDetails](interfaces/GeneralDetails.md)
- [InsertItemInput](interfaces/InsertItemInput.md)
- [InventoryItemRow](interfaces/InventoryItemRow.md)
- [IsbnLookupResult](interfaces/IsbnLookupResult.md)
- [ItemPhoto](interfaces/ItemPhoto.md)
- [ItemPhotoRow](interfaces/ItemPhotoRow.md)
- [ItemStatusTransition](interfaces/ItemStatusTransition.md)
- [LegacyMigrationSummary](interfaces/LegacyMigrationSummary.md)
- [LocationRow](interfaces/LocationRow.md)
- [MusicGearDetails](interfaces/MusicGearDetails.md)
- [MusicMediaDetails](interfaces/MusicMediaDetails.md)
- [OutboxEventRow](interfaces/OutboxEventRow.md)
- [SaleFinalization](interfaces/SaleFinalization.md)
- [UpdateItemPatch](interfaces/UpdateItemPatch.md)

## Type Aliases

- [MediaStoragePort](type-aliases/MediaStoragePort.md)
- [SatelliteDetails](type-aliases/SatelliteDetails.md)
- [SupportedImageMime](type-aliases/SupportedImageMime.md)

## Variables

- [ALLOWED\_TRANSITIONS](variables/ALLOWED_TRANSITIONS.md)

## Functions

- [advanceOutboxCursor](functions/advanceOutboxCursor.md)
- [assertTransitionAllowed](functions/assertTransitionAllowed.md)
- [buildStorageKey](functions/buildStorageKey.md)
- [createInventoryItem](functions/createInventoryItem.md)
- [createPhonePairingToken](functions/createPhonePairingToken.md)
- [exportInventoryCsv](functions/exportInventoryCsv.md)
- [getInventoryItemDetail](functions/getInventoryItemDetail.md)
- [listInventoryItems](functions/listInventoryItems.md)
- [listLocations](functions/listLocations.md)
- [loadItemPhotoBytes](functions/loadItemPhotoBytes.md)
- [lookupBookByIsbn](functions/lookupBookByIsbn.md)
- [lookupDiscogsRelease](functions/lookupDiscogsRelease.md)
- [migrateLegacySqliteToPostgres](functions/migrateLegacySqliteToPostgres.md)
- [normalizeIsbn](functions/normalizeIsbn.md)
- [parseInventoryCsv](functions/parseInventoryCsv.md)
- [readUnprocessedOutboxBatch](functions/readUnprocessedOutboxBatch.md)
- [renderPairingQrSvg](functions/renderPairingQrSvg.md)
- [transitionItemStatus](functions/transitionItemStatus.md)
- [updateInventoryItem](functions/updateInventoryItem.md)
- [uploadItemPhoto](functions/uploadItemPhoto.md)

## References

### ChannelId

Re-exports [ChannelId](../../../shared/src/type-aliases/ChannelId.md)

***

### detectSupportedImageMime

Re-exports [detectSupportedImageMime](../../../shared/src/functions/detectSupportedImageMime.md)

***

### inferImageMimeFromPath

Re-exports [inferImageMimeFromPath](../../../shared/src/functions/inferImageMimeFromPath.md)

***

### InMemoryMediaStorage

Renames and re-exports [InMemoryImageStorage](../../../shared/src/classes/InMemoryImageStorage.md)

***

### ItemCategory

Re-exports [ItemCategory](../../../shared/src/type-aliases/ItemCategory.md)

***

### ItemStatus

Re-exports [ItemStatus](../../../shared/src/type-aliases/ItemStatus.md)

***

### LocalFilesystemMediaStorage

Renames and re-exports [LocalFilesystemImageStorage](../../../shared/src/classes/LocalFilesystemImageStorage.md)

***

### S3MediaStorage

Renames and re-exports [S3ImageStorage](../../../shared/src/classes/S3ImageStorage.md)

***

### stripImageMetadata

Re-exports [stripImageMetadata](../../../shared/src/functions/stripImageMetadata.md)
