# Function: newRunId()

> **newRunId**(`envRunId?`, `now?`): `string`

Returns `envRunId` (or `$RUN_ID`) when set; otherwise mints a sortable correlation ID
(`run-YYYYMMDDTHHMMSSZ-<8hex>`) for background ticks and CLI runs.

## Parameters

### envRunId?

`string`

### now?

`Date` = `...`

## Returns

`string`
