# Function: createServiceApp()

> **createServiceApp**(`options`): `Promise`\<`FastifyInstance`\<`Server`\<*typeof* `IncomingMessage`, *typeof* `ServerResponse`\>, `IncomingMessage`, `ServerResponse`\<`IncomingMessage`\>, `FastifyBaseLogger`, `ZodTypeProvider`\>\>

Builds a standardized Fastify HTTP service with Pino logging, Helmet, Sensible,
Zod type-provider validation, DomainError auto-mapping, request-id tracing, `/healthz`, & `/readyz`.

## Parameters

### options

[`ServiceAppOptions`](../interfaces/ServiceAppOptions.md)

## Returns

`Promise`\<`FastifyInstance`\<`Server`\<*typeof* `IncomingMessage`, *typeof* `ServerResponse`\>, `IncomingMessage`, `ServerResponse`\<`IncomingMessage`\>, `FastifyBaseLogger`, `ZodTypeProvider`\>\>
