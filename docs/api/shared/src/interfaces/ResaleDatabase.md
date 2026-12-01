# Interface: ResaleDatabase

Type-safe Kysely schema map for core cross-domain PostgreSQL tables.
Enables compile-time checked SQL queries via `kysely` (MIT) with zero ORM lock-in.

## Properties

### core.tenants

> **core.tenants**: `object`

#### created\_at

> **created\_at**: `Generated`\<`Date`\>

#### display\_name

> **display\_name**: `string`

#### email

> **email**: `string`

#### id

> **id**: `Generated`\<`string`\>

#### slug

> **slug**: `string`

#### updated\_at

> **updated\_at**: `Generated`\<`Date`\>

***

### inventory.items

> **inventory.items**: `object`

#### auto\_accept\_price\_cents

> **auto\_accept\_price\_cents**: `number` \| `null`

#### category

> **category**: [`ItemCategory`](../type-aliases/ItemCategory.md)

#### description

> **description**: `string` \| `null`

#### floor\_price\_cents

> **floor\_price\_cents**: `number` \| `null`

#### id

> **id**: `Generated`\<`string`\>

#### listing\_price\_cents

> **listing\_price\_cents**: `number` \| `null`

#### sale\_date

> **sale\_date**: `string` \| `null`

#### sale\_platform

> **sale\_platform**: [`ChannelId`](../type-aliases/ChannelId.md) \| `null`

#### sale\_price\_cents

> **sale\_price\_cents**: `number` \| `null`

#### status

> **status**: `Generated`\<[`ItemStatus`](../type-aliases/ItemStatus.md)\>

#### tenant\_id

> **tenant\_id**: `Generated`\<`string`\>

#### title

> **title**: `string`

***

### listings.channel\_listings

> **listings.channel\_listings**: `object`

#### channel

> **channel**: [`ChannelId`](../type-aliases/ChannelId.md)

#### execution\_mode

> **execution\_mode**: [`ExecutionMode`](../type-aliases/ExecutionMode.md)

#### external\_listing\_id

> **external\_listing\_id**: `string` \| `null`

#### external\_url

> **external\_url**: `string` \| `null`

#### id

> **id**: `Generated`\<`string`\>

#### item\_id

> **item\_id**: `string`

#### status

> **status**: `string`

#### tenant\_id

> **tenant\_id**: `Generated`\<`string`\>
