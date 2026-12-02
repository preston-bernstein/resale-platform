# Function: createExternalWebhookAdapter()

> **createExternalWebhookAdapter**(`config`): [`ChannelAdapter`](../interfaces/ChannelAdapter.md)

Standards-based HMAC-SHA256 signed outbound webhook adapter implementing `ChannelAdapter`.
Enables operators to integrate official partner bridges, ERP hooks, or workflow engines (n8n).

## Parameters

### config

[`ExternalWebhookAdapterConfig`](../interfaces/ExternalWebhookAdapterConfig.md)

## Returns

[`ChannelAdapter`](../interfaces/ChannelAdapter.md)
