# Function: registerGracefulShutdown()

> **registerGracefulShutdown**(`onShutdown`, `delayMs?`): `CloseWithGraceReturn`

## Parameters

### onShutdown

(`signal?`, `err?`) => `Promise`\<`void`\>

### delayMs?

`number` = `DEFAULT_SHUTDOWN_DELAY_MS`

## Returns

`CloseWithGraceReturn`
