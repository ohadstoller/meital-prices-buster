// ════════════════════════════════════════════════════════════════════════
//  MEITAL · FINAL SCREENS · PRIMITIVES
//  Visual language: "The Friend with Receipts" (Round 4)
//  Clean foundation with selective boldness:
//    - Cream + ink for calm
//    - Mustard slim highlights (NOT block fills) for emphasis
//    - Red strikethroughs + angled stamps for "evidence" moments
//    - Display weights earn their place — they don't shout everywhere
// ════════════════════════════════════════════════════════════════════════

const FIN = {
  // Surfaces
  cream:     '#fbf8f1',  // primary background
  creamDeep: '#f0ebdf',  // recessed / user bubble
  paper:     '#ffffff',  // cards on cream
  ink:       '#1d1d1f',  // primary text + Meital bubble bg

  // Ink alphas (text + borders)
  ink85: 'rgba(29,29,31,0.85)',
  ink70: 'rgba(29,29,31,0.65)',
  ink50: 'rgba(29,29,31,0.45)',
  ink30: 'rgba(29,29,31,0.28)',
  ink15: 'rgba(29,29,31,0.12)',
  ink08: 'rgba(29,29,31,0.06)',

  // Accents — used sparingly
  mustard:     '#e8a93c',  // highlight under display numbers
  mustardSoft: '#fce9bc',  // severity bars, hover hint backgrounds
  red:         '#c44536',  // overcharge %, strikethroughs, error
  green:       '#3a7d44',  // success, online dot

  // Type
  sora:    '"Sora", "Heebo", sans-serif',          // English display
  heb:     '"Heebo", sans-serif',                   // Hebrew UI
  display: '"Heebo", sans-serif',                   // Heebo 800 used as display
  mono:    '"DM Mono", ui-monospace, monospace',    // labels, kickers
};

// Inject fonts + global helper styles once
if (typeof document !== 'undefined' && !document.getElementById('fin-fonts')) {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Sora:wght@400;500;600;700;800&family=Heebo:wght@300;400;500;600;700;800;900&family=DM+Mono:wght@400;500&family=JetBrains+Mono:wght@400;500;600&display=swap';
  document.head.appendChild(l);
  const s = document.createElement('style');
  s.id = 'fin-fonts';
  s.textContent = `
    .fin-rtl { direction: rtl; }
    .fin-ltr { direction: ltr; }
    .fin-phone {
      width: 340px; height: 700px;
      border-radius: 36px;
      overflow: hidden;
      position: relative;
      box-shadow: 0 8px 24px rgba(0,0,0,0.12), 0 2px 6px rgba(0,0,0,0.08);
      background: ${FIN.cream};
      display: flex; flex-direction: column;
    }
    .fin-statusbar {
      padding: 14px 22px 4px;
      display: flex; justify-content: space-between;
      font: 600 12px ${FIN.sora}; color: ${FIN.ink};
      flex-shrink: 0;
    }
    .fin-screen { flex: 1; overflow: hidden; position: relative; display: flex; flex-direction: column; }
    .fin-scroll-hide::-webkit-scrollbar { display: none; }
    .fin-scroll-hide { scrollbar-width: none; }
  `;
  document.head.appendChild(s);
}

// ── PHONE SHELL ─────────────────────────────────────────────────────────
function FinPhone({ children }) {
  return (
    <div className="fin-phone">
      <div className="fin-statusbar">
        <span>9:41</span>
        <span>● ▮</span>
      </div>
      <div className="fin-screen">{children}</div>
    </div>
  );
}

// ── AVATAR ──────────────────────────────────────────────────────────────
// Illustrated avatar from meital-avatar.svg.
// `border` adds a 2px ink ring (useful on cream backgrounds; turn off on dark).
function MeitalDot({ size = 32, border = true }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      overflow: 'hidden',
      border: border ? `2px solid ${FIN.ink}` : 'none',
      flexShrink: 0,
      background: FIN.mustard,
      lineHeight: 0,
    }}>
      <img
        src="meital-avatar.svg"
        width={size} height={size}
        alt="מיטל"
        style={{display: 'block', width: '100%', height: '100%'}}
      />
    </div>
  );
}

// ── HEADER (for chat-like screens) ──────────────────────────────────────
function FinHeader({ subtitle = 'פעילה עכשיו', showClose = false, right = null, compact = false }) {
  return (
    <div className="fin-rtl" style={{
      padding: compact ? '8px 16px' : '10px 18px',
      display: 'flex', alignItems: 'center', gap: 10,
      flexShrink: 0, borderBottom: `1px solid ${FIN.ink08}`,
      background: FIN.cream,
    }}>
      <MeitalDot size={compact ? 28 : 32} />
      <div style={{flex: 1}}>
        <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: compact ? 13 : 14, color: FIN.ink}}>מיטל</div>
        <div style={{display: 'flex', alignItems: 'center', gap: 4, marginTop: 1}}>
          <div style={{width: 6, height: 6, borderRadius: '50%', background: FIN.green}} />
          <div style={{fontFamily: FIN.heb, fontSize: 10, color: FIN.ink70, fontWeight: 500}}>{subtitle}</div>
        </div>
      </div>
      {right}
      {showClose && (
        <div style={{fontFamily: FIN.sora, fontSize: 18, color: FIN.ink50, fontWeight: 400}}>×</div>
      )}
    </div>
  );
}

// ── BUBBLES ─────────────────────────────────────────────────────────────
// Meital bubble — dark, top-right squared corner
function MBubble({ children, style = {}, soft = false }) {
  return (
    <div className="fin-rtl" style={{
      background: soft ? FIN.mustardSoft : FIN.ink,
      color: soft ? FIN.ink : FIN.cream,
      padding: '10px 14px', borderRadius: 18, borderTopRightRadius: 4,
      fontFamily: FIN.heb, fontSize: 14, lineHeight: 1.5,
      maxWidth: '85%', alignSelf: 'flex-start', fontWeight: 500,
      ...style,
    }}>
      {children}
    </div>
  );
}

// Cream bubble with 2px ink border — for "evidence" pieces
function EvidenceBubble({ children, style = {} }) {
  return (
    <div className="fin-rtl" style={{
      background: FIN.cream, color: FIN.ink,
      border: `2px solid ${FIN.ink}`,
      padding: '12px 14px', borderRadius: 18, borderTopRightRadius: 4,
      fontFamily: FIN.heb, fontSize: 14, lineHeight: 1.5,
      maxWidth: '90%', alignSelf: 'flex-start', fontWeight: 500,
      position: 'relative',
      ...style,
    }}>
      {children}
    </div>
  );
}

// User reply bubble
function UBubble({ children, style = {} }) {
  return (
    <div className="fin-rtl" style={{
      background: FIN.creamDeep, color: FIN.ink,
      padding: '10px 14px', borderRadius: 18, borderTopLeftRadius: 4,
      fontFamily: FIN.heb, fontSize: 14, lineHeight: 1.5,
      maxWidth: '75%', alignSelf: 'flex-end', fontWeight: 500,
      ...style,
    }}>
      {children}
    </div>
  );
}

// Day divider (chat)
function DayDivider({ children = 'היום' }) {
  return (
    <div style={{
      fontFamily: FIN.mono, fontSize: 10, color: FIN.ink50,
      textAlign: 'center', letterSpacing: '0.1em', margin: '4px 0',
    }}>{children}</div>
  );
}

// ── EVIDENCE PRIMITIVES ────────────────────────────────────────────────
// Stamp — angled, bold, outlined
function Stamp({ children, color = FIN.red, rotate = -8, size = 11, style = {} }) {
  return (
    <div style={{
      display: 'inline-block',
      border: `2px solid ${color}`, color: color,
      padding: '3px 8px',
      fontFamily: FIN.display, fontWeight: 800, fontSize: size,
      letterSpacing: '0.04em',
      transform: `rotate(${rotate}deg)`,
      background: FIN.cream,
      ...style,
    }}>{children}</div>
  );
}

// Struck-through price (red diagonal line)
function StruckPrice({ children, color = FIN.ink, lineColor = FIN.red, size = 18, weight = 800 }) {
  return (
    <span style={{position: 'relative', display: 'inline-block'}}>
      <span style={{
        fontFamily: FIN.display, fontWeight: weight, fontSize: size, color,
        letterSpacing: '-0.3px',
      }}>{children}</span>
      <span style={{
        position: 'absolute', top: '52%', left: -3, right: -3, height: 2.5,
        background: lineColor, transform: 'rotate(-5deg)',
      }} />
    </span>
  );
}

// Slim mustard highlight — under a display number
function MustardHighlight({ children, opacity = 0.85, style = {} }) {
  return (
    <span style={{position: 'relative', display: 'inline-block', ...style}}>
      <span style={{
        position: 'absolute', left: -2, right: -2, bottom: 1, height: '32%',
        background: FIN.mustard, zIndex: 0, opacity,
      }} />
      <span style={{position: 'relative', zIndex: 1}}>{children}</span>
    </span>
  );
}

// Display number — Heebo 800, tight tracking
function Display({ children, size = 32, color = FIN.ink, style = {} }) {
  return (
    <span style={{
      fontFamily: FIN.display, fontWeight: 800,
      fontSize: size, color,
      letterSpacing: size > 30 ? '-1.2px' : '-0.5px',
      lineHeight: 1,
      ...style,
    }}>{children}</span>
  );
}

// Kicker — uppercase mono label
function Kicker({ children, color = FIN.ink70, style = {} }) {
  return (
    <div style={{
      fontFamily: FIN.mono, fontSize: 10, color,
      letterSpacing: '0.12em', fontWeight: 600,
      textTransform: 'uppercase',
      ...style,
    }}>{children}</div>
  );
}

// ── BUTTONS ────────────────────────────────────────────────────────────
function PrimaryButton({ children, arrow = false, style = {} }) {
  return (
    <div className="fin-rtl" style={{
      background: FIN.ink, color: FIN.cream,
      fontFamily: FIN.heb, fontWeight: 700, fontSize: 14,
      padding: '13px 20px', borderRadius: 999,
      position: 'relative',
      textAlign: 'center',
      ...style,
    }}>
      {arrow && (
        <span style={{
          position: 'absolute', left: 20, top: '50%', transform: 'translateY(-50%)',
          fontFamily: FIN.sora, fontSize: 14, fontWeight: 800, color: FIN.mustard,
        }}>←</span>
      )}
      <span>{children}</span>
    </div>
  );
}

function GhostButton({ children, style = {} }) {
  return (
    <div className="fin-rtl" style={{
      background: 'transparent', color: FIN.ink,
      fontFamily: FIN.heb, fontWeight: 500, fontSize: 13,
      padding: '12px 18px', borderRadius: 999,
      border: `1.5px solid ${FIN.ink}`,
      textAlign: 'center',
      ...style,
    }}>{children}</div>
  );
}

// Two-button footer row — wireframe pattern (ghost left, primary right)
function FooterButtons({ ghost, primary, ghostFlex = 1, primaryFlex = 1.4 }) {
  return (
    <div className="fin-rtl" style={{
      padding: '10px 14px 14px', flexShrink: 0,
      display: 'flex', gap: 8, borderTop: `1px solid ${FIN.ink08}`,
      background: FIN.cream,
    }}>
      <GhostButton style={{flex: ghostFlex}}>{ghost}</GhostButton>
      <PrimaryButton arrow style={{flex: primaryFlex, padding: '12px 18px'}}>{primary}</PrimaryButton>
    </div>
  );
}

// Single full-width button footer
function SingleFooter({ children, arrow = true, padded = true }) {
  return (
    <div className="fin-rtl" style={{
      padding: padded ? '10px 14px 14px' : '0', flexShrink: 0,
      borderTop: `1px solid ${FIN.ink08}`,
      background: FIN.cream,
    }}>
      <PrimaryButton arrow={arrow}>{children}</PrimaryButton>
    </div>
  );
}

// ── PRODUCT EVIDENCE CARD ──────────────────────────────────────────────
// Used in chat for individual product overcharges
function EvidenceProductCard({
  name, paid, fair, pct,
  stampText = null,
  stampColor = FIN.red,
  showVerdict = true,
  evidenceNum = null,
  overcharge = null,  // optional explicit +₪x.xx header
  compact = false,
}) {
  return (
    <EvidenceBubble style={{padding: 0, overflow: 'visible', maxWidth: '92%'}}>
      {/* Header strip */}
      {(evidenceNum != null || overcharge != null) && (
        <div style={{
          background: FIN.ink, color: FIN.cream,
          padding: '6px 12px',
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          fontFamily: FIN.mono, fontSize: 10, letterSpacing: '0.1em', fontWeight: 600,
          borderTopRightRadius: 2, borderTopLeftRadius: 14,
        }}>
          <span>{evidenceNum != null ? `ראיה ${String(evidenceNum).padStart(2, '0')}` : ''}</span>
          {overcharge != null && <span style={{color: FIN.mustard}}>+₪{overcharge}</span>}
        </div>
      )}

      <div style={{padding: compact ? '10px 12px 12px' : '14px 14px 16px'}}>
        <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: compact ? 14 : 16, color: FIN.ink, lineHeight: 1.2, letterSpacing: '-0.2px'}}>
          {name}
        </div>

        {showVerdict && pct != null && (
          <div style={{marginTop: 10, display: 'flex', alignItems: 'baseline', gap: 8}}>
            <Display size={36} color={FIN.red}>+{pct}%</Display>
            <div style={{fontFamily: FIN.heb, fontSize: 11, color: FIN.ink70, fontWeight: 500, lineHeight: 1.35}}>
              מעל המחיר<br/>ההוגן
            </div>
          </div>
        )}

        {(paid != null || fair != null) && (
          <div style={{
            marginTop: showVerdict ? 12 : 10,
            paddingTop: 10, borderTop: `1px solid ${FIN.ink15}`,
            display: 'flex', justifyContent: 'space-between',
          }}>
            <div>
              <Kicker color={FIN.ink50}>שילמת</Kicker>
              <div style={{marginTop: 3}}>
                <StruckPrice size={17}>₪{paid}</StruckPrice>
              </div>
            </div>
            <div>
              <Kicker color={FIN.ink50}>הוגן</Kicker>
              <div style={{marginTop: 3}}>
                <Display size={17}>₪{fair}</Display>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Stamp overlay */}
      {stampText && (
        <div style={{position: 'absolute', top: 22, left: -10}}>
          <Stamp color={stampColor} rotate={-9} size={10}>{stampText}</Stamp>
        </div>
      )}
    </EvidenceBubble>
  );
}

// ── RECEIPT PLACEHOLDER (illustrative) ─────────────────────────────────
function ReceiptVisual({ width = 120, height = 180 }) {
  return (
    <div style={{
      width, height, background: FIN.paper,
      border: `1.5px solid ${FIN.ink}`, borderRadius: 2,
      padding: 10, boxSizing: 'border-box',
      display: 'flex', flexDirection: 'column', gap: 5,
      boxShadow: '0 2px 6px rgba(0,0,0,0.1)', transform: 'rotate(-3deg)',
    }}>
      <div style={{height: 8, width: '60%', background: FIN.ink, borderRadius: 1}} />
      <div style={{height: 1, background: FIN.ink15, margin: '2px 0'}} />
      {Array.from({length: 7}).map((_, i) => (
        <div key={i} style={{display: 'flex', gap: 4}}>
          <div style={{flex: 1, height: 3, background: FIN.ink30, borderRadius: 1}} />
          <div style={{width: 18, height: 3, background: FIN.ink50, borderRadius: 1}} />
        </div>
      ))}
      <div style={{height: 1, background: FIN.ink15, margin: '4px 0'}} />
      <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
        <div style={{height: 4, width: 24, background: FIN.ink70, borderRadius: 1}} />
        <div style={{height: 8, width: 36, background: FIN.ink, borderRadius: 1}} />
      </div>
    </div>
  );
}

// ── EXPORTS ────────────────────────────────────────────────────────────
Object.assign(window, {
  FIN,
  FinPhone, MeitalDot, FinHeader,
  MBubble, EvidenceBubble, UBubble, DayDivider,
  Stamp, StruckPrice, MustardHighlight, Display, Kicker,
  PrimaryButton, GhostButton, FooterButtons, SingleFooter,
  EvidenceProductCard, ReceiptVisual,
});
