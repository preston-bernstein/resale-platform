# Function: exchangeOAuth2AuthorizationCode()

> **exchangeOAuth2AuthorizationCode**(`config`): `Promise`\<[`OAuth2TokenResponse`](../interfaces/OAuth2TokenResponse.md)\>

Product-agnostic RFC 6749 OAuth 2.0 authorization-code + PKCE token exchange.
Accepts non-URI `redirect_uri` values (such as eBay RuName strings).

## Parameters

### config

[`OAuth2CodeExchangeConfig`](../interfaces/OAuth2CodeExchangeConfig.md)

## Returns

`Promise`\<[`OAuth2TokenResponse`](../interfaces/OAuth2TokenResponse.md)\>
