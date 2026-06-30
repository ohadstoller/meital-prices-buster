# Custom Domain And Spend-Cap Handoff - 2026-06-30

## Requested Domain

Requested Meital custom domain: `fuckda.store`.

WHOIS/DNS readback on 2026-06-30:

- `fuckda.store` was registered in Cloudflare under the
  `ohadstoller@gmail.com` Cloudflare account.
- Cloudflare nameservers are active:
  `crystal.ns.cloudflare.com` and `porter.ns.cloudflare.com`.
- The apex resolves through Cloudflare proxy IPs:
  `104.21.87.86`, `172.67.142.135`,
  `2606:4700:3031::ac43:8e87`, and
  `2606:4700:3034::6815:5756`.
- The Railway verification TXT resolves publicly:
  `railway-verify=1fbae1f95db515c50ac626907f789b676de2c3c03d7b449dfa45bc8f5d5b4185`.

## Railway State

Railway project/environment:

- Project: `Meital` (`428884af-5dee-475e-ad1b-a258aa3add80`)
- Environment: `production` (`fafab17d-556b-4e30-9fae-2afccc140c1a`)
- Service: `web` (`ba0564ce-d5dd-4055-9fa6-b746003fabe5`)

Railway custom domain created:

```text
domain: fuckda.store
domain id: 1bfe602a-f856-49cb-bb4e-21c61235e1ce
```

Railway readback now lists both public domains for the `web` service:

```text
https://web-production-f564a.up.railway.app
https://fuckda.store
```

`https://fuckda.store/api/version` returned HTTP 200 through Cloudflare on
2026-06-30 and reported Railway deployment
`364bbd71-96ac-45b8-955e-400d0302cff1` on `main` commit
`bb2c44b5fba4f8569c842f63875f2f99a7088c96`.

Cloudflare DNS records configured:

```text
Type: CNAME
Name/host: @
Value/target: 6meh99ze.up.railway.app
Proxy status: Proxied
TTL: Auto
Purpose: traffic route through Cloudflare CDN/WAF

Type: TXT
Name/host: _railway-verify
Value: railway-verify=1fbae1f95db515c50ac626907f789b676de2c3c03d7b449dfa45bc8f5d5b4185
Proxy status: DNS only
TTL: Auto
Purpose: Railway ownership verification
```

The public DNS CNAME query for the apex is empty because Cloudflare proxies and
flattens the apex record; A/AAAA records resolve to Cloudflare edge IPs.

## Cloudflare Controls

Configured controls:

- DNS:
  - `CNAME @ -> 6meh99ze.up.railway.app`, proxied.
  - `TXT _railway-verify -> railway-verify=1fbae1f95db515c50ac626907f789b676de2c3c03d7b449dfa45bc8f5d5b4185`, DNS-only.
- CDN/WAF proxy:
  - `https://fuckda.store/api/version` response includes `server: cloudflare`,
    `cf-ray`, `cf-cache-status: DYNAMIC`, HSTS, CSP report-only,
    `x-content-type-options: nosniff`, and `frame-ancestors 'none'`.
- DDoS protection:
  - Cloudflare Security Rules > DDoS protection reports `2 active` managed
    mitigations for SSL/TLS DDoS and network-layer DDoS.
  - The same page states HTTP DDoS attack protection is always enabled.
  - No DDoS override was created.
- Rate limiting rules:
  - Rule: `Meital API abuse throttle`
    (`ca5d639e362f400c9bb085747d3b6ee3`).
  - Status: Active.
  - Rule allocation: `1/1` free rate limiting rules used.
  - Match:
    `http.host == "fuckda.store" and http.request.uri.path in {"/api/scan" "/api/chat-step" "/api/share"}`.
  - Characteristics: IP.
  - Threshold: `10` requests per `10 seconds`.
  - Action: Block for `10 seconds`.
  - Controlled proof: a 12-request GET sequence to `/api/share` returned the
    app's normal `405` for requests 1-10, then Cloudflare `429` with error
    code `1015` for requests 11-12. After the 10-second mitigation window,
    `/api/share` returned `405` again and `/api/version` still returned 200.
- Managed rules:
  - No Cloudflare managed WAF rules are active on the free zone; the dashboard
    shows `Upgrade to Pro` for managed rules.

Keep `/api/health` and `/api/version` reachable for monitoring. Tighten the
rate rule or add paid managed rules only after reviewing real Cloudflare
security events, to avoid breaking legitimate API flows.

## Browser/Console Handoff

Cloudflare:

- Chrome is authenticated to Cloudflare as `ohadstoller@gmail.com`.
- `fuckda.store` purchase completed in Cloudflare Registrar after owner-entered
  payment details.
- Purchase price observed before checkout: `$42.20/year`, renewing at
  `$42.20/year`.
- Cloudflare displayed the domain as ready after purchase.
- Cloudflare also showed an ICANN email-verification reminder; the registrant
  email must be verified within 14 days if Cloudflare requires it.
- DNS, Cloudflare proxy/CDN, DDoS evidence, and one free rate-limit rule are
  configured and verified as described above.

Google Cloud:

- Production Railway web variables expose `GOOGLE_CLOUD_VISION_API_KEY` as the
  active provider key.
- Chrome is authenticated to Google Cloud as `ohadstoller@gmail.com`.
- Project context: `meital` (`meital-499522`).
- API key evidence: `meital-vision-ocr-local`, restricted to Cloud Vision API.
- Billing account: `Firebase Payment` (`015571-7572AF-9871E0`).
- Budget created: `Meital Cloud Vision OCR`
  (`cb38f503-1542-4daf-b09d-f70f740f8150`).
- Budget scope: project `meital` plus service `Cloud Vision API`.
- Budget amount: monthly specified amount `₪25.00`.
- Alerts: 50%, 90%, and 100% actual spend; email alerts to billing
  admins/users and project owners.
- Google Cloud budgets are alerting controls; Google's Billing UI states they
  do not cap resource or API consumption.

Anthropic/OpenAI:

- No Anthropic or OpenAI production web service key was present in the Railway
  key-only readback for this app.

## Remaining Steps

1. Complete Cloudflare/ICANN registrant email verification if the Gmail inbox
   still shows a verification requirement.
2. Decide whether `www.fuckda.store` should redirect to the apex or be added as
   a second Railway custom domain before creating a `www` DNS record.
3. Revisit Cloudflare managed WAF rules if upgrading to Pro is acceptable.
4. Revisit Cloud Vision API quota limits if a hard provider-side consumption
   cap is required beyond budget alerts.

## References

- Railway domains: https://docs.railway.com/networking/domains
- Cloudflare CNAME flattening: https://developers.cloudflare.com/dns/cname-flattening/
- Cloudflare rate limiting rules: https://developers.cloudflare.com/waf/rate-limiting-rules/
- Google Cloud budgets and alerts: https://docs.cloud.google.com/billing/docs/how-to/budgets
