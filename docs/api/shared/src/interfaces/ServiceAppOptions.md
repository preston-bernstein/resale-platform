# Interface: ServiceAppOptions

## Properties

### bodyLimitBytes

> **bodyLimitBytes**: `number`

***

### enableMetrics?

> `optional` **enableMetrics?**: `boolean`

Exposes Prometheus `/metrics` (via `@prometheus-io/client`). Defaults to `false` for public ingress safety.

***

### enableOpenApi?

> `optional` **enableOpenApi?**: `boolean`

Exposes auto-generated OpenAPI 3.1 JSON at `/openapi.json` (via `@fastify/swagger` + Zod).

***

### logDestination?

> `optional` **logDestination?**: `DestinationStream`

Optional custom Pino destination stream for logs (e.g., OTel/file/test sink).

***

### loggerEnabled?

> `optional` **loggerEnabled?**: `boolean`

***

### logLevel?

> `optional` **logLevel?**: `string`

***

### metricsPrefix?

> `optional` **metricsPrefix?**: `string`

Metric name prefix (defaults to `'service'`).

***

### openApiContact?

> `optional` **openApiContact?**: `object`

OpenAPI contact metadata.

#### email?

> `optional` **email?**: `string`

#### name

> **name**: `string`

#### url?

> `optional` **url?**: `string`

***

### openApiDescription?

> `optional` **openApiDescription?**: `string`

OpenAPI document description.

***

### openApiTags?

> `optional` **openApiTags?**: `object`[]

OpenAPI top-level tag definitions.

#### description?

> `optional` **description?**: `string`

#### name

> **name**: `string`

***

### openApiTitle?

> `optional` **openApiTitle?**: `string`

OpenAPI document title (defaults to `options.service`).

***

### prettyLogs?

> `optional` **prettyLogs?**: `boolean`

***

### rateLimit?

> `optional` **rateLimit?**: `RateLimitPluginOptions`

***

### readinessCheck?

> `optional` **readinessCheck?**: () => `Promise`\<`void`\>

Optional dependency readiness probe powering `GET /readyz` (`200` healthy / `503` degraded).

#### Returns

`Promise`\<`void`\>

***

### redactRequestUrl?

> `optional` **redactRequestUrl?**: (`url`) => `string`

Optional URL redactor for canonical request logs (e.g., masking secret webhook path tokens).

#### Parameters

##### url

`string`

#### Returns

`string`

***

### registerMetrics?

> `optional` **registerMetrics?**: (`registry`) => `void`

Optional callback to register domain-specific Prometheus collectors on the shared `/metrics` registry.

#### Parameters

##### registry

`Registry`

#### Returns

`void`

***

### service

> **service**: `string`

***

### trustProxy?

> `optional` **trustProxy?**: `string` \| `boolean` \| `string`[]
