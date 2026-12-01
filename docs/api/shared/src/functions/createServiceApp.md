# Function: createServiceApp()

> **createServiceApp**(`options`): `Promise`\<`FastifyInstance`\<`Server`\<*typeof* `IncomingMessage`, *typeof* `ServerResponse`\>, `IncomingMessage`, `ServerResponse`\<`IncomingMessage`\>, `FastifyBaseLogger`, `ZodTypeProvider`\>\>

Builds a standardized Fastify HTTP service with canonical JSON Pino logging, W3C `traceparent`
& `x-request-id` tracing, Helmet, Sensible, Zod validation, DomainError mapping, `/healthz`, & `/readyz`.

## Parameters

### options

[`ServiceAppOptions`](../interfaces/ServiceAppOptions.md)

## Returns

`Promise`\<`FastifyInstance`\<`Server`\<*typeof* `IncomingMessage`, *typeof* `ServerResponse`\>, `IncomingMessage`, `ServerResponse`\<`IncomingMessage`\>, `FastifyBaseLogger`, `ZodTypeProvider`\>\>
