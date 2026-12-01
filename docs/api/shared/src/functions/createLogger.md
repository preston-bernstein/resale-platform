# Function: createLogger()

> **createLogger**(`service`, `options?`): `Logger`

Creates a canonical structured JSON logger with automatic secret redaction,
compatible with Loki/Alloy, OpenTelemetry, Datadog, Vector, and local `pino-pretty`.

## Parameters

### service

`string`

### options?

[`CreateLoggerOptions`](../interfaces/CreateLoggerOptions.md)

## Returns

`Logger`
