# Google Vision Auth Smoke — 2026-06-16

## Scope

Local secret-safe authentication smoke for Google Cloud Vision API in project `meital-499522`.

## Evidence

An ignored local API key was configured in `web/.env.local` as `GOOGLE_CLOUD_VISION_API_KEY`.

The smoke request used the Vision REST API against a 1x1 PNG payload only. No receipt image, raw OCR text, or secret value was committed.

Observed result:

- `http_status=200`
- `responses_count=1`
- `response_has_error=false`

## Gate State

This proves only that the local key can authenticate to Google Vision.

It does not prove Hebrew receipt OCR quality, parser acceptance, image-derived `/api/scan` readiness, product matching readiness, source evidence, live price comparison, or live proof.

## Follow-Up

Use this key for the next OCR benchmark/parser slice, with sanitized output and no committed raw OCR text.
