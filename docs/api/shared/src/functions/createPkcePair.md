# Function: createPkcePair()

> **createPkcePair**(): `Promise`\<\{ `codeChallenge`: `string`; `codeVerifier`: `string`; \}\>

Generates an RFC 7636 S256 OAuth 2.0 PKCE code_verifier / code_challenge pair
using `oauth4webapi` (MIT).

## Returns

`Promise`\<\{ `codeChallenge`: `string`; `codeVerifier`: `string`; \}\>
