# Function: createLogger()

> **createLogger**(`service`, `options?`): `Logger`

Creates a Pino structured JSON logger with automatic secret redaction
(and optional `pino-pretty` transport during local development).

## Parameters

### service

`string`

### options?

#### enabled?

`boolean`

#### level?

`string`

#### pretty?

`boolean`

## Returns

`Logger`
