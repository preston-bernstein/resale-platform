# Function: stripImageMetadata()

> **stripImageMetadata**(`buf`, `mimeType`): `Promise`\<`Buffer`\<`ArrayBufferLike`\>\>

Server-side metadata stripper powered by Sharp (libvips) + `file-type`.
Enforces byte & pixel caps, validates magic bytes & real pixel decoding, auto-orients,
and strips EXIF/GPS/XMP/ICC/IPTC.

## Parameters

### buf

`Buffer`

### mimeType

[`SupportedImageMime`](../type-aliases/SupportedImageMime.md)

## Returns

`Promise`\<`Buffer`\<`ArrayBufferLike`\>\>
