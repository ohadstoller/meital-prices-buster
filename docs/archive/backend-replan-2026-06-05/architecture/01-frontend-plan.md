# 01 — Frontend Plan

**Parent:** [00-overview.md](./00-overview.md)

---

## Technology

- **Framework:** Next.js 15 (App Router, React 19, TypeScript)
- **Styling:** Tailwind CSS v4 with RTL support
- **Fonts:** Heebo (Hebrew body/UI) via `next/font/google`, system monospace for annotations
- **State:** Zustand (recommended, see justification below)
- **Mocking:** MSW (Mock Service Worker) v2 for weeks 1-2

---

## App Router Structure

```
app/
  layout.tsx              # Root layout: <html dir="rtl" lang="he">, Heebo font, Tailwind globals
  page.tsx                # Landing page (SEO-optimized, SSR)
  scan/
    page.tsx              # Upload picker (camera/gallery)
    preview/
      page.tsx            # Receipt preview + confirm/retake
    processing/
      page.tsx            # OCR processing animation
  chat/
    page.tsx              # Chat interface (all chat states: intro, progressive, insight, summary)
  share/
    page.tsx              # Share screen (inline variant chosen per wireframe section 3B)
  error/
    page.tsx              # Generic error fallback (catches unhandled)
  api/
    scan/
      route.ts            # POST /api/scan
    chat-step/
      route.ts            # POST /api/chat-step
    share/
      route.ts            # POST /api/share
    health/
      route.ts            # GET /api/health
```

---

## Screen-to-Route Mapping

The wireframes define 16 screens (4 entry + 3 chat + 4 summary/share + 1 restart + 8 errors). Here is how each maps to the route structure:

| # | Wireframe Screen | Route / Component | Notes |
|---|-----------------|-------------------|-------|
| 1 | Landing (SEO + CTA) | `app/page.tsx` | SSR for SEO. Hero placeholder until client delivers branding. |
| 2 | Upload picker (Camera/Gallery) | `app/scan/page.tsx` | Two tiles: camera (primary), gallery (secondary). Uses `<input type="file" accept="image/*" capture="environment">` for camera. |
| 3 | Preview / confirm | `app/scan/preview/page.tsx` | Shows selected image. Confirm or retake buttons. Image held in state (not uploaded yet). |
| 4 | OCR processing | `app/scan/processing/page.tsx` | Animated checklist (4 steps). Triggers `POST /api/scan` on mount. Redirects to `/chat` on success or `/error` on failure. |
| 5 | Chat: Intro + Summary | `app/chat/page.tsx` (state: `intro`) | Meital persona greeting + Frayer Tax summary card. Must surface `snapshotDate` (e.g., "מחירים נכונים ל-2026-05-01"). Button: "Show me everything". |
| 6 | Chat: Progressive reveal | `app/chat/page.tsx` (state: `progressive`) | 2-3 ProductCards per page. "Show more" / "Skip to summary" buttons. Page counter pill (e.g., "2 / 6"). |
| 7 | Chat: Product WITH insight | `app/chat/page.tsx` (state: `progressive`) | ProductCard + InsightCard (editorial commentary with category label). Rendered inline when a product has an insight match. |
| 8 | Frayer Tax summary | `app/chat/page.tsx` (state: `summary`) | Big number display, top 5 outliers list, annual projection, share CTA. |
| 9 | Share — inline | `app/share/page.tsx` | PNG thumbnail preview inline in chat-like layout. Download + WhatsApp share buttons. Frontend fetches `/api/share` as binary PNG, uses `URL.createObjectURL(blob)` for preview and download. |
| 10 | PNG infographic | Server-rendered component (not a page) | 1080x1350 PNG generated via Satori on `POST /api/share`. Includes "prices as of YYYY-MM-DD" footer (from `snapshotDate`). |
| 11 | Restart | `app/chat/page.tsx` (state: `restart`) | "Scan another?" prompt with 3 CTAs. Clears session state and navigates to `/scan`. |
| 12 | Error: Bad Photo | `app/scan/processing/page.tsx` (error state) | Inline error with retake CTA. Error code: `BAD_PHOTO`. |
| 13 | Error: No Products | `app/scan/processing/page.tsx` (error state) | Inline error with restart CTA. Error code: `NO_PRODUCTS`. |
| 14 | Error: OCR Failed | `app/scan/processing/page.tsx` (error state) | Server error with retry CTA. Error code: `OCR_FAILED`. |
| 15 | Error: Rate Limited | Component `<ErrorRateLimit>` | Shown contextually (can fire from any API call). Error code: `RATE_LIMITED`. |
| 16 | Error: PNG Render Failed | `app/share/page.tsx` (error state) | Retry CTA + "download as text" fallback. Error code: `PNG_RENDER`. |
| 17 | Error: Offline | Component `<ErrorOffline>` | Detected client-side via `navigator.onLine`. Error code: `OFFLINE`. |
| 18 | Error: File Too Large | `app/scan/preview/page.tsx` (validation) | Client-side check before upload. Error code: `FILE_TOO_LARGE`. |
| 19 | Error: Session Lost | Component `<ErrorSessionLost>` | Shown when chat-step returns 410 (session expired). Error code: `SESSION_LOST`. |

> Note: The wireframes show 16 artboards but contain 19 distinct screens when counting all error variants. Screens 12-19 are error states, not separate routes — they are rendered contextually within the parent screen.

---

## Component Hierarchy

```
<RootLayout>                    # dir="rtl", lang="he", Heebo font
  <ScanSessionProvider>         # Zustand store provider (wraps app)
    <page>                      # Route-level component
      <ChatHeader />            # Meital avatar + title bar (reused across chat screens)
      <ChatScrollPad>           # Scrollable message area
        <MessageRow>            # Single chat bubble (Meital or system)
        <SummaryCard />         # Frayer Tax overview (intro screen)
        <ProductCard />         # Single product comparison (price paid vs cheapest)
        <InsightCard />         # Editorial commentary block (left-border accent)
        <ChainComparisonBar />  # Mini horizontal bar chart (4 chains)
        <UnrecognizedItem />    # Dashed-border unknown product
      </ChatScrollPad>
      <ChatInputBar />          # Bottom CTA button(s)
    </page>
  </ScanSessionProvider>
</RootLayout>
```

### Key Component Specs

| Component | Props | Behavior |
|-----------|-------|----------|
| `ChatHeader` | none | Fixed top bar: Meital avatar (28px circle) + "Meital" title. Consistent across all chat states. |
| `MessageRow` | `from: 'meital' \| 'system'`, `children` | Chat bubble. Meital bubbles left-aligned with avatar. System bubbles right-aligned, no avatar. |
| `SummaryCard` | `paidTotal, fairTotal, frayerTax, itemCount, outlierCount` | Bordered card with paid/fair/tax breakdown. Rendered once in intro state. |
| `ProductCard` | `name, pricePaid, priceFair, cheapestChain, cheapestStore, diff, hasInsight` | Product comparison card. Thick border + filled diff badge if `hasInsight`, thin border + outlined badge if not. |
| `InsightCard` | `category, text` | Left-bordered panel with category label chip ("INSIGHT . <category>") and editorial text body. |
| `ChainComparisonBar` | `chains: Array<{name, price, isUser, isCheapest}>` | Horizontal bar chart comparing 4 chains. User's chain highlighted, cheapest hatched. |
| `ChatInputBar` | `ctaText, onCta, secondaryText?, onSecondary?` | Bottom-fixed bar with primary CTA button, optional secondary (ghost) button. |
| `ErrorScreen` | `icon, title, body, primaryCta, secondaryCta?, errorCode` | Full-screen error state with icon, copy, and recovery CTAs. Used for all 8 error variants. |

### Wireframe-only components (NOT implemented)

- `<Bezel>` — phone frame for wireframe presentation. The real app uses responsive containers.
- `<DCArtboard>`, `<DCSection>`, `<DesignCanvas>` — wireframe layout primitives.
- `<MeitalAvatar>` — replaced with actual avatar image (client asset) or a styled placeholder.

---

## RTL Strategy

1. **HTML root:** `<html dir="rtl" lang="he">` set in `app/layout.tsx`.
2. **Tailwind RTL:** Use the `rtl:` modifier variant built into Tailwind CSS v4 for any directional overrides (e.g., `rtl:text-right`, `rtl:mr-4`). Most layouts use flexbox/grid which auto-reverse in RTL.
3. **Logical properties:** Prefer `ps-4` / `pe-4` (padding-inline-start/end) over `pl-4` / `pr-4` where Tailwind supports them. This makes components LTR-safe if ever needed.
4. **Hebrew font:** Heebo (Google Fonts) loaded via `next/font/google` for automatic subsetting and self-hosting. Weight range: 400 (body), 600 (emphasis), 700 (headings), 800 (hero numbers).
5. **Number display:** Prices (`₪247.80`) are always LTR. Use `<span dir="ltr">` or CSS `unicode-bidi: embed; direction: ltr;` on price elements.
6. **Testing:** Visual RTL regression tested in Playwright with `viewport: { width: 375, height: 812 }` (iPhone SE/13 Mini).

---

## Tailwind Setup & Design Tokens

Since the client (creative director) has not yet delivered branding, the app launches in **wireframe-grayscale** mode using neutral tokens:

```typescript
// tailwind.config.ts (conceptual — actual Tailwind v4 uses CSS config)
const tokens = {
  colors: {
    ink: '#1a1a1a',        // Primary text
    ink70: '#6b6b6b',      // Secondary text
    ink50: '#999999',       // Muted text
    ink30: '#c4c4c4',      // Borders
    ink15: '#e0e0e0',      // Dividers
    paper: '#ffffff',       // Card backgrounds
    bg: '#f5f3ee',         // Page background
    panel: '#f0eee9',      // Subtle panel background
    // Brand colors TBD — client delivers palette
    brand: {
      primary: '#1a1a1a',  // Placeholder — swapped when brand arrives
      contrast: '#ffffff',
    },
  },
  fontFamily: {
    hebrew: ['Heebo', 'system-ui', 'sans-serif'],
    mono: ['ui-monospace', 'SFMono-Regular', 'monospace'],
  },
  borderRadius: {
    card: '12px',
    button: '8px',
    pill: '999px',
  },
};
```

When brand assets arrive, only the `colors.brand` object and font weights change. Layout and component structure remain unchanged. The brand assets will be delivered as a Claude Design bundle (see "Design System Source — Claude Design" section below).

---

## State Management: Zustand (Recommended)

**Why Zustand over React state / Context:**

1. **Scan session lifecycle:** The scan session (OCR result, matched products, chat pagination state, Frayer Tax calculation) needs to persist across route navigations (`/scan/processing` -> `/chat` -> `/share`). React state is lost on navigation. Context requires a provider wrapping the entire layout, which Zustand handles more cleanly.

2. **Minimal boilerplate:** Zustand stores are 10-15 lines. No reducers, no actions, no providers in JSX (the store is imported directly).

3. **DevTools:** Zustand has a built-in devtools middleware for inspecting state during development.

4. **Why NOT Redux:** Overkill for a single store with ~5 state slices. Zustand achieves the same with less code.

5. **Why NOT React Context alone:** Context re-renders all consumers on any state change. Zustand uses selector-based subscriptions (only re-renders components that read changed slices).

### Store Shape

```typescript
interface ScanSession {
  // Set after OCR
  sessionId: string | null;
  storeName: string | null;
  chainName: string | null;
  totalPaid: number | null;
  fairTotal: number | null;
  frayerTax: number | null;
  products: MatchedProduct[];

  // Chat pagination
  currentPage: number;
  totalPages: number;
  revealedProducts: MatchedProduct[];

  // Actions
  setScanResult: (result: ScanResponse) => void;
  advancePage: () => void;
  reset: () => void;
}
```

---

## Mocking Strategy (Weeks 1-2)

### Approach: MSW (Mock Service Worker) v2

MSW intercepts `fetch()` calls at the network level, allowing the frontend to make real API calls that are transparently served by mock handlers. This means:

- Components use the same `fetch('/api/scan', ...)` calls they will use against real endpoints.
- No conditional logic in components ("if mock, do X; if real, do Y").
- Swapping from mocks to real API is a single env var change.

### Setup

```
src/
  mocks/
    browser.ts              # MSW browser worker setup
    handlers.ts             # All mock route handlers
    fixtures/
      scan-happy.json       # Successful scan: 14 products matched, 5 outliers
      scan-no-products.json # OCR succeeded but 0 products extracted
      scan-ocr-fail.json    # OCR API returned an error
      scan-bad-photo.json   # Image quality too low
      chat-step-page1.json  # First chat page (intro + summary)
      chat-step-page2.json  # Second chat page (2 products, one with insight)
      chat-step-summary.json # Final summary page
      share-success.bin      # PNG generated successfully (binary blob mock)
      rate-limited.json     # 429 response
```

### Fixture Scenarios

| Scenario | Fixture File | Covers |
|----------|-------------|--------|
| Happy path | `scan-happy.json` | 14 products, 5 with insights, total Frayer Tax = 53.60 NIS |
| No products | `scan-no-products.json` | OCR succeeded, 0 products extracted |
| OCR failure | `scan-ocr-fail.json` | 500 error from OCR provider |
| Bad photo | `scan-bad-photo.json` | Image quality check failed |
| Rate limited | `rate-limited.json` | 429 with `X-RateLimit-Reset` header |
| Large receipt | (variant of happy) | 24 products, 8 pages of chat, tests pagination |
| No insights | (variant of happy) | All products matched but none have insight bank entries |

### Toggle

```env
# .env.local
NEXT_PUBLIC_ENABLE_MOCKS=true    # Week 1-2: use MSW
# NEXT_PUBLIC_ENABLE_MOCKS=false # Week 3+: use real API
```

The MSW worker is conditionally initialized in `app/layout.tsx`:

```typescript
if (process.env.NEXT_PUBLIC_ENABLE_MOCKS === 'true') {
  const { worker } = await import('@/mocks/browser');
  await worker.start({ onUnhandledRequest: 'warn' });
}
```

---

## Development Conventions & Skills

The following Claude Code / oh-my-claudecode skills are normative during implementation. When building components, writing tests, handling errors, or polishing visuals, invoke the relevant skill rather than ad-libbing — they encode patterns we've committed to.

| Skill | Scope | When to invoke |
|-------|-------|----------------|
| `frontend-dev-guidelines` | Modern React/TS patterns: file organization, Suspense, lazy loading, `useSuspenseQuery`, performance, TS best practices | Building any new page/component/feature; data fetching; structural decisions inside `app/` and component tree |
| `frontend-design` | Distinctive, polished UI generation that avoids generic AI aesthetics | Building screens or component variants with high visual quality — pairs with the Claude Design output below |
| `react-motion-animations` | Production-ready React animations with Motion (Framer Motion): entrance/exit, gestures, scroll-linked, layout, springs, variants, orchestration | All UI animation work — chat message reveal, page-transition between scan/processing/chat, share PNG render reveal, error-screen entrances, button/CTA micro-interactions |
| `error-handling-patterns` | Exceptions vs. Result types, error propagation, graceful degradation — applies frontend AND backend | Implementing the API error envelope (see [`03-api-surface.md`](./03-api-surface.md)), frontend error boundaries, retry logic, and the 8 error wireframe screens |
| `javascript-testing-patterns` | Vitest / Testing Library / MSW, mocking, fixtures, TDD/BDD | Writing all unit, integration, and component tests — see expanded test plan in [`00-overview.md`](./00-overview.md) |

These skills are also referenced from [`00-overview.md`](./00-overview.md) (test plan) and [`03-api-surface.md`](./03-api-surface.md) (error envelope). When in doubt, invoke the skill before writing code.

---

## Design System Source — Claude Design

The wireframes at [`docs/wireframes/`](../wireframes/) are mid-fi grayscale and validate **flow + copy**, not visual identity. A higher-fidelity **design system + full screen mockups** will be produced via [Claude Design](https://claude.ai/design) before the wireframe-grayscale tokens above are replaced.

### Pipeline

1. **Wireframes** (existing, locked) → input to Claude Design.
2. **Claude Design** session produces: design tokens (color palette, typography scale, spacing, radii, shadows), high-fi screen compositions for all 16 wireframe screens, and component variant specs.
3. **Claude Design bundle** is exported and saved at `docs/design-system/` (mirroring how wireframes were saved at `docs/wireframes/`).
4. The Tailwind tokens in this doc are **replaced** with the delivered tokens — only the `colors.brand`, font weights, radii, and spacing scale change.
5. Component implementations are refined against the high-fi screens — combined with the `frontend-design` and `react-motion-animations` skills above.

### Workflow guarantees

- The **component structure** in this doc (Component Hierarchy section) stays stable across both phases. Adding a brand palette and animations does not change the component tree.
- Until the Claude Design bundle arrives, components ship in **wireframe-grayscale register** with no animations beyond Motion's default page transitions. Visual polish is deferred.
- When the bundle arrives, the swap is mechanical: update `tailwind.config.ts` tokens, replace the `<MeitalAvatar>` placeholder with the delivered asset, and apply `react-motion-animations` patterns to the components that need them. Should be a 1-2 day pass.

### Acceptance signal for the swap

The Claude Design bundle is considered "delivered and integrated" when:
- All design tokens are applied via Tailwind config (no hardcoded colors/spacing in components)
- All 16 screens visually match the high-fi mockups on iPhone SE viewport
- Motion animations are applied to: page transitions, chat message reveal, scan progress checklist, share PNG reveal
- Lighthouse mobile performance score remains ≥ 85 (animations don't regress perf)

---

## Acceptance Criteria

- [ ] All 16 wireframe screens are navigable on mobile Safari (iOS 16+) and Chrome (Android 12+) with mock data
- [ ] RTL layout is correct: text right-aligned, flex layouts reversed, prices displayed LTR
- [ ] Hebrew text renders correctly with Heebo font (no tofu/boxes)
- [ ] Design tokens match wireframe grayscale palette
- [ ] Lighthouse mobile performance score >= 85 on landing page
- [ ] Chat pagination works: "Show more" loads next 2-3 products, page counter updates
- [ ] All 8 error states are reachable and display correct copy + recovery CTAs
- [ ] MSW mocks serve all fixture scenarios without 404s
- [ ] Zustand store persists scan session across route navigations
- [ ] `NEXT_PUBLIC_ENABLE_MOCKS=false` disables MSW and components attempt real API calls
- [ ] No hardcoded Hebrew strings outside of a constants/i18n file (preparation for potential future localization)
