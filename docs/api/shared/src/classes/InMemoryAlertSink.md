# Class: InMemoryAlertSink

## Implements

- [`AlertSink`](../interfaces/AlertSink.md)

## Constructors

### Constructor

> **new InMemoryAlertSink**(): `InMemoryAlertSink`

#### Returns

`InMemoryAlertSink`

## Properties

### messages

> `readonly` **messages**: [`NtfyMessage`](../interfaces/NtfyMessage.md)[] = `[]`

## Methods

### send()

> **send**(`message`): `Promise`\<`void`\>

#### Parameters

##### message

[`NtfyMessage`](../interfaces/NtfyMessage.md)

#### Returns

`Promise`\<`void`\>

#### Implementation of

[`AlertSink`](../interfaces/AlertSink.md).[`send`](../interfaces/AlertSink.md#send)
