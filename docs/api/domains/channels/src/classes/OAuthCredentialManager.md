# Class: OAuthCredentialManager

4-Tier Multi-Tenant OAuth2 Token Manager (singleflight + 80% refresh-ahead + CAS + AEAD envelope).

## Constructors

### Constructor

> **new OAuthCredentialManager**(`pool`, `keyRing`, `alertSink?`, `channelUrlBuilder?`): `OAuthCredentialManager`

#### Parameters

##### pool

[`DbPool`](../../../../shared/src/interfaces/DbPool.md)

##### keyRing

[`KeyRing`](../../../../shared/src/interfaces/KeyRing.md)

##### alertSink?

[`AlertSink`](../../../../shared/src/interfaces/AlertSink.md)

##### channelUrlBuilder?

(`channel`) => `string`

#### Returns

`OAuthCredentialManager`

## Methods

### getValidAccessToken()

> **getValidAccessToken**(`params`): `Promise`\<`string`\>

#### Parameters

##### params

###### channel

[`ChannelId`](../../../../shared/src/type-aliases/ChannelId.md)

###### connectionId

`string`

###### refreshAheadSeconds?

`number`

###### refreshFn?

[`RefreshTokenFn`](../../../../shared/src/type-aliases/RefreshTokenFn.md)

###### tenantId

`string`

#### Returns

`Promise`\<`string`\>

***

### rotateTenantDeks()

> **rotateTenantDeks**(`tenantId`): `Promise`\<`number`\>

#### Parameters

##### tenantId

`string`

#### Returns

`Promise`\<`number`\>

***

### storeCredentials()

> **storeCredentials**(`params`): `Promise`\<`void`\>

#### Parameters

##### params

###### accessExpiresAt?

`Date` \| `null`

###### authScheme

`"oauth2"` \| `"oauth2_pkce"` \| `"oauth1a"` \| `"pat"` \| `"session_cookie"`

###### connectionId

`string`

###### payload

[`OAuthTokenPayload`](../interfaces/OAuthTokenPayload.md)

###### tenantId

`string`

#### Returns

`Promise`\<`void`\>
