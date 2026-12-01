# Function: buildPinoOptions()

> **buildPinoOptions**(`service`, `options?`): `LoggerOptions`

Builds canonical structured JSON Pino options (`schema_version`, ISO-8601 `ts`, string `level`,
`service`, guaranteed `event`, `err_type`, and automatic secret + URL-query redaction).

## Parameters

### service

`string`

### options?

[`CreateLoggerOptions`](../interfaces/CreateLoggerOptions.md)

## Returns

`LoggerOptions`
