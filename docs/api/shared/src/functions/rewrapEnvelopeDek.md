# Function: rewrapEnvelopeDek()

> **rewrapEnvelopeDek**(`keyRing`, `aadScope`, `envelope`): [`EnvelopeCiphertext`](../interfaces/EnvelopeCiphertext.md)

Zero-downtime KEK rotation: re-wraps DEK to `keyRing.currentVersion` without touching payload.

## Parameters

### keyRing

[`KeyRing`](../interfaces/KeyRing.md)

### aadScope

`string`

### envelope

[`EnvelopeCiphertext`](../interfaces/EnvelopeCiphertext.md)

## Returns

[`EnvelopeCiphertext`](../interfaces/EnvelopeCiphertext.md)
