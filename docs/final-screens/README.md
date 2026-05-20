# Meital · Final Screens

**Visual language:** _The Friend with Receipts_ (Round 4)
**Status:** Final designs — frontend implementation source

These screens are the canonical visual reference for the build. Every
wireframe screen from `docs/wireframes/` has been translated into the
Round-4 visual language. Drop into `docs/` and use as the implementation
source-of-truth.

---

## Files

| File                              | Contents                                                   |
|-----------------------------------|------------------------------------------------------------|
| `Meital Final Screens.html`       | Master file — opens a design canvas with all 21 screens    |
| `final-primitives.jsx`            | **Design system** — tokens, bubbles, stamps, buttons       |
| `final-screens-1-entry.jsx`       | Landing · Upload · Preview · OCR                           |
| `final-screens-2-chat.jsx`        | Chat intro · Progressive · Insight · No-insight            |
| `final-screens-3-summary.jsx`     | Frayer summary · Share (inline + modal) · PNG · Restart    |
| `final-screens-4-errors.jsx`      | 9 error states (one shared template covers most)           |
| `design-canvas.jsx`               | Pan/zoom artboard viewer (dev tool, not for prod)          |

---

## Design tokens (canonical)

These are defined in `final-primitives.jsx` as the `FIN` object. **Use
these names in code, not raw hex.**

### Surfaces
| Token         | Hex        | Use                                  |
|---------------|------------|--------------------------------------|
| `FIN.cream`     | `#fbf8f1` | Primary background                   |
| `FIN.creamDeep` | `#f0ebdf` | User reply bubble, recessed cards    |
| `FIN.paper`     | `#ffffff` | Cards floating on cream              |
| `FIN.ink`       | `#1d1d1f` | Primary text · Meital bubble bg      |

### Ink alphas (text + borders)
`ink85`, `ink70`, `ink50`, `ink30`, `ink15`, `ink08` — for body, muted
labels, borders, dividers, hairlines.

### Accents — use sparingly
| Token             | Hex        | Use                                            |
|-------------------|------------|------------------------------------------------|
| `FIN.mustard`       | `#e8a93c` | Slim underline highlight on display numbers    |
| `FIN.mustardSoft`   | `#fce9bc` | Severity bars in summary list                  |
| `FIN.red`           | `#c44536` | Overcharge %, strikethroughs, error icon ring  |
| `FIN.green`         | `#3a7d44` | "Live" status dot                              |

### Type
| Token         | Family                       | Use                            |
|---------------|------------------------------|--------------------------------|
| `FIN.sora`      | Sora                       | English display, status bar    |
| `FIN.heb`       | Heebo (400–600)            | All Hebrew body / UI           |
| `FIN.display`   | Heebo 800                  | Numbers, headlines             |
| `FIN.mono`      | DM Mono                    | Kickers, labels, error tags    |

---

## Visual rules (please respect)

### 1. Mustard highlights are slim — never block fills
The mustard `#e8a93c` is used as a **32%-height underline** behind a
display number — not as a chunky block behind the whole number. Use the
`<MustardHighlight>` component, don't roll your own.

### 2. The +N% verdict caps at 36px
We used 52px in earlier rounds — it read "brute." Display sizes top out
at **36px for verdict %s, 40–42px for the yearly ₪ projection**, and
that's the loudest the page should ever get.

### 3. Footer CTAs follow one of two patterns
- **Two-button** (wireframe pattern): ghost "דלגי לסיכום" + primary
  "עוד N מוצרים ←" — use `<FooterButtons ghost primary />`.
- **One-button**: full-width primary — use `<SingleFooter />`.

Three quick-reply chips (the Round-3 chat footer) are **out**.

### 4. Stamps are angled & sparse
Stamps (`<Stamp>`) overlap evidence bubbles at `-8°` to `-10°`. **One
stamp per screen, max.** They're an emphasis tool, not decoration.

### 5. Evidence bubbles vs. Meital bubbles
- `<MBubble>` — dark, top-right-squared, Meital's voice
- `<EvidenceBubble>` — cream with 2px ink border, holds receipts/cards
- `<UBubble>` — soft cream, top-left-squared, user replies
- `<MBubble soft>` — mustard-soft variant, used for "why?" insight notes

Never put structured data in an MBubble. Never put plain text in an
EvidenceBubble.

### 6. RTL everything
Every Hebrew screen sets `direction: rtl` on its content. Arrow
characters (`←`) are intentional — they point in the reading direction
(right-to-left). Don't flip them.

---

## Screen inventory (21 screens)

### 1 · Entry & Upload
- **A · Landing** — full chat-as-landing with sample receipt evidence + composer-as-CTA
- **B · Upload picker** — dark primary tile (camera) + ghost tile (gallery)
- **C · Preview** — receipt in framed crop with corner brackets, two-button footer
- **D · OCR processing** — animated avatar + step list (done / active / pending)

### 2 · Chat with Meital
- **A · Intro + Frayer summary** — opening message + the headline evidence card
- **B · Progressive (2/6)** — page indicator + two compact product cards
- **C · Insight** — heavy verdict card (+67%) + mustard-soft "why?" bubble
- **D · No-insight** — chain comparison bar chart, factual tone

### 3 · Summary & Share
- **A · Frayer summary** — yearly ₪2,860 + top-5 offenders with severity bars
- **B · Share inline** — Meital sends the PNG as an attachment in chat
- **C · Share modal** — bottom-sheet with WhatsApp / download / copy
- **D · The PNG** — 1080×1350 shareable image (full-size mock)
- **E · Restart** — "another receipt?" with running total

### 4 · Errors & Edge Cases
- **A** Bad photo · **B** No products · **C** OCR failed · **D** Rate limited
- **E** PNG render failed · **F** Offline · **G** File too large
- **H** Session expired · **I** Unrecognized item (inline-in-chat variant)

A → H all use the same `<FinErrorScreen>` template — pass `tag`, `icon`,
`title`, `body`, `primary`, `secondary`, optional `hint`. Implement once.

---

## How to view

Open `Meital Final Screens.html` in a browser. Pan/zoom across the
canvas, or click any artboard label to focus it fullscreen.

## How to implement

1. Treat `FIN` (in `final-primitives.jsx`) as the source of truth for
   tokens — port to your CSS variables / theme file 1:1.
2. The shared components (`MBubble`, `EvidenceBubble`, `Stamp`,
   `MustardHighlight`, `Display`, `Kicker`, `PrimaryButton`,
   `GhostButton`, `FooterButtons`, `EvidenceProductCard`,
   `FinErrorScreen`) are designed to be implementation-ready — name and
   responsibility match the build.
3. Screens are JSX as a static reference. Real implementation will need
   state (chat queue, progressive pagination, share state, error
   handling) — the spec for that lives in
   `../architecture/01-frontend-plan.md`.
