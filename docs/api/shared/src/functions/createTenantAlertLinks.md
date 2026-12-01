# Function: createTenantAlertLinks()

> **createTenantAlertLinks**(`config`, `tenantId`): [`AlertLinkBuilder`](../interfaces/AlertLinkBuilder.md)

Creates a tenant-scoped deep-link and signed quick-action button builder for ntfy alerts.
Signed tokens travel in the JSON POST body (never in URLs or proxy access logs).

## Parameters

### config

[`AlertLinkConfig`](../interfaces/AlertLinkConfig.md)

### tenantId

`string`

## Returns

[`AlertLinkBuilder`](../interfaces/AlertLinkBuilder.md)
