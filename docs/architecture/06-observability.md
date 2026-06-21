# 06 — Observability

**Parent:** [00-overview.md](./00-overview.md)
**Status:** Active after backend replan, 2026-06-05

---

## Goals

Observability must answer four questions:

1. Is the frontend flow working for users?
2. Are OCR/API calls failing or slow?
3. Is the price import fresh and healthy?
4. Is product matching conservative enough to avoid false price claims?

## Tools

| Pillar | Tool | Scope | Retention |
|---|---|---|---|
| Product analytics | Umami on Railway | Client-visible funnel and events | Self-hosted retention |
| Error tracking | Sentry | Exceptions and degraded flows | Sentry free-tier default |
| Structured logs | pino -> Railway logs | Request/import/match diagnostics | Railway retention |
| Database audit | Postgres tables | Imports, candidates, sessions | Table-specific TTL |

## Umami

Umami remains the product analytics tool. Keep it privacy-light and client-readable.

### Core Events

| Event | Fires when | Properties |
|---|---|---|
| `scan_started` | User starts upload | `{ source: 'camera' | 'gallery' }` |
| `scan_completed` | `/api/scan` returns 200 | `{ itemCount, matchedCount, unmatchedCount, frayerTax }` |
| `scan_failed` | Scan returns an API error | `{ errorCode }` |
| `chat_next_clicked` | User advances product chat | `{ page }` |
| `skip_to_summary_clicked` | User skips remaining product pages | `{ page }` |
| `share_cta_clicked` | User taps share/download/copy | `{ method }` |
| `restart_clicked` | User starts over | `{ fromScreen }` |

Avoid logging product names, receipt text, or chain-specific shopping details to Umami.

### Client Dashboard

The client can receive an Umami share URL with:

- sessions,
- pageviews,
- upload starts,
- completed scans,
- scan failures,
- share clicks,
- restart clicks.

Backend match-quality metrics are developer-only and should not be exposed through the public analytics dashboard.

## pino Logs

Logs should be structured JSON. Include `requestId` in every API log line and `importSnapshotId` in every import/matching job log line.

### API Log Events

| Event | Level | Fields |
|---|---|---|
| `request_started` | info | `requestId`, `method`, `path` |
| `request_completed` | info | `requestId`, `status`, `durationMs` |
| `scan_completed` | info | `requestId`, `itemCount`, `matchedCount`, `unmatchedCount`, `runtimeMatchMethods`, `snapshotDate` |
| `scan_failed` | warn/error | `requestId`, `errorCode`, `durationMs` |
| `rate_limited` | warn | `requestId`, `path`, `bucketKeyHash` |

### Import Log Events

| Event | Level | Fields |
|---|---|---|
| `import_started` | info | `importSnapshotId`, `source`, `chains` |
| `staging_loaded` | info | `importSnapshotId`, `rowCount`, `durationMs` |
| `source_products_upserted` | info | `importSnapshotId`, `created`, `updated` |
| `prices_loaded` | info | `importSnapshotId`, `rowCount`, `snapshotDate` |
| `import_warning` | warn | `importSnapshotId`, `warningCode`, `sampleCount` |
| `import_completed` | info | `importSnapshotId`, `durationMs`, `rowCounts` |

### Matching Log Events

| Event | Level | Fields |
|---|---|---|
| `candidate_generation_completed` | info | `importSnapshotId`, `pairCount`, `blocks` |
| `alias_auto_accepted` | info | `importSnapshotId`, `count`, `threshold` |
| `alias_needs_review` | info | `importSnapshotId`, `count`, `topReasons` |
| `gold_set_evaluated` | info | `falsePositiveRate`, `falseNegativeRate`, `coverage` |

Do not log full OCR responses or raw receipt lines in production.

## Sentry

Sentry should capture:

- unhandled API errors,
- OCR provider failures,
- LLM/chat formatting failures,
- share PNG rendering errors,
- database connection errors,
- import script crashes.

Sentry should not capture:

- image buffers,
- multipart request bodies,
- full OCR text,
- full LLM prompts/responses,
- API keys or provider tokens.

Breadcrumbs may contain `requestId`, endpoint, error code, provider latency, and count-level match metrics.

## Database Metrics

These are queried from Postgres and optionally shown in internal scripts/dashboards.

### Import Health

```sql
SELECT source, snapshot_date, completed_at, status, row_counts
FROM import_snapshots
ORDER BY started_at DESC
LIMIT 10;
```

Track:

- latest successful snapshot date,
- import duration,
- row counts by chain,
- warning counts,
- source freshness.

### Match Health

```sql
SELECT alias_creation_method, active, count(*)
FROM product_aliases
GROUP BY alias_creation_method, active;
```

Track:

- active aliases by method,
- candidates waiting for review,
- unmatched rate in recent scans,
- false-positive rate on the gold set,
- false-negative/coverage rate on the gold set.

### Runtime Price Coverage

```sql
SELECT c.name AS chain, count(*) AS active_prices
FROM store_prices sp
JOIN stores s ON s.id = sp.store_id
JOIN chains c ON c.id = s.chain_id
WHERE sp.price IS NOT NULL
GROUP BY c.name
ORDER BY active_prices DESC;
```

Track:

- prices per chain,
- canonical coverage per chain,
- products with stale or missing prices,
- unmatched receipt lines by normalized alias hash.

## Health Endpoint

`GET /api/health` should report:

- app status,
- version,
- DB connectivity,
- latest successful price snapshot date.

It may return `degraded` if:

- DB is connected but latest snapshot is older than the configured freshness threshold,
- import warnings exceed the configured threshold,
- scan sessions cleanup fails.

It should not run import jobs.

## Alerts

For v1, use lightweight alerting:

| Signal | Alert channel | Trigger |
|---|---|---|
| Sentry error spike | Sentry email | > baseline API exceptions |
| Railway deploy/build failure | Railway/GitHub email | Failed deploy |
| Provider spend | Provider console email | Approaching cap |
| Import stale | Manual/script check | Latest snapshot older than 7 days |
| Match quality regression | Test run/log output | Gold-set false positive > target |

## Quality Targets

| Metric | Target |
|---|---:|
| Upload-to-scan p95 latency | <= 8 seconds |
| DB runtime matching per receipt | <= 100 ms |
| Gold-set false positive rate | <= 1-2% |
| Gold-set coverage/false negatives | Improve iteratively, secondary to precision |
| Unmatched products in early beta | Acceptable if clearly displayed |
| Latest price snapshot age | <= 7 days for production |

## Acceptance Criteria

- Umami tracks the user funnel without product/receipt text.
- Sentry scrubbing removes `/api/scan` request bodies.
- pino logs include request/import IDs and count-level match metrics.
- `import_snapshots` can answer freshness and row-count questions.
- Matching tests/logs report false positives separately from coverage.
- Health endpoint exposes DB status and latest snapshot date.
