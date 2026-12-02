# Function: exportInventoryCsv()

> **exportInventoryCsv**(`tx`, `options`): `Promise`\<\{ `csv`: `string`; `filename`: `string`; `rowCount`: `number`; \}\>

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### options

#### format

[`CsvExportFormat`](../type-aliases/CsvExportFormat.md)

#### status?

[`ItemStatus`](../../../../shared/src/type-aliases/ItemStatus.md) \| `"all"`

## Returns

`Promise`\<\{ `csv`: `string`; `filename`: `string`; `rowCount`: `number`; \}\>
