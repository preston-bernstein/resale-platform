---
id: "0005"
status: accepted
tool: Fastify
reason: A maintained HTTP server with schema validation and OpenAPI output, so none of that is hand-written.
sources:
  - https://github.com/fastify/fastify
recheck: 2027-06-01
---
# 0005: Adopt Fastify for the HTTP APIs

The operator API and the webhook ingress both run on Fastify with Zod schemas.
