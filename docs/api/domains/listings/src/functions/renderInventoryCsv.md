# Function: renderInventoryCsv()

> **renderInventoryCsv**(`items`, `format`): `object`

Renders tenant inventory into a sanitized CSV pack with OWASP formula neutralization.

## Parameters

### items

readonly [`ExportableInventoryItem`](../interfaces/ExportableInventoryItem.md)[]

### format

[`CsvExportFormat`](../type-aliases/CsvExportFormat.md)

## Returns

`object`

### csv

> **csv**: `string`

### filename

> **filename**: `string`

### rowCount

> **rowCount**: `number`
