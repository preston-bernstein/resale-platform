# domains/inventory/src

## Interfaces

### BookDetails

#### Properties

##### author

> **author**: `string`

##### condition

> **condition**: `"Very Good"` \| `"Good"` \| `"Poor"` \| `"Acceptable"` \| `"Like New"`

##### edition\_notes?

> `optional` **edition\_notes?**: `string` \| `null`

##### isbn?

> `optional` **isbn?**: `string` \| `null`

##### publisher?

> `optional` **publisher?**: `string` \| `null`

***

### CanonicalItem

#### Properties

##### acquisition\_cost\_cents

> **acquisition\_cost\_cents**: `number`

##### acquisition\_date

> **acquisition\_date**: `string`

##### auto\_accept\_price\_cents

> **auto\_accept\_price\_cents**: `number` \| `null`

##### category

> **category**: [`ItemCategory`](../../shared/src.md#itemcategory)

##### description

> **description**: `string` \| `null`

##### floor\_price\_cents

> **floor\_price\_cents**: `number` \| `null`

##### height\_in

> **height\_in**: `string` \| `null`

##### id

> **id**: `string`

##### internal\_sku

> **internal\_sku**: `string` \| `null`

##### length\_in

> **length\_in**: `string` \| `null`

##### listing\_price\_cents

> **listing\_price\_cents**: `number` \| `null`

##### location\_id

> **location\_id**: `string` \| `null`

##### notes

> **notes**: `string` \| `null`

##### sale\_date

> **sale\_date**: `string` \| `null`

##### sale\_platform

> **sale\_platform**: [`ChannelId`](../../shared/src.md#channelid) \| `null`

##### sale\_price\_cents

> **sale\_price\_cents**: `number` \| `null`

##### status

> **status**: [`ItemStatus`](../../shared/src.md#itemstatus)

##### target\_net\_floor\_cents

> **target\_net\_floor\_cents**: `number` \| `null`

##### tenant\_id

> **tenant\_id**: `string`

##### title

> **title**: `string`

##### weight\_oz

> **weight\_oz**: `number` \| `null`

##### width\_in

> **width\_in**: `string` \| `null`

***

### ClothingDetails

#### Properties

##### brand

> **brand**: `string`

##### color\_name?

> `optional` **color\_name?**: `string` \| `null`

##### condition

> **condition**: `"Fair"` \| `"EUC"` \| `"NWT"` \| `"NWOT"` \| `"GUC"`

##### department\_name?

> `optional` **department\_name?**: `string` \| `null`

##### hip\_in?

> `optional` **hip\_in?**: `number` \| `null`

##### inseam\_in?

> `optional` **inseam\_in?**: `number` \| `null`

##### leg\_opening\_in?

> `optional` **leg\_opening\_in?**: `number` \| `null`

##### length\_in?

> `optional` **length\_in?**: `number` \| `null`

##### material\_name?

> `optional` **material\_name?**: `string` \| `null`

##### pit\_to\_pit\_in?

> `optional` **pit\_to\_pit\_in?**: `number` \| `null`

##### rise\_in?

> `optional` **rise\_in?**: `number` \| `null`

##### size\_label

> **size\_label**: `string`

##### sleeve\_length\_in?

> `optional` **sleeve\_length\_in?**: `number` \| `null`

##### waist\_in?

> `optional` **waist\_in?**: `number` \| `null`

***

### CropInsets

#### Properties

##### bottom

> **bottom**: `number`

##### left

> **left**: `number`

##### right

> **right**: `number`

##### top

> **top**: `number`

***

### DiscogsLookupResult

#### Properties

##### artist

> **artist**: `string`

##### catalogNumber

> **catalogNumber**: `string` \| `null`

##### discogsReleaseId

> **discogsReleaseId**: `number`

##### format

> **format**: `string`

##### label

> **label**: `string` \| `null`

##### releaseTitle

> **releaseTitle**: `string`

##### releaseYear

> **releaseYear**: `number` \| `null`

***

### ElectronicsDetails

#### Properties

##### accessories\_included?

> `optional` **accessories\_included?**: `string` \| `null`

##### battery\_cycle\_count?

> `optional` **battery\_cycle\_count?**: `number` \| `null`

##### battery\_health\_pct?

> `optional` **battery\_health\_pct?**: `number` \| `null`

##### brand

> **brand**: `string`

##### condition

> **condition**: `"Excellent"` \| `"Good"` \| `"Fair"` \| `"New"` \| `"For Parts"`

##### device\_type?

> `optional` **device\_type?**: `string`

##### model

> **model**: `string`

##### processor?

> `optional` **processor?**: `string` \| `null`

##### ram\_gb?

> `optional` **ram\_gb?**: `number` \| `null`

##### screen\_size\_in?

> `optional` **screen\_size\_in?**: `number` \| `null`

##### serial\_or\_imei?

> `optional` **serial\_or\_imei?**: `string` \| `null`

##### storage\_gb?

> `optional` **storage\_gb?**: `number` \| `null`

***

### GeneralDetails

#### Properties

##### attributes\_json?

> `optional` **attributes\_json?**: `Record`\<`string`, `string` \| `number` \| `boolean`\>

##### brand?

> `optional` **brand?**: `string` \| `null`

##### condition

> **condition**: `"Very Good"` \| `"Good"` \| `"Acceptable"` \| `"Like New"` \| `"New"` \| `"For Parts"`

##### era\_or\_year?

> `optional` **era\_or\_year?**: `string` \| `null`

##### material?

> `optional` **material?**: `string` \| `null`

##### model\_or\_maker?

> `optional` **model\_or\_maker?**: `string` \| `null`

***

### ImageEdit

#### Properties

##### auto?

> `optional` **auto?**: `boolean`

Trim a plain backdrop away, keeping a small margin around the item.

##### crop?

> `optional` **crop?**: [`CropInsets`](#cropinsets)

Percent of the width or height to cut from each edge, after rotation and auto crop.

##### rotate?

> `optional` **rotate?**: `number`

Quarter turns clockwise, in degrees.

***

### InsertItemInput

#### Properties

##### acquisitionCostCents?

> `optional` **acquisitionCostCents?**: `number`

##### autoAcceptPriceCents?

> `optional` **autoAcceptPriceCents?**: `number` \| `null`

##### category

> **category**: [`ItemCategory`](../../shared/src.md#itemcategory)

##### description?

> `optional` **description?**: `string` \| `null`

##### floorPriceCents?

> `optional` **floorPriceCents?**: `number` \| `null`

##### internalSku?

> `optional` **internalSku?**: `string` \| `null`

##### listingPriceCents?

> `optional` **listingPriceCents?**: `number` \| `null`

##### locationId?

> `optional` **locationId?**: `string` \| `null`

##### status?

> `optional` **status?**: [`ItemStatus`](../../shared/src.md#itemstatus)

##### title

> **title**: `string`

***

### InventoryItemRow

#### Properties

##### acquisition\_cost\_cents

> **acquisition\_cost\_cents**: `number`

##### auto\_accept\_price\_cents

> **auto\_accept\_price\_cents**: `number` \| `null`

##### category

> **category**: [`ItemCategory`](../../shared/src.md#itemcategory)

##### description

> **description**: `string` \| `null`

##### floor\_price\_cents

> **floor\_price\_cents**: `number` \| `null`

##### id

> **id**: `string`

##### internal\_sku

> **internal\_sku**: `string` \| `null`

##### listing\_price\_cents

> **listing\_price\_cents**: `number` \| `null`

##### location\_id

> **location\_id**: `string` \| `null`

##### primary\_photo\_id?

> `optional` **primary\_photo\_id?**: `string` \| `null`

##### sale\_date

> **sale\_date**: `string` \| `null`

##### sale\_platform

> **sale\_platform**: `string` \| `null`

##### sale\_price\_cents

> **sale\_price\_cents**: `number` \| `null`

##### status

> **status**: [`ItemStatus`](../../shared/src.md#itemstatus)

##### title

> **title**: `string`

##### updated\_at

> **updated\_at**: `string`

***

### IsbnLookupResult

#### Properties

##### author

> **author**: `string`

##### isbn

> **isbn**: `string`

##### publisher

> **publisher**: `string` \| `null`

##### title

> **title**: `string`

***

### ItemPhoto

#### Properties

##### alt\_tag

> **alt\_tag**: `string` \| `null`

##### id

> **id**: `string`

##### item\_id

> **item\_id**: `string`

##### mime\_type

> **mime\_type**: [`SupportedImageMime`](#supportedimagemime)

##### sort\_order

> **sort\_order**: `number`

##### storage\_key

> **storage\_key**: `string`

***

### ItemPhotoRow

#### Properties

##### alt\_tag

> **alt\_tag**: `string` \| `null`

##### height\_px

> **height\_px**: `number` \| `null`

##### id

> **id**: `string`

##### item\_id

> **item\_id**: `string`

##### mime\_type

> **mime\_type**: `"image/jpeg"` \| `"image/png"` \| `"image/webp"`

##### size\_bytes

> **size\_bytes**: `number` \| `null`

##### sort\_order

> **sort\_order**: `number`

##### storage\_key

> **storage\_key**: `string`

##### width\_px

> **width\_px**: `number` \| `null`

***

### ItemStatusTransition

#### Properties

##### from

> **from**: readonly [`ItemStatus`](../../shared/src.md#itemstatus)[]

##### itemId

> **itemId**: `string`

##### sale?

> `optional` **sale?**: [`SaleFinalization`](#salefinalization)

##### to

> **to**: [`ItemStatus`](../../shared/src.md#itemstatus)

***

### LocationRow

#### Properties

##### code

> **code**: `string`

##### id

> **id**: `string`

##### label

> **label**: `string`

##### notes

> **notes**: `string` \| `null`

***

### MusicGearDetails

#### Properties

##### condition

> **condition**: `"Brand New"` \| `"Mint"` \| `"Excellent"` \| `"Very Good"` \| `"Good"` \| `"Fair"` \| `"Poor"` \| `"Non Functioning"`

##### finish?

> `optional` **finish?**: `string` \| `null`

##### functional\_notes?

> `optional` **functional\_notes?**: `string` \| `null`

##### includes\_case?

> `optional` **includes\_case?**: `boolean`

##### make

> **make**: `string`

##### model

> **model**: `string`

##### serial\_number?

> `optional` **serial\_number?**: `string` \| `null`

##### year\_or\_era?

> `optional` **year\_or\_era?**: `string` \| `null`

***

### MusicMediaDetails

#### Properties

##### artist

> **artist**: `string`

##### catalog\_number?

> `optional` **catalog\_number?**: `string` \| `null`

##### condition

> **condition**: `"M"` \| `"NM"` \| `"VG+"` \| `"VG"` \| `"G+"` \| `"G"` \| `"F"` \| `"P"`

##### discogs\_release\_id?

> `optional` **discogs\_release\_id?**: `number` \| `null`

##### format?

> `optional` **format?**: `string`

##### label?

> `optional` **label?**: `string` \| `null`

##### release\_title

> **release\_title**: `string`

##### release\_year?

> `optional` **release\_year?**: `number` \| `null`

##### sleeve\_condition?

> `optional` **sleeve\_condition?**: `"M"` \| `"NM"` \| `"VG+"` \| `"VG"` \| `"G+"` \| `"G"` \| `"F"` \| `"P"` \| `"Generic"` \| `"Not Graded"` \| `"No Cover"` \| `null`

***

### OutboxEventRow

#### Properties

##### aggregate\_id

> **aggregate\_id**: `string`

##### event\_type

> **event\_type**: `string`

##### id

> **id**: `number`

##### payload

> **payload**: `Record`\<`string`, `unknown`\>

##### tenant\_id

> **tenant\_id**: `string`

***

### SaleFinalization

#### Properties

##### saleDate

> **saleDate**: `string`

ISO-8601 calendar date (`YYYY-MM-DD`).

##### salePlatform

> **salePlatform**: [`ChannelId`](../../shared/src.md#channelid)

##### salePriceCents

> **salePriceCents**: `number`

***

### UpdateItemPatch

#### Properties

##### autoAcceptPriceCents?

> `optional` **autoAcceptPriceCents?**: `number` \| `null`

##### description?

> `optional` **description?**: `string` \| `null`

##### floorPriceCents?

> `optional` **floorPriceCents?**: `number` \| `null`

##### listingPriceCents?

> `optional` **listingPriceCents?**: `number` \| `null`

##### locationId?

> `optional` **locationId?**: `string` \| `null`

##### status?

> `optional` **status?**: [`ItemStatus`](../../shared/src.md#itemstatus)

##### title?

> `optional` **title?**: `string`

## Type Aliases

### MediaStoragePort

> **MediaStoragePort** = [`ImageStoragePort`](../../shared/src.md#imagestorageport)

***

### SatelliteDetails

> **SatelliteDetails** = [`BookDetails`](#bookdetails) \| [`ClothingDetails`](#clothingdetails) \| [`ElectronicsDetails`](#electronicsdetails) \| [`MusicMediaDetails`](#musicmediadetails) \| [`MusicGearDetails`](#musicgeardetails) \| [`GeneralDetails`](#generaldetails)

***

### SupportedImageMime

> **SupportedImageMime** = `"image/jpeg"` \| `"image/png"` \| `"image/webp"`

## Variables

### ALLOWED\_TRANSITIONS

> `const` **ALLOWED\_TRANSITIONS**: `Readonly`\<`Record`\<[`ItemStatus`](../../shared/src.md#itemstatus), `ReadonlySet`\<[`ItemStatus`](../../shared/src.md#itemstatus)\>\>\>

## Functions

### advanceOutboxCursor()

> **advanceOutboxCursor**(`tx`, `consumerName`, `lastEventId`): `Promise`\<`void`\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### consumerName

`string`

##### lastEventId

`number`

#### Returns

`Promise`\<`void`\>

***

### assertTransitionAllowed()

> **assertTransitionAllowed**(`from`, `to`): [`Result`](../../shared/src.md#result)\<`undefined`, [`InvalidTransitionError`](../../shared/src.md#invalidtransitionerror)\>

#### Parameters

##### from

[`ItemStatus`](../../shared/src.md#itemstatus)

##### to

[`ItemStatus`](../../shared/src.md#itemstatus)

#### Returns

[`Result`](../../shared/src.md#result)\<`undefined`, [`InvalidTransitionError`](../../shared/src.md#invalidtransitionerror)\>

***

### buildStorageKey()

> **buildStorageKey**(`tenantId`, `itemId`, `photoId`, `mimeType`): `string`

Canonical tenant-partitioned inventory photo key (`<tenantId>/<itemId>/<photoId>.<ext>`).

#### Parameters

##### tenantId

`string`

##### itemId

`string`

##### photoId

`string`

##### mimeType

[`SupportedImageMime`](../../shared/src.md#supportedimagemime)

#### Returns

`string`

***

### createInventoryItem()

> **createInventoryItem**(`tx`, `input`): `Promise`\<[`InventoryItemRow`](#inventoryitemrow)\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### input

[`InsertItemInput`](#insertiteminput)

#### Returns

`Promise`\<[`InventoryItemRow`](#inventoryitemrow)\>

***

### createPhonePairingToken()

> **createPhonePairingToken**(`tx`, `itemId`, `ttlMinutes?`): `Promise`\<\{ `expiresAt`: `Date`; `rawToken`: `string`; `tokenId`: `string`; \}\>

Generates an ephemeral 15-minute phone photo handoff pairing token.
Only the SHA-256 hash is stored in PostgreSQL; raw token is returned once for QR rendering.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### itemId

`string`

##### ttlMinutes?

`number` = `DEFAULT_PAIRING_TTL_MINUTES`

#### Returns

`Promise`\<\{ `expiresAt`: `Date`; `rawToken`: `string`; `tokenId`: `string`; \}\>

***

### deleteItemPhoto()

> **deleteItemPhoto**(`tx`, `photoId`): `Promise`\<`string`[]\>

Deletes the photo row and returns the storage keys to remove once the transaction has committed.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### photoId

`string`

#### Returns

`Promise`\<`string`[]\>

***

### editItemPhoto()

> **editItemPhoto**(`tx`, `storage`, `photoId`, `edit`): `Promise`\<[`ItemPhotoRow`](#itemphotorow)\>

Rewrites a photo from its untouched original, so edits never stack and an empty edit restores it.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### storage

[`ImageStoragePort`](../../shared/src.md#imagestorageport)

##### photoId

`string`

##### edit

[`ImageEdit`](#imageedit)

#### Returns

`Promise`\<[`ItemPhotoRow`](#itemphotorow)\>

***

### exportInventoryCsv()

> **exportInventoryCsv**(`rows`): `string`

Exports canonical inventory rows to RFC 4180 CSV using `csv-stringify` (MIT),
neutralizing leading spreadsheet formula triggers (`=`, `+`, `-`, `@`, tab, CR).

#### Parameters

##### rows

readonly `Record`\<`string`, `unknown`\>[]

#### Returns

`string`

***

### getInventoryItemDetail()

> **getInventoryItemDetail**(`tx`, `itemId`): `Promise`\<\{ `item`: [`InventoryItemRow`](#inventoryitemrow); `photos`: [`ItemPhotoRow`](#itemphotorow)[]; \}\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### itemId

`string`

#### Returns

`Promise`\<\{ `item`: [`InventoryItemRow`](#inventoryitemrow); `photos`: [`ItemPhotoRow`](#itemphotorow)[]; \}\>

***

### listInventoryItems()

> **listInventoryItems**(`tx`, `filter?`): `Promise`\<[`InventoryItemRow`](#inventoryitemrow)[]\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### filter?

###### category?

[`ItemCategory`](../../shared/src.md#itemcategory)

###### limit?

`number`

###### search?

`string`

###### status?

[`ItemStatus`](../../shared/src.md#itemstatus)

#### Returns

`Promise`\<[`InventoryItemRow`](#inventoryitemrow)[]\>

***

### listLocations()

> **listLocations**(`tx`): `Promise`\<[`LocationRow`](#locationrow)[]\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

#### Returns

`Promise`\<[`LocationRow`](#locationrow)[]\>

***

### loadItemPhotoBytes()

> **loadItemPhotoBytes**(`tx`, `storage`, `photoId`): `Promise`\<\{ `buffer`: `Buffer`; `mimeType`: `string`; \}\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### storage

[`ImageStoragePort`](../../shared/src.md#imagestorageport)

##### photoId

`string`

#### Returns

`Promise`\<\{ `buffer`: `Buffer`; `mimeType`: `string`; \}\>

***

### lookupBookByIsbn()

> **lookupBookByIsbn**(`rawIsbn`, `fetchImpl?`): `Promise`\<[`IsbnLookupResult`](#isbnlookupresult) \| `null`\>

Decoupled Open Library ISBN lookup helper powered by generic HTTP client + `isbn3`.

#### Parameters

##### rawIsbn

`string`

##### fetchImpl?

(`input`, `init?`) => `Promise`\<`Response`\>

#### Returns

`Promise`\<[`IsbnLookupResult`](#isbnlookupresult) \| `null`\>

***

### lookupDiscogsRelease()

> **lookupDiscogsRelease**(`releaseId`, `userAgent`, `token?`, `fetchImpl?`): `Promise`\<[`DiscogsLookupResult`](#discogslookupresult) \| `null`\>

Decoupled Discogs release lookup helper for fast music_media intake powered by `ky`.

#### Parameters

##### releaseId

`number`

##### userAgent

`string`

##### token?

`string`

##### fetchImpl?

(`input`, `init?`) => `Promise`\<`Response`\>

#### Returns

`Promise`\<[`DiscogsLookupResult`](#discogslookupresult) \| `null`\>

***

### normalizeIsbn()

> **normalizeIsbn**(`raw`): [`Result`](../../shared/src.md#result)\<`string`, [`ValidationError`](../../shared/src.md#validationerror)\>

Validates ISBN-10 / ISBN-13 check digits using `isbn3` (MIT) and returns
canonical 13-digit ISBN-13 without hyphens.

#### Parameters

##### raw

`string`

#### Returns

[`Result`](../../shared/src.md#result)\<`string`, [`ValidationError`](../../shared/src.md#validationerror)\>

***

### originalKey()

> **originalKey**(`storageKey`): `string`

Where the untouched copy of an edited photo is kept.

#### Parameters

##### storageKey

`string`

#### Returns

`string`

***

### parseInventoryCsv()

> **parseInventoryCsv**(`csvText`): `Record`\<`string`, `string`\>[]

Parses an inventory CSV import string safely using `csv-parse` (MIT).

#### Parameters

##### csvText

`string`

#### Returns

`Record`\<`string`, `string`\>[]

***

### readUnprocessedOutboxBatch()

> **readUnprocessedOutboxBatch**(`tx`, `consumerName`, `limit?`): `Promise`\<[`OutboxEventRow`](#outboxeventrow)[]\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### consumerName

`string`

##### limit?

`number` = `DEFAULT_OUTBOX_BATCH`

#### Returns

`Promise`\<[`OutboxEventRow`](#outboxeventrow)[]\>

***

### renderPairingQrSvg()

> **renderPairingQrSvg**(`pairingUrl`): `Promise`\<`string`\>

Renders an inline SVG QR code for phone photo pairing handoff via `qrcode` (MIT).
Restricts URLs strictly to `http:` / `https:` to prevent unsafe URI schemes in rendered QR codes.

#### Parameters

##### pairingUrl

`string`

#### Returns

`Promise`\<`string`\>

***

### transitionItemStatus()

> **transitionItemStatus**(`tx`, `transition`): `Promise`\<\{ `updated`: `true`; \} \| \{ `currentStatus`: [`ItemStatus`](../../shared/src.md#itemstatus) \| `null`; `updated`: `false`; \}\>

Single narrow domain transition seam for `inventory.items.status`.
Downstream domains (`listings`, `negotiation`) call this inside an active tenant tx.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### transition

[`ItemStatusTransition`](#itemstatustransition)

#### Returns

`Promise`\<\{ `updated`: `true`; \} \| \{ `currentStatus`: [`ItemStatus`](../../shared/src.md#itemstatus) \| `null`; `updated`: `false`; \}\>

***

### updateInventoryItem()

> **updateInventoryItem**(`tx`, `itemId`, `patch`): `Promise`\<[`InventoryItemRow`](#inventoryitemrow)\>

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### itemId

`string`

##### patch

[`UpdateItemPatch`](#updateitempatch)

#### Returns

`Promise`\<[`InventoryItemRow`](#inventoryitemrow)\>

***

### uploadItemPhoto()

> **uploadItemPhoto**(`tx`, `storage`, `params`): `Promise`\<[`ItemPhotoRow`](#itemphotorow)\>

Strips EXIF/GPS metadata server-side via Sharp, stores the sanitized image in `storage`,
and records metadata in `inventory.item_photos` under tenant RLS.

#### Parameters

##### tx

[`DbClient`](../../shared/src.md#dbclient)

##### storage

[`ImageStoragePort`](../../shared/src.md#imagestorageport)

##### params

###### altTag?

`string` \| `null`

###### itemId

`string`

###### rawBytes

`Buffer`

###### tenantId

`string`

#### Returns

`Promise`\<[`ItemPhotoRow`](#itemphotorow)\>

## References

### ChannelId

Re-exports [ChannelId](../../shared/src.md#channelid)

***

### detectSupportedImageMime

Re-exports [detectSupportedImageMime](../../shared/src.md#detectsupportedimagemime)

***

### inferImageMimeFromPath

Re-exports [inferImageMimeFromPath](../../shared/src.md#inferimagemimefrompath)

***

### InMemoryMediaStorage

Renames and re-exports [InMemoryImageStorage](../../shared/src.md#inmemoryimagestorage)

***

### ItemCategory

Re-exports [ItemCategory](../../shared/src.md#itemcategory)

***

### ItemStatus

Re-exports [ItemStatus](../../shared/src.md#itemstatus)

***

### LocalFilesystemMediaStorage

Renames and re-exports [LocalFilesystemImageStorage](../../shared/src.md#localfilesystemimagestorage)

***

### normalizeMasterPhoto

Re-exports [normalizeMasterPhoto](../../shared/src.md#normalizemasterphoto)

***

### S3MediaStorage

Renames and re-exports [S3ImageStorage](../../shared/src.md#s3imagestorage)

***

### stripImageMetadata

Re-exports [stripImageMetadata](../../shared/src.md#stripimagemetadata)
