# Insight Pointer Railway Production Import 2026-07-09

This is the production promotion evidence for the 35-category exact-canonical
insight pointer packet.

## Boundary

- Target: Railway project `Meital`, environment `production`, service `web`,
  Postgres service `Postgres`.
- Code deployed before data write: `f3dfd86`.
- Data packet source: generated inside the Railway `web` container against the
  Railway production `DATABASE_URL`; the local activation packet was not reused.
- Matching boundary: exact canonical-product insights only. No raw OCR substring
  matching and no product/price matching relaxation.
- Row-level production packet path was ephemeral inside the container:
  `/tmp/insight-pointer-railway-20260709`.

## Production Generation

The generator opened a read-only transaction against production Postgres and
emitted:

- Pointer families: `35`
- Priced catalog evidence rows scanned: `131,110`
- Matched source products: `31,323`
- Total review anchors: `49,171`
- Exact canonical anchors: `20,318`
- Approved exact-canonical import rows: `19,205`
- Approved dry-run blocked rows: `0`
- Source-family anchors imported: `0`

## Production Import

The approved exact-canonical packet was imported through
`web/scripts/product-insights/import-generated-pointer-insights.ts` with the
explicit non-local DB flag.

- Accepted rows: `19,205`
- Written rows: `19,205`
- Blocked rows: `0`
- Stale generated pointer rows deactivated: `0`
- Backup table: `insights_backup_before_pointer_35_import_20260709`

Post-write verifier:

- Active generated pointer rows: `19,205`
- Missing active source keys: `0`
- Stale active source keys: `0`
- Mismatched persisted rows: `0`

## Runtime Verification

Railway container smokes:

- Runtime matcher smoke: `35 / 35` sampled pointers passed.
- Scan route smoke: `35 / 35` receipt lines matched by barcode and returned
  insights.
- Scan smoke session: `5150705c-8fc8-4c18-b699-77e2e3857489`.

Public HTTPS smoke:

- Endpoint: `POST https://fuckda.store/api/scan`
- Input row: barcode `7290112005045`, raw name
  `וניש אבקת כביסה לבנה 480 גרם`, paid price `₪29.90`.
- Result session: `925902e2-64f0-4e69-8668-f6dd5daacb56`
- Product: `אבקת וניש לכביסה לבנה480`
- Fair price: `₪14.40`
- Cheaper evidence diff: `₪15.50`
- Barcode matches: `1`
- Unmatched rows: `0`
- Insight returned: yes, `אבקת כביסה` copy.

The deployed `POST /api/scan-session` route also loaded that saved session and
returned the product insight.
