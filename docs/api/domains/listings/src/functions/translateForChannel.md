# Function: translateForChannel()

> **translateForChannel**(`params`): [`ChannelDraft`](../interfaces/ChannelDraft.md)

Pure deterministic translation from canonical inventory item + satellite details
into a channel-ready listing draft. Explicitly excludes private `item.notes`.

## Parameters

### params

[`TranslateChannelInput`](../interfaces/TranslateChannelInput.md)

## Returns

[`ChannelDraft`](../interfaces/ChannelDraft.md)
