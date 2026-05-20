// ════════════════════════════════════════════════════════════════════════
//  FINAL · SECTION 3 · SUMMARY & SHARE
//   A. Frayer Tax final summary (yearly projection + top 5 offenders)
//   B. Share — inline message (Meital sends the PNG in chat)
//   C. Share — bottom sheet modal
//   D. The PNG itself (1080×1350 shareable graphic)
//   E. Restart screen
// ════════════════════════════════════════════════════════════════════════

// ── A · FRAYER TAX FINAL SUMMARY ───────────────────────────────────────
function FinFrayerSummary() {
  const offenders = [
    {n: 'קורנפלקס תלמה',     pct: 67, d: 9.20},
    {n: 'שמן זית קולומלה',   pct: 42, d: 14.50},
    {n: 'שמפו הד אנד שולדרס', pct: 38, d: 8.30},
    {n: 'פסטה ברילה',        pct: 28, d: 6.10},
    {n: 'גבינה צהובה תנובה',  pct: 19, d: 5.40},
  ];
  const maxPct = 70;

  return (
    <FinPhone>
      <FinHeader subtitle="סיכום הקבלה" showClose compact />

      <div className="fin-rtl fin-scroll-hide" style={{
        flex: 1, overflowY: 'auto', padding: '12px 14px',
        display: 'flex', flexDirection: 'column', gap: 8,
      }}>
        <MBubble>סיימתי לעבור על הכל.</MBubble>
        <MBubble>תשבי?</MBubble>

        {/* Yearly projection — the headline */}
        <EvidenceBubble style={{padding: '16px 18px', maxWidth: '94%'}}>
          <Kicker>תחזית שנתית</Kicker>
          <div style={{
            fontFamily: FIN.heb, fontWeight: 600, fontSize: 13,
            color: FIN.ink70, marginTop: 4, lineHeight: 1.4,
          }}>
            בקצב הזה גונבים ממך
          </div>
          <div style={{marginTop: 8}}>
            <MustardHighlight>
              <Display size={42}>₪2,860</Display>
            </MustardHighlight>
            <span style={{
              fontFamily: FIN.heb, fontSize: 13, color: FIN.ink70,
              fontWeight: 500, marginRight: 8,
            }}>בשנה</span>
          </div>

          <div style={{position: 'absolute', top: -12, left: -10}}>
            <Stamp rotate={-8} size={10}>בכל שנה</Stamp>
          </div>
        </EvidenceBubble>

        <MBubble style={{maxWidth: '88%'}}>
          זה חופשה ביוון. או ביטוח רכב. או חודשיים של ארנונה 😮‍💨
        </MBubble>

        {/* This receipt total */}
        <MBubble>
          <Kicker color="rgba(251,248,241,0.6)" style={{fontSize: 9}}>בקבלה הזו לבד</Kicker>
          <div style={{marginTop: 4}}>
            <Display size={22} color={FIN.cream}>+₪53.60</Display>
          </div>
        </MBubble>

        {/* Top 5 offenders */}
        <EvidenceBubble style={{padding: 0, maxWidth: '96%', overflow: 'hidden'}}>
          <div style={{
            background: FIN.ink, color: FIN.cream,
            padding: '7px 12px',
            display: 'flex', justifyContent: 'space-between',
            fontFamily: FIN.mono, fontSize: 10, letterSpacing: '0.1em', fontWeight: 600,
            borderTopRightRadius: 2, borderTopLeftRadius: 14,
          }}>
            <span>5 הפשעים</span>
            <span style={{color: FIN.mustard}}>לפי חומרה</span>
          </div>
          <div>
            {offenders.map((p, i) => {
              const barW = (p.pct / maxPct) * 100;
              return (
                <div key={i} style={{
                  position: 'relative',
                  padding: '9px 12px',
                  borderTop: i > 0 ? `1px solid ${FIN.ink15}` : 'none',
                }}>
                  <div style={{
                    position: 'absolute', top: 0, right: 0, bottom: 0,
                    width: `${barW}%`,
                    background: FIN.mustardSoft,
                  }} />
                  <div style={{
                    position: 'relative',
                    display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
                  }}>
                    <div style={{display: 'flex', alignItems: 'baseline', gap: 8}}>
                      <div style={{fontFamily: FIN.mono, fontSize: 10, color: FIN.ink50, fontWeight: 600}}>
                        0{i+1}
                      </div>
                      <div style={{fontFamily: FIN.heb, fontWeight: 600, fontSize: 13, color: FIN.ink}}>
                        {p.n}
                      </div>
                    </div>
                    <div style={{display: 'flex', alignItems: 'baseline', gap: 8}}>
                      <Display size={13} color={FIN.ink}>+₪{p.d.toFixed(2)}</Display>
                      <Display size={13} color={FIN.red}>+{p.pct}%</Display>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </EvidenceBubble>

        <MBubble>נשתף את החברות שלך? אולי גם הן צריכות לדעת 💛</MBubble>
      </div>

      {/* Two-button CTA: scan another + share */}
      <div className="fin-rtl" style={{
        padding: '10px 14px 14px', flexShrink: 0,
        display: 'flex', gap: 8,
        borderTop: `1px solid ${FIN.ink08}`, background: FIN.cream,
      }}>
        <GhostButton style={{flex: 1, textAlign: 'center'}}>קבלה אחרת</GhostButton>
        <PrimaryButton arrow style={{flex: 1.5, padding: '12px 18px'}}>שתפי את זה</PrimaryButton>
      </div>
    </FinPhone>
  );
}

// ── B · SHARE — INLINE (Meital sends the PNG) ──────────────────────────
function FinShareInline() {
  return (
    <FinPhone>
      <FinHeader subtitle="סיימנו" showClose compact />

      <div className="fin-rtl fin-scroll-hide" style={{
        flex: 1, overflowY: 'auto', padding: '12px 14px',
        display: 'flex', flexDirection: 'column', gap: 8,
      }}>
        <MBubble>הנה התמונה. שלחי אותה לקבוצה 💛</MBubble>

        {/* PNG preview card sent as Meital "image attachment" */}
        <div style={{alignSelf: 'flex-start', maxWidth: '78%', width: '100%'}}>
          <SharePNGPreview small />

          <div style={{display: 'flex', gap: 6, marginTop: 8}}>
            <div style={{
              flex: 1, background: 'transparent', color: FIN.ink,
              border: `1.5px solid ${FIN.ink}`, borderRadius: 999,
              padding: '8px 12px', fontFamily: FIN.heb, fontWeight: 500, fontSize: 11,
              textAlign: 'center',
            }}>שמירה</div>
            <div style={{
              flex: 1, background: FIN.ink, color: FIN.cream,
              borderRadius: 999, padding: '8px 12px',
              fontFamily: FIN.heb, fontWeight: 700, fontSize: 11,
              textAlign: 'center',
            }}>וואטסאפ ←</div>
          </div>
        </div>

        <MBubble style={{marginTop: 6}}>
          אם יש לך עוד קבלה — נשמח להמשיך 👀
        </MBubble>
      </div>

      <FooterButtons ghost="סיימתי" primary="קבלה חדשה" />
    </FinPhone>
  );
}

// ── C · SHARE — BOTTOM SHEET MODAL ────────────────────────────────────
function FinShareModal() {
  return (
    <FinPhone>
      {/* dimmed background */}
      <FinHeader subtitle="סיכום הקבלה" showClose compact />
      <div className="fin-rtl" style={{flex: 1, opacity: 0.35, padding: 12, position: 'relative'}}>
        <MBubble>סיימתי לעבור על הכל.</MBubble>
        <div style={{height: 8}} />
        <EvidenceBubble style={{padding: '14px 16px'}}>
          <Kicker>תחזית שנתית</Kicker>
          <div style={{marginTop: 8}}>
            <Display size={36}>₪2,860</Display>
          </div>
        </EvidenceBubble>
      </div>

      {/* Modal overlay */}
      <div style={{
        position: 'absolute', inset: 0, background: 'rgba(29,29,31,0.45)',
        display: 'flex', alignItems: 'flex-end', zIndex: 40,
      }}>
        <div className="fin-rtl" style={{
          background: FIN.cream, width: '100%',
          borderTopLeftRadius: 24, borderTopRightRadius: 24,
          padding: '14px 18px 22px', boxSizing: 'border-box',
          display: 'flex', flexDirection: 'column', gap: 12,
          boxShadow: '0 -8px 24px rgba(0,0,0,0.18)',
        }}>
          <div style={{
            width: 40, height: 4, background: FIN.ink15,
            borderRadius: 2, alignSelf: 'center',
          }} />

          <div>
            <Kicker color={FIN.ink50}>שיתוף</Kicker>
            <div style={{fontFamily: FIN.display, fontWeight: 800, fontSize: 20, color: FIN.ink, marginTop: 4, letterSpacing: '-0.4px'}}>
              שלחי את העדות
            </div>
          </div>

          {/* PNG preview */}
          <SharePNGPreview small />

          {/* Share targets */}
          <div style={{display: 'flex', gap: 6}}>
            {[
              {label: 'וואטסאפ', icon: '💬', primary: true},
              {label: 'הורדה',  icon: '↓'},
              {label: 'העתקה',  icon: '⧉'},
            ].map((t, i) => (
              <div key={i} style={{
                flex: 1, borderRadius: 12,
                padding: '12px 6px', textAlign: 'center',
                background: t.primary ? FIN.ink : FIN.cream,
                color: t.primary ? FIN.cream : FIN.ink,
                border: t.primary ? 'none' : `1.5px solid ${FIN.ink}`,
              }}>
                <div style={{fontSize: 18, marginBottom: 4}}>{t.icon}</div>
                <div style={{fontFamily: FIN.heb, fontWeight: 600, fontSize: 11}}>{t.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </FinPhone>
  );
}

// ── D · THE PNG ITSELF (1080×1350 ratio, shown at 320×400) ─────────────
function SharePNGPreview({ small = false }) {
  // Used as embedded preview inside share screens
  const scale = small ? 0.62 : 1;
  return (
    <div style={{
      width: small ? undefined : 320,
      aspectRatio: '4/5',
      background: FIN.cream,
      border: `2px solid ${FIN.ink}`,
      borderRadius: 8,
      padding: small ? 12 : 20,
      boxSizing: 'border-box',
      display: 'flex', flexDirection: 'column', gap: small ? 6 : 10,
      direction: 'rtl', position: 'relative',
      overflow: 'hidden',
    }}>
      {/* Brand row */}
      <div style={{display: 'flex', alignItems: 'center', gap: 6}}>
        <MeitalDot size={small ? 22 : 28} />
        <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: small ? 11 : 14, color: FIN.ink}}>
          מיטל מכסחת המחירים
        </div>
      </div>

      {/* Kicker */}
      <Kicker style={{fontSize: small ? 8 : 10, marginTop: small ? 4 : 8}}>
        סרקתי קבלה מ־<span style={{color: FIN.ink, fontWeight: 700}}>שופרסל</span>
      </Kicker>

      {/* The big number */}
      <div style={{
        border: `1.5px solid ${FIN.ink}`,
        padding: small ? '10px 8px' : '18px 12px',
        textAlign: 'center', position: 'relative',
        marginTop: small ? 2 : 4,
      }}>
        <Kicker style={{fontSize: small ? 8 : 10}}>גנבו ממני</Kicker>
        <div style={{marginTop: small ? 4 : 8}}>
          <MustardHighlight>
            <Display size={small ? 28 : 48} color={FIN.ink}>₪53.60</Display>
          </MustardHighlight>
        </div>
        <div style={{
          fontFamily: FIN.heb, fontSize: small ? 9 : 12,
          color: FIN.ink70, marginTop: small ? 4 : 6, fontWeight: 500,
        }}>
          21.6% יותר ממה שצריך
        </div>

        <div style={{position: 'absolute', top: small ? -8 : -12, left: small ? -6 : -10}}>
          <Stamp rotate={-9} size={small ? 8 : 12}>שוד יום</Stamp>
        </div>
      </div>

      {/* Top offenders */}
      <div style={{display: 'flex', flexDirection: 'column', gap: small ? 3 : 6, marginTop: small ? 2 : 4}}>
        {[
          {n: 'קורנפלקס תלמה',   d: 9.20},
          {n: 'שמן זית קולומלה', d: 14.50},
          {n: 'שמפו הד אנד שולדרס', d: 8.30},
        ].map((p, i) => (
          <div key={i} style={{
            display: 'flex', justifyContent: 'space-between',
            fontFamily: FIN.heb, fontSize: small ? 9 : 12, fontWeight: 500,
            color: FIN.ink,
          }}>
            <span>{p.n}</span>
            <Display size={small ? 9 : 12} color={FIN.red}>+₪{p.d.toFixed(2)}</Display>
          </div>
        ))}
      </div>

      <div style={{flex: 1}} />

      {/* Footer CTA */}
      <div style={{
        textAlign: 'center', padding: small ? '5px 0 0' : '8px 0 0',
        borderTop: `1.5px solid ${FIN.ink}`,
        fontFamily: FIN.mono, fontSize: small ? 8 : 11, fontWeight: 600,
        color: FIN.ink, letterSpacing: '0.08em',
      }}>
        בדקי את שלך → meital.app
      </div>
    </div>
  );
}

function FinPNGShare() {
  // Standalone full-size PNG for showcase (the 1080×1350 export)
  return (
    <div style={{
      width: 320, padding: 0, background: FIN.creamDeep,
      borderRadius: 12, overflow: 'hidden',
    }}>
      <SharePNGPreview />
    </div>
  );
}

// ── E · RESTART ────────────────────────────────────────────────────────
function FinRestart() {
  return (
    <FinPhone>
      <div className="fin-rtl" style={{
        flex: 1, padding: '32px 22px',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 18,
      }}>
        <div style={{
          width: 72, height: 72, borderRadius: '50%',
          background: FIN.ink, color: FIN.mustard,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 32, fontFamily: FIN.sora, fontWeight: 800,
        }}>↻</div>

        <div style={{textAlign: 'center'}}>
          <Kicker color={FIN.ink50}>סבב נוסף</Kicker>
          <div style={{fontFamily: FIN.display, fontWeight: 800, fontSize: 26, color: FIN.ink, marginTop: 6, letterSpacing: '-0.6px'}}>
            עוד קבלה?
          </div>
          <div style={{fontFamily: FIN.heb, fontSize: 13, color: FIN.ink70, marginTop: 8, fontWeight: 500, lineHeight: 1.6, maxWidth: 260}}>
            יש לך עוד קבלות בארנק?<br/>בואי נבדוק כמה את משלמת באמת.
          </div>
        </div>

        {/* Mini stat — what we already found */}
        <EvidenceBubble style={{padding: '12px 16px', maxWidth: '100%', alignSelf: 'stretch'}}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <Kicker>עד עכשיו חשפתי</Kicker>
            <MustardHighlight>
              <Display size={20}>₪53.60</Display>
            </MustardHighlight>
          </div>
        </EvidenceBubble>

        <div style={{flex: 1}} />

        <div style={{width: '100%', display: 'flex', flexDirection: 'column', gap: 10}}>
          <PrimaryButton arrow>📷 צלמי קבלה חדשה</PrimaryButton>
          <GhostButton style={{textAlign: 'center'}}>חזרה לסיכום</GhostButton>
        </div>
      </div>
    </FinPhone>
  );
}

Object.assign(window, {
  FinFrayerSummary, FinShareInline, FinShareModal, FinPNGShare, FinRestart, SharePNGPreview,
});
