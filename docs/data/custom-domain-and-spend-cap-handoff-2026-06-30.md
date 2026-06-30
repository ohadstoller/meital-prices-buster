# Custom Domain And Spend-Cap Handoff - 2026-06-30

## Requested Domain

Requested Meital custom domain: `fuckda.store`.

WHOIS/DNS readback on 2026-06-30:

- `fuckda.store` is available for registration.
- No current NS, A, AAAA, CNAME, or SOA records were found.

## Railway State

Railway project/environment:

- Project: `Meital` (`428884af-5dee-475e-ad1b-a258aa3add80`)
- Environment: `production` (`fafab17d-556b-4e30-9fae-2afccc140c1a`)
- Service: `web` (`ba0564ce-d5dd-4055-9fa6-b746003fabe5`)

Railway custom domain created:

```text
domain: fuckda.store
domain id: 1bfe602a-f856-49cb-bb4e-21c61235e1ce
sync status: CREATING
verified: false
certificate status: validating ownership
```

Required DNS after the domain is registered and DNS is hosted:

```text
Type: CNAME
Name/host: @
Value/target: 6meh99ze.up.railway.app
Purpose: traffic route

Type: TXT
Name/host: _railway-verify
Value: railway-verify=1fbae1f95db515c50ac626907f789b676de2c3c03d7b449dfa45bc8f5d5b4185
Purpose: Railway ownership verification
```

If using Cloudflare, the apex CNAME requires Cloudflare CNAME flattening. Keep
SSL/TLS mode compatible with Railway's generated certificate flow. Railway
requires both the CNAME and TXT records; the custom domain will not verify with
only the CNAME in place.

## Recommended Cloudflare Controls

After the zone is active, configure at least these controls:

- DNS:
  - `CNAME @ -> 6meh99ze.up.railway.app`, proxied.
  - `TXT _railway-verify -> railway-verify=1fbae1f95db515c50ac626907f789b676de2c3c03d7b449dfa45bc8f5d5b4185`, DNS-only.
- WAF managed rules:
  - Enable the Cloudflare Free Managed Ruleset or Cloudflare Managed Ruleset
    available to the chosen plan.
- Rate limiting rules:
  - Match `(http.host eq "fuckda.store" and http.request.uri.path in {"/api/scan" "/api/chat-step" "/api/share"})`.
  - Start with a conservative threshold aligned with app limits, for example
    `20 requests / minute / IP` with Managed Challenge or Block.
  - Use a lower threshold for `/api/scan` if Google Vision cost/abuse signals
    appear, because `/api/scan` is the provider-cost path.
- Custom rules:
  - Block or challenge obvious malicious user agents and non-browser API abuse
    if logs show repeated hostile traffic.
  - Keep `/api/health` and `/api/version` reachable for monitoring, but rate
    limit noisy probes if needed.

## Browser/Console Handoff

Cloudflare:

- In-app browser and Chrome both reached `https://dash.cloudflare.com/login`.
- No active Cloudflare session was available.
- Domain registration and WAF/DNS setup require user login and payment authority.

Google Cloud:

- Production Railway web variables expose `GOOGLE_CLOUD_VISION_API_KEY` as the
  active provider key.
- Chrome reached Google Cloud billing budgets, but Google required password
  verification for `ohad@fielduniverse.ai`.
- Budget/spend-cap evidence could not be verified without that login.

Anthropic/OpenAI:

- No Anthropic or OpenAI production web service key was present in the Railway
  key-only readback for this app.

## Remaining Steps

1. Register `fuckda.store`.
2. Add the zone to Cloudflare or another CDN/WAF provider.
3. Set registrar nameservers to the CDN/WAF provider.
4. Add the Railway CNAME/TXT records above.
5. Enable WAF/rate-limit rules for `/api/scan`, `/api/chat-step`, and
   `/api/share`.
6. Verify `https://fuckda.store/api/version` returns the current Railway
   deployment metadata.
7. Capture Google Cloud Billing budget evidence for the Cloud Vision project
   before broad public traffic.

## References

- Railway domains: https://docs.railway.com/networking/domains
- Cloudflare CNAME flattening: https://developers.cloudflare.com/dns/cname-flattening/
- Cloudflare rate limiting rules: https://developers.cloudflare.com/waf/rate-limiting-rules/
- Google Cloud budgets and alerts: https://docs.cloud.google.com/billing/docs/how-to/budgets
