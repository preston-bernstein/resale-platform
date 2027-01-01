---
id: "0004"
status: accepted
tool: NocoDB
reason: Gives a spreadsheet and gallery UI without a custom admin front end.
sources:
  - https://github.com/nocodb/nocodb
recheck: 2027-06-01
---
# 0004: Adopt NocoDB as a Disposable UI

NocoDB keeps its own metadata in a separate database and reaches tenant data through a pinned role. You can replace it without a data migration.
