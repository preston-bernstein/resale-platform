# Function: detectSupportedImageMime()

> **detectSupportedImageMime**(`buf`): `Promise`\<[`SupportedImageMime`](../type-aliases/SupportedImageMime.md) \| `null`\>

Inspects true binary magic bytes via `file-type` (MIT) instead of trusting file extensions.

## Parameters

### buf

`Buffer`

## Returns

`Promise`\<[`SupportedImageMime`](../type-aliases/SupportedImageMime.md) \| `null`\>
