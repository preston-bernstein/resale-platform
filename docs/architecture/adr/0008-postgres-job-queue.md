---
id: "0008"
status: accepted
tool: Sync queue, leases and retries on PostgreSQL
reason: Jobs must be enqueued in the same transaction as the sale that causes them, on one host with no extra service.
custom_reason: The queue, leases and saga steps share a transaction with domain tables and carry resale rules such as delist priority.
alternative: Temporal, Restate, pg-boss, Graphile Worker
sources:
  - https://github.com/temporalio/temporal
  - https://github.com/restatedev/restate
  - https://github.com/timgit/pg-boss
  - https://github.com/graphile/worker
recheck: 2027-06-01
---
# 0008: Keep the Hand-Written Retries, Leases and Saga State

The sync queue, its leases, the offer-accept saga and the channel circuit breaker are code in this repository. [Record 0013](./0013-postgres-sync-queue-vs-external-broker.md) covers the queue against a message broker. This record covers it against durable execution tools.

Temporal and Restate each add a separate server to run, back up and upgrade. Temporal, pg-boss and Graphile Worker use the MIT license. Restate uses the Business Source License 1.1, which is not an open-source license. A job would no longer commit in the same PostgreSQL transaction as the inventory change. pg-boss and Graphile Worker are job queues on PostgreSQL and are closer fits for the queue part. Nobody has trialed any of the four here.

Revisit this if a workflow has to wait across days or more than one host runs the worker.
