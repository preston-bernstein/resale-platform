# Changelog

All notable changes to **Resale Platform** are documented in this file. Releases are managed via [release-please](.github/release-please-config.json) using Conventional Commits.

## [1.5.0](https://github.com/preston-bernstein/resale-platform/compare/resale-platform-v1.4.0...resale-platform-v1.5.0) (2027-01-02)


### Features

* **channels:** keep a history of every account action ([#201](https://github.com/preston-bernstein/resale-platform/issues/201)) ([c5a1b83](https://github.com/preston-bernstein/resale-platform/commit/c5a1b83988252ed35ae62501c5413b5b0bd0e8c2))
* **channels:** run account sign-in and sign-up in the background ([#202](https://github.com/preston-bernstein/resale-platform/issues/202)) ([b50aa85](https://github.com/preston-bernstein/resale-platform/commit/b50aa85e957eda71fd49a55fe9eec3945aa30e0b))
* **repo:** add the account api, state icons and dialog pieces ([#197](https://github.com/preston-bernstein/resale-platform/issues/197)) ([b741a7a](https://github.com/preston-bernstein/resale-platform/commit/b741a7a5e9c0e6d4a4e9e570dddae9eab7ef95f1))


### Bug Fixes

* **channels:** send a profile name to the browser service ([#204](https://github.com/preston-bernstein/resale-platform/issues/204)) ([86226cb](https://github.com/preston-bernstein/resale-platform/commit/86226cbd60e95c90e2e698045816a85983ba7f1c))
* **deps:** close the glob and minimatch alerts ([#200](https://github.com/preston-bernstein/resale-platform/issues/200)) ([288c40a](https://github.com/preston-bernstein/resale-platform/commit/288c40acdd74f6bbde57a1912bfe3ec2fea0ba6d))

## [1.4.0](https://github.com/preston-bernstein/resale-platform/compare/resale-platform-v1.3.3...resale-platform-v1.4.0) (2027-01-01)


### Features

* **channels:** send item photos with ebay listings ([#180](https://github.com/preston-bernstein/resale-platform/issues/180)) ([6cce0ba](https://github.com/preston-bernstein/resale-platform/commit/6cce0ba234907ec0784be873bd465fd922e43fae))
* **docker:** run postgresql 17 and back up with our own image ([#181](https://github.com/preston-bernstein/resale-platform/issues/181)) ([2959f54](https://github.com/preston-bernstein/resale-platform/commit/2959f54fe031c38c53c35aa4ca1f0b1463fa8146))
* **inventory:** crop, rotate, restore and delete item photos ([#178](https://github.com/preston-bernstein/resale-platform/issues/178)) ([c66709b](https://github.com/preston-bernstein/resale-platform/commit/c66709b43feeaed6858be198f9ddb8fa9a6eccd0))
* **repo:** add a capture screen for many photos per item ([#176](https://github.com/preston-bernstein/resale-platform/issues/176)) ([6fed95a](https://github.com/preston-bernstein/resale-platform/commit/6fed95ab40260be062da293a8a795af7828da4b2))
* **repo:** add a photo editor to the item page ([#183](https://github.com/preston-bernstein/resale-platform/issues/183)) ([46ec434](https://github.com/preston-bernstein/resale-platform/commit/46ec434d6a0697742bcbc9fb363df04b4e366456))
* **repo:** build screens only from shadcn components ([#185](https://github.com/preston-bernstein/resale-platform/issues/185)) ([d23c072](https://github.com/preston-bernstein/resale-platform/commit/d23c072a857550bb6f3f0733747cdcb193c7efae))


### Bug Fixes

* **deps:** close two minimatch alerts and take gates 1.4.16 ([#179](https://github.com/preston-bernstein/resale-platform/issues/179)) ([8be8d64](https://github.com/preston-bernstein/resale-platform/commit/8be8d64112dd7aa883684824cbcbb5c5fe5cae10))
* **repo:** meet the remaining stack pack rules ([#184](https://github.com/preston-bernstein/resale-platform/issues/184)) ([e598fb0](https://github.com/preston-bernstein/resale-platform/commit/e598fb06b234ccc07e6031869992d7fade2ca616))

## [1.3.3](https://github.com/preston-bernstein/resale-platform/compare/resale-platform-v1.3.2...resale-platform-v1.3.3) (2026-12-31)


### Bug Fixes

* **shared:** redact a short lowercase token after a bare scheme ([#171](https://github.com/preston-bernstein/resale-platform/issues/171)) ([fd87e80](https://github.com/preston-bernstein/resale-platform/commit/fd87e809dd0cbd6b944a641d0eaf379e93120650))
* **shared:** validate database rows at the query boundary ([#173](https://github.com/preston-bernstein/resale-platform/issues/173)) ([9197ae8](https://github.com/preston-bernstein/resale-platform/commit/9197ae8a9b3040f238b64ef4bf5513b1934da066))

## [1.3.2](https://github.com/preston-bernstein/resale-platform/compare/resale-platform-v1.3.1...resale-platform-v1.3.2) (2026-12-31)


### Bug Fixes

* **channels:** validate external data instead of casting it ([#169](https://github.com/preston-bernstein/resale-platform/issues/169)) ([9891751](https://github.com/preston-bernstein/resale-platform/commit/9891751c76a4f5a2de354f434d3dbede9882b06d))
* **deps:** patch dev tool alerts and test on postgresql 17 ([#156](https://github.com/preston-bernstein/resale-platform/issues/156)) ([5a28842](https://github.com/preston-bernstein/resale-platform/commit/5a2884256223c762a49793351dd6956aa8531d1a))
* **shared:** keep plain words after a scheme name in redaction ([#154](https://github.com/preston-bernstein/resale-platform/issues/154)) ([f450ffd](https://github.com/preston-bernstein/resale-platform/commit/f450ffdaa3e7e0549d6d2b87ed176f361fe04296))
* **worker:** log idle ticks and failed alert sends ([#160](https://github.com/preston-bernstein/resale-platform/issues/160)) ([57f320f](https://github.com/preston-bernstein/resale-platform/commit/57f320ffb2d2fc968c6668b5cc441bf99d2756a4))

## [1.3.1](https://github.com/preston-bernstein/resale-platform/compare/resale-platform-v1.3.0...resale-platform-v1.3.1) (2026-12-31)


### Bug Fixes

* **docker:** name the web base image registry ([#150](https://github.com/preston-bernstein/resale-platform/issues/150)) ([bc69022](https://github.com/preston-bernstein/resale-platform/commit/bc690224f32650b1b78b20817a90a473e9b5d620))
* **shared:** redact marketplace tokens and meet the infra packs ([#145](https://github.com/preston-bernstein/resale-platform/issues/145)) ([bb1a315](https://github.com/preston-bernstein/resale-platform/commit/bb1a315af146b958b78607c6b8f5b54d39446cc1))

## [1.3.0](https://github.com/preston-bernstein/resale-platform/compare/resale-platform-v1.2.0...resale-platform-v1.3.0) (2026-12-25)


### Features

* **channels:** sidecar-backed automated connectors for four marketplaces ([#103](https://github.com/preston-bernstein/resale-platform/issues/103)) ([4c60a05](https://github.com/preston-bernstein/resale-platform/commit/4c60a05c65e33e5ae3dc5c0c057cb4dceba742e0))
* **webhook-ingress:** add docker/slo.yaml and an internal metrics port ([#93](https://github.com/preston-bernstein/resale-platform/issues/93)) ([70b776f](https://github.com/preston-bernstein/resale-platform/commit/70b776fc3e84cb907528b609312a53ad78490d6f))


### Bug Fixes

* **channels:** stop reading recaptcha script text as a challenge ([#104](https://github.com/preston-bernstein/resale-platform/issues/104)) ([d0d0080](https://github.com/preston-bernstein/resale-platform/commit/d0d0080c6c2d9ee9d704b87688dbc2806940aa51))
* **ci:** pick the gitleaks build by architecture ([#98](https://github.com/preston-bernstein/resale-platform/issues/98)) ([42692e1](https://github.com/preston-bernstein/resale-platform/commit/42692e1bd75d69692dc9c091f5ea3176813df1a6))
* **docker:** drop the syntax pin from the web image build ([#101](https://github.com/preston-bernstein/resale-platform/issues/101)) ([86618dd](https://github.com/preston-bernstein/resale-platform/commit/86618dd6cfefc0b8425d423982d94f3dac7c61cc))
* **docker:** patch brotli-libs in the web image ([#102](https://github.com/preston-bernstein/resale-platform/issues/102)) ([67ea3f6](https://github.com/preston-bernstein/resale-platform/commit/67ea3f679c641a038a1ffb9a78b5a14cd8d7d000))

## [1.2.0](https://github.com/preston-bernstein/resale-platform/compare/resale-platform-v1.1.0...resale-platform-v1.2.0) (2026-12-09)


### Features

* **channels:** add email sale sync, csv exports, and signed webhook connector port ([#62](https://github.com/preston-bernstein/resale-platform/issues/62)) ([57c3b8b](https://github.com/preston-bernstein/resale-platform/commit/57c3b8b262677c9f3e360071805236943e417750))
* **channels:** add tier-1 pat, byo oauth pkce, callback, and connection test ([#60](https://github.com/preston-bernstein/resale-platform/issues/60)) ([8ec7fce](https://github.com/preston-bernstein/resale-platform/commit/8ec7fce87935ad715b198e6b7ca7765900421431))
* **repo:** add one-command local bootstrap script up:local ([#59](https://github.com/preston-bernstein/resale-platform/issues/59)) ([dbc6208](https://github.com/preston-bernstein/resale-platform/commit/dbc6208694fb50c798809e6d83a113862781ca30))


### Bug Fixes

* production secret, eBay webhook env, readyz master key, restore smoke ([#70](https://github.com/preston-bernstein/resale-platform/issues/70)) ([47555b3](https://github.com/preston-bernstein/resale-platform/commit/47555b331dc87d296f7c03a99c901aaa2226b9be))

## [1.1.0](https://github.com/preston-bernstein/resale-platform/releases/tag/resale-platform-v1.1.0) (2026-12-02)


### Features

* **repo:** add companion operator pwa, reverse proxy configs, and nocodb guide ([#39](https://github.com/preston-bernstein/resale-platform/issues/39)) ([e3ec48f](https://github.com/preston-bernstein/resale-platform/commit/e3ec48f3f5fdc60d599e361c45fec73b6f6d8b19))
* **repo:** initial release of resale platform ([be5593f](https://github.com/preston-bernstein/resale-platform/commit/be5593fd7c0e6bd46073540ac358c565c8c4d796))
* **shared:** emit canonical json logs, w3c traceparent, and domain metrics ([#11](https://github.com/preston-bernstein/resale-platform/issues/11)) ([28be8fd](https://github.com/preston-bernstein/resale-platform/commit/28be8fddfb1e10539f098aa30cb60c79f456a81a))
* **worker:** expand operator api routes and wire live webhook and outbox consumers ([#38](https://github.com/preston-bernstein/resale-platform/issues/38)) ([f2edea7](https://github.com/preston-bernstein/resale-platform/commit/f2edea703aaa6732db30e8f6e29aa9f5d628cb19))
* **worker:** wire external ntfy, signed 1-tap actions, and test notifications ([#37](https://github.com/preston-bernstein/resale-platform/issues/37)) ([9388aaf](https://github.com/preston-bernstein/resale-platform/commit/9388aaf0da77a3775924a694cb79dfb4c9ed155e))


### Bug Fixes

* **channels:** harden webhook verification, adapter parsing, oauth refresh, and pacing guards ([#27](https://github.com/preston-bernstein/resale-platform/issues/27)) ([53a54d7](https://github.com/preston-bernstein/resale-platform/commit/53a54d7d36b91058fa3be595461c1e11b10af6b7))
* **inventory:** harden csv export, catalog lookups, qr urls, transitions, and legacy migrator ([#24](https://github.com/preston-bernstein/resale-platform/issues/24)) ([0069704](https://github.com/preston-bernstein/resale-platform/commit/006970471bb1554780e8873bb8cc269475bfd9cc))
* **listings:** harden translator, drift, sale conflicts, manual tasks, and sync queue ([#25](https://github.com/preston-bernstein/resale-platform/issues/25)) ([d0359f3](https://github.com/preston-bernstein/resale-platform/commit/d0359f3bb4b916a2762a603ed7e33d4d6d395ec5))
* **negotiation:** enforce counter floor invariant, proactive guards, and input validation ([#26](https://github.com/preston-bernstein/resale-platform/issues/26)) ([9b1f0e4](https://github.com/preston-bernstein/resale-platform/commit/9b1f0e422000c43fe72abb2ab27c9da66f93d682))
* **repo:** exclude standalone web workspace from arch diagram generator ([#47](https://github.com/preston-bernstein/resale-platform/issues/47)) ([540c2b6](https://github.com/preston-bernstein/resale-platform/commit/540c2b6aa8aa517d2ec00d1c780677dffe46b7ea))
* **repo:** unblock release-please, eslint 10, vite 8, and postgres 18 upgrades ([#52](https://github.com/preston-bernstein/resale-platform/issues/52)) ([0cd030f](https://github.com/preston-bernstein/resale-platform/commit/0cd030f3939e54b821e1cdead8a3ec45de5f3394))
* **shared:** harden db pool, migrate, singleflight, money, crypto, and image edge cases ([#23](https://github.com/preston-bernstein/resale-platform/issues/23)) ([a4bc830](https://github.com/preston-bernstein/resale-platform/commit/a4bc830d61b8a16657352e104da0a0d76579cf63))
* **shared:** resolve codeql alerts, redact url creds, and harden http/env seams ([#29](https://github.com/preston-bernstein/resale-platform/issues/29)) ([4a01628](https://github.com/preston-bernstein/resale-platform/commit/4a0162846db37146c0cf1fa83799347153697b3f))
* **worker:** bound ebay key cache with ttl, isolate reschedule errors, and harden doctor ([#28](https://github.com/preston-bernstein/resale-platform/issues/28)) ([368f7f1](https://github.com/preston-bernstein/resale-platform/commit/368f7f1c0ebd4fdb35b9b7cf059a8a1392d5515a))

## [1.0.0] - 2026-12-01

### Added

- **Inventory Domain (`domains/inventory/`):** Multi-tenant PostgreSQL 16+ schema (`core` + `inventory`) with `FORCE RLS`, 6 category satellites, EXIF-stripped image storage, intake helpers, legacy SQLite migrator, and disposable NocoDB UI skin.
- **Listings Domain (`domains/listings/`):** Category/fee-parity translation, `SKIP LOCKED` priority queue with visibility leases, atomic 1-of-1 delist fan-out + `sale_conflicts` guard, hybrid drift reconciliation, and assisted `manual_tasks` + **ntfy** alerts.
- **Negotiation Domain (`domains/negotiation/`):** 4-level service-native delegation ladder, deterministic 4-band policy engine, 1-of-1 `reservations` mutex, versioned `threads` (OCC) + immutable `offer_events`, and Saga Pivot + compensation.
- **Channels Domain (`domains/channels/`):** Hexagonal ACL adapters across Tier 1/2/Local marketplaces, 4-tier OAuth2 refresh defense + AEAD envelope encryption, isolated `webhook_ingestor`, explicit consent gates, persistent pacing, and circuit breakers.
- **Runtime, Architecture & Quality Harness:** Fastify operator API (`apps/worker`), isolated `apps/webhook-ingress`, migration & doctor CLIs, Docker Compose + automated Postgres backups, ADRs 0001–0007, 10-gate `npm run check` (including Vale, Lychee, Knip `--production`, `jscpd`, TypeDoc, Spectral, and 7 Architecture Fitness Laws), V8 coverage gates, and Stryker mutation testing.
