# domains/inventory/src

## Interfaces

- [BookDetails](interfaces/BookDetails.md)
- [CanonicalItem](interfaces/CanonicalItem.md)
- [ClothingDetails](interfaces/ClothingDetails.md)
- [DiscogsLookupResult](interfaces/DiscogsLookupResult.md)
- [ElectronicsDetails](interfaces/ElectronicsDetails.md)
- [GeneralDetails](interfaces/GeneralDetails.md)
- [IsbnLookupResult](interfaces/IsbnLookupResult.md)
- [ItemPhoto](interfaces/ItemPhoto.md)
- [ItemStatusTransition](interfaces/ItemStatusTransition.md)
- [LegacyMigrationSummary](interfaces/LegacyMigrationSummary.md)
- [MusicGearDetails](interfaces/MusicGearDetails.md)
- [MusicMediaDetails](interfaces/MusicMediaDetails.md)
- [SaleFinalization](interfaces/SaleFinalization.md)

## Type Aliases

- [MediaStoragePort](type-aliases/MediaStoragePort.md)
- [SatelliteDetails](type-aliases/SatelliteDetails.md)
- [SupportedImageMime](type-aliases/SupportedImageMime.md)

## Variables

- [ALLOWED\_TRANSITIONS](variables/ALLOWED_TRANSITIONS.md)

## Functions

- [assertTransitionAllowed](functions/assertTransitionAllowed.md)
- [buildStorageKey](functions/buildStorageKey.md)
- [createPhonePairingToken](functions/createPhonePairingToken.md)
- [exportInventoryCsv](functions/exportInventoryCsv.md)
- [lookupBookByIsbn](functions/lookupBookByIsbn.md)
- [lookupDiscogsRelease](functions/lookupDiscogsRelease.md)
- [migrateLegacySqliteToPostgres](functions/migrateLegacySqliteToPostgres.md)
- [normalizeIsbn](functions/normalizeIsbn.md)
- [parseInventoryCsv](functions/parseInventoryCsv.md)
- [renderPairingQrSvg](functions/renderPairingQrSvg.md)
- [transitionItemStatus](functions/transitionItemStatus.md)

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
