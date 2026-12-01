# Function: renderPairingQrSvg()

> **renderPairingQrSvg**(`pairingUrl`): `Promise`\<`string`\>

Renders an inline SVG QR code for phone photo pairing handoff via `qrcode` (MIT).
Restricts URLs strictly to `http:` / `https:` to prevent unsafe URI schemes in rendered QR codes.

## Parameters

### pairingUrl

`string`

## Returns

`Promise`\<`string`\>
