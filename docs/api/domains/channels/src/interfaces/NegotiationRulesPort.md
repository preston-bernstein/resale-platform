# Interface: NegotiationRulesPort

## Methods

### pushNativeRules()

> **pushNativeRules**(`accessToken`, `externalListingId`, `rules`): `Promise`\<\{ `applied`: `boolean`; `reason?`: `string`; \}\>

#### Parameters

##### accessToken

`string`

##### externalListingId

`string`

##### rules

###### autoAcceptCents

`number` \| `null`

###### autoDeclineCents

`number` \| `null`

###### offersEnabled

`boolean`

#### Returns

`Promise`\<\{ `applied`: `boolean`; `reason?`: `string`; \}\>
