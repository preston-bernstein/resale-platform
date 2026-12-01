# Function: encryptEnvelope()

> **encryptEnvelope**(`keyRing`, `aadScope`, `payload`): [`EnvelopeCiphertext`](../interfaces/EnvelopeCiphertext.md)

Domain-agnostic Envelope Encryption (AES-256-GCM + fresh 256-bit DEK wrapped by KEK).
Binds both ciphertext and wrapped DEK cryptographically to `aadScope` via AEAD AAD.

## Parameters

### keyRing

[`KeyRing`](../interfaces/KeyRing.md)

### aadScope

`string`

### payload

`unknown`

## Returns

[`EnvelopeCiphertext`](../interfaces/EnvelopeCiphertext.md)
