# Function: reapExpiredLeases()

> **reapExpiredLeases**(`tx`): `Promise`\<`number`\>

Reaps crashed `running` jobs whose `locked_until` visibility lease has expired
using ordered `FOR UPDATE SKIP LOCKED` to avoid lock contention/deadlocks across workers.

## Parameters

### tx

[`DbClient`](../../../../shared/src/interfaces/DbClient.md)

## Returns

`Promise`\<`number`\>
