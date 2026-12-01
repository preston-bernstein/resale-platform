# Function: createOAuth2RefreshFn()

> **createOAuth2RefreshFn**(`config`): [`RefreshTokenFn`](../type-aliases/RefreshTokenFn.md)

Product-agnostic RFC 6749 OAuth 2.0 refresh-token grant helper backed by `oauth4webapi` (MIT).

## Parameters

### config

#### authMethod?

`"post"` \| `"none"` \| `"basic"`

#### clientId

`string`

#### clientSecret?

`string`

#### fetchImpl?

(`input`, `init?`) => `Promise`\<`Response`\>

#### issuer

`string`

#### timeoutMs?

`number`

#### tokenEndpoint

`string`

## Returns

[`RefreshTokenFn`](../type-aliases/RefreshTokenFn.md)
