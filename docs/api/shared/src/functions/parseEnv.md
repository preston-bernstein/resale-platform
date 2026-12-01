# Function: parseEnv()

> **parseEnv**\<`TSchema`\>(`schema`, `env?`): `output`\<`TSchema`\>

Validates environment variables declaratively using a Zod schema.

## Type Parameters

### TSchema

`TSchema` *extends* `ZodTypeAny`\<`unknown`, `unknown`, `$ZodTypeInternals`\<`unknown`, `unknown`\>\>

## Parameters

### schema

`TSchema`

### env?

`ProcessEnv` = `process.env`

## Returns

`output`\<`TSchema`\>
