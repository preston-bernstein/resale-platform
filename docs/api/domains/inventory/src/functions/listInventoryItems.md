# Function: listInventoryItems()

> **listInventoryItems**(`tx`, `filter?`): `Promise`\<[`InventoryItemRow`](../interfaces/InventoryItemRow.md)[]\>

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

### filter?

#### category?

[`ItemCategory`](../../../../shared/src/type-aliases/ItemCategory.md)

#### limit?

`number`

#### search?

`string`

#### status?

[`ItemStatus`](../../../../shared/src/type-aliases/ItemStatus.md)

## Returns

`Promise`\<[`InventoryItemRow`](../interfaces/InventoryItemRow.md)[]\>
