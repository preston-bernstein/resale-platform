# Function: parseSaleNotificationEmail()

> **parseSaleNotificationEmail**(`input`): [`ParsedSaleNotification`](../interfaces/ParsedSaleNotification.md) \| `null`

Pure deterministic parser for user-owned marketplace sale notification emails.
Returns `null` for non-sale messages or unrecognized/spoofed sender domains.

## Parameters

### input

[`SaleNotificationEmailInput`](../interfaces/SaleNotificationEmailInput.md)

## Returns

[`ParsedSaleNotification`](../interfaces/ParsedSaleNotification.md) \| `null`
