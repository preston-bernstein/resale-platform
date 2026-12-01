# Function: optionalEnv()

> **optionalEnv**\<`TSchema`\>(`schema`): `ZodPreprocess`\<`ZodOptional`\<`TSchema`\>, `unknown`\>

Normalizes blank/whitespace-only optional environment variables (e.g. Docker Compose `${VAR:-}`)
to `undefined` before applying the inner schema.

## Type Parameters

### TSchema

`TSchema` *extends* `ZodTypeAny`\<`unknown`, `unknown`, `$ZodTypeInternals`\<`unknown`, `unknown`\>\>

## Parameters

### schema

`TSchema`

## Returns

`ZodPreprocess`\<`ZodOptional`\<`TSchema`\>, `unknown`\>
