// ════════════════════════════════════════════════════════════════════════
//  FINAL · SECTION 1 · ENTRY & UPLOAD
//   A. Landing      — SEO + composer-as-CTA
//   B. Upload       — camera/gallery picker
//   C. Preview      — confirm or retake
//   D. OCR          — processing with step list
// ════════════════════════════════════════════════════════════════════════

// ── A · LANDING ─────────────────────────────────────────────────────────
function FinLanding() {
  return (
    <FinPhone>
      {/* Brand bar */}
      <div className="fin-rtl" style={{
        padding: '8px 22px 6px', display: 'flex', alignItems: 'center', gap: 10,
        flexShrink: 0,
      }}>
        <MeitalDot size={32} />
        <div style={{flex: 1}}>
          <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: 14, color: FIN.ink}}>מיטל</div>
          <div style={{fontFamily: FIN.heb, fontSize: 10, color: FIN.ink70, fontWeight: 500}}>מכסחת המחירים</div>
        </div>
        <div style={{fontFamily: FIN.heb, fontSize: 11, color: FIN.ink70, fontWeight: 500}}>איך זה עובד</div>
      </div>

      {/* Conversation */}
      <div className="fin-rtl fin-scroll-hide" style={{
        flex: 1, overflow: 'hidden', padding: '8px 14px 4px',
        display: 'flex', flexDirection: 'column', gap: 8,
      }}>
        <DayDivider>היום</DayDivider>

        <MBubble>היי 👋</MBubble>
        <MBubble>אני מיטל. אני חושפת לך כמה את משלמת מיותר בסופר.</MBubble>

        {/* Sample receipt evidence */}
        <EvidenceBubble style={{marginTop: 2, padding: '14px 16px'}}>
          <Kicker style={{marginBottom: 6}}>קבלה לדוגמה · שופרסל</Kicker>

          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'}}>
            <div style={{fontFamily: FIN.heb, fontSize: 13, color: FIN.ink70, fontWeight: 500}}>שילמת</div>
            <StruckPrice size={17}>₪247.80</StruckPrice>
          </div>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 6}}>
            <div style={{fontFamily: FIN.heb, fontSize: 13, color: FIN.ink70, fontWeight: 500}}>היה צריך</div>
            <Display size={17}>₪194.20</Display>
          </div>

          <div style={{
            marginTop: 10, paddingTop: 10, borderTop: `1.5px solid ${FIN.ink}`,
            display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
          }}>
            <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: 13, color: FIN.ink}}>גנבו לך</div>
            <MustardHighlight>
              <Display size={24}>₪53.60</Display>
            </MustardHighlight>
          </div>

          <div style={{position: 'absolute', top: -10, left: -10}}>
            <Stamp rotate={-10} size={10}>שוד יום</Stamp>
          </div>
        </EvidenceBubble>

        <MBubble style={{maxWidth: '80%', marginTop: 2}}>
          תרצי שאעשה את זה גם לקבלה שלך? 👀
        </MBubble>
      </div>

      {/* Composer-as-CTA */}
      <div style={{padding: '10px 14px 14px', flexShrink: 0}}>
        <div className="fin-rtl" style={{
          background: FIN.ink, padding: '6px 22px 6px 6px',
          borderRadius: 999, display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <div style={{fontFamily: FIN.heb, fontWeight: 600, fontSize: 14, color: FIN.cream, flex: 1}}>
            שלחי לי קבלה
          </div>
          <div style={{
            width: 40, height: 40, borderRadius: '50%', background: FIN.mustard, color: FIN.ink,
            display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18,
          }}>📷</div>
        </div>
        <div style={{
          fontFamily: FIN.mono, fontSize: 10, color: FIN.ink50, fontWeight: 500,
          textAlign: 'center', marginTop: 8, letterSpacing: '0.06em',
        }}>
          אנונימי · ללא הרשמה · 30 שניות
        </div>
      </div>
    </FinPhone>
  );
}

// ── B · UPLOAD PICKER ───────────────────────────────────────────────────
function FinUpload() {
  return (
    <FinPhone>
      <div className="fin-rtl" style={{
        padding: '10px 18px', display: 'flex', alignItems: 'center', gap: 12,
        flexShrink: 0, borderBottom: `1px solid ${FIN.ink08}`,
      }}>
        <div style={{fontFamily: FIN.sora, fontSize: 18, color: FIN.ink70, fontWeight: 400, transform: 'scaleX(-1)'}}>‹</div>
        <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: 15, color: FIN.ink, flex: 1, textAlign: 'center'}}>
          העלאת קבלה
        </div>
        <div style={{width: 18}} />
      </div>

      <div className="fin-rtl" style={{
        flex: 1, padding: '20px 18px', display: 'flex', flexDirection: 'column', gap: 14,
      }}>
        <div style={{textAlign: 'center'}}>
          <Kicker color={FIN.ink50}>שלב 1 מתוך 3</Kicker>
          <div style={{fontFamily: FIN.display, fontWeight: 800, fontSize: 22, color: FIN.ink, marginTop: 6, letterSpacing: '-0.5px'}}>
            איך נעלה את הקבלה?
          </div>
        </div>

        {/* Primary tile — camera */}
        <div style={{
          background: FIN.ink, color: FIN.cream,
          borderRadius: 16, padding: '20px 18px',
          display: 'flex', alignItems: 'center', gap: 14,
          marginTop: 4,
        }}>
          <div style={{
            width: 52, height: 52, borderRadius: 12,
            background: FIN.mustard, color: FIN.ink,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 24, flexShrink: 0,
          }}>📷</div>
          <div style={{flex: 1}}>
            <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: 16}}>צילום קבלה</div>
            <div style={{fontFamily: FIN.heb, fontSize: 12, color: 'rgba(251,248,241,0.7)', marginTop: 2, fontWeight: 500}}>
              מצלמת המכשיר · הכי מהיר
            </div>
          </div>
          <span style={{fontFamily: FIN.sora, fontSize: 18, color: FIN.mustard, fontWeight: 800}}>←</span>
        </div>

        {/* Secondary tile — gallery */}
        <div style={{
          background: FIN.cream, color: FIN.ink,
          border: `1.5px solid ${FIN.ink}`,
          borderRadius: 16, padding: '16px 18px',
          display: 'flex', alignItems: 'center', gap: 14,
        }}>
          <div style={{
            width: 44, height: 44, borderRadius: 10,
            background: FIN.creamDeep,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 20, flexShrink: 0,
          }}>🖼️</div>
          <div style={{flex: 1}}>
            <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: 15}}>בחירה מהגלריה</div>
            <div style={{fontFamily: FIN.heb, fontSize: 11, color: FIN.ink70, marginTop: 2, fontWeight: 500}}>
              אם כבר צילמת
            </div>
          </div>
        </div>

        <div style={{flex: 1}} />

        {/* Tip card */}
        <EvidenceBubble style={{padding: '12px 14px', maxWidth: '100%'}}>
          <div style={{display: 'flex', gap: 8, alignItems: 'flex-start'}}>
            <div style={{fontSize: 16, flexShrink: 0, lineHeight: 1.2}}>💡</div>
            <div>
              <Kicker style={{marginBottom: 4}}>טיפ</Kicker>
              <div style={{fontFamily: FIN.heb, fontSize: 12, color: FIN.ink, fontWeight: 500, lineHeight: 1.5}}>
                ודאי שכל הקבלה נראית, האור טוב, והטקסט חד. ככל שאת מצלמת טוב יותר — אני אדייקת יותר.
              </div>
            </div>
          </div>
        </EvidenceBubble>
      </div>
    </FinPhone>
  );
}

// ── C · UPLOAD PREVIEW ──────────────────────────────────────────────────
function FinPreview() {
  return (
    <FinPhone>
      <div className="fin-rtl" style={{
        padding: '10px 18px', display: 'flex', alignItems: 'center', gap: 12,
        flexShrink: 0, borderBottom: `1px solid ${FIN.ink08}`,
      }}>
        <div style={{fontFamily: FIN.sora, fontSize: 18, color: FIN.ink70, fontWeight: 400, transform: 'scaleX(-1)'}}>‹</div>
        <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: 15, color: FIN.ink, flex: 1, textAlign: 'center'}}>
          תצוגה מקדימה
        </div>
        <div style={{width: 18}} />
      </div>

      <div className="fin-rtl" style={{
        flex: 1, padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: 12,
      }}>
        <div style={{textAlign: 'center'}}>
          <Kicker color={FIN.ink50}>שלב 2 מתוך 3</Kicker>
          <div style={{fontFamily: FIN.display, fontWeight: 800, fontSize: 19, color: FIN.ink, marginTop: 6, letterSpacing: '-0.4px'}}>
            הקבלה ברורה?
          </div>
        </div>

        {/* Receipt preview frame */}
        <div style={{
          flex: 1,
          border: `2px solid ${FIN.ink}`,
          borderRadius: 16,
          background: FIN.creamDeep,
          padding: 18,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          position: 'relative',
        }}>
          {/* Corner brackets */}
          {[
            {top: 8, right: 8, br: '1.5px solid', bb: 'none', bt: '1.5px solid', bl: 'none'},
            {top: 8, left: 8, bl: '1.5px solid', bb: 'none', bt: '1.5px solid', br: 'none'},
            {bottom: 8, right: 8, br: '1.5px solid', bt: 'none', bb: '1.5px solid', bl: 'none'},
            {bottom: 8, left: 8, bl: '1.5px solid', bt: 'none', bb: '1.5px solid', br: 'none'},
          ].map((p, i) => (
            <div key={i} style={{
              position: 'absolute',
              top: p.top, right: p.right, bottom: p.bottom, left: p.left,
              width: 14, height: 14,
              borderTop: p.bt && `${FIN.ink}`.includes('#') ? (p.bt === 'none' ? 'none' : `${p.bt} ${FIN.ink}`) : 'none',
              borderRight: p.br === 'none' ? 'none' : `1.5px solid ${FIN.ink}`,
              borderBottom: p.bb === 'none' ? 'none' : `1.5px solid ${FIN.ink}`,
              borderLeft: p.bl === 'none' ? 'none' : `1.5px solid ${FIN.ink}`,
            }} />
          ))}

          <ReceiptVisual />

          <div style={{
            position: 'absolute', top: 12, left: 12,
            background: FIN.ink, color: FIN.cream,
            fontFamily: FIN.mono, fontSize: 9, fontWeight: 600,
            padding: '3px 7px', letterSpacing: '0.1em',
          }}>
            הקבלה שלך
          </div>
        </div>

        <div style={{
          fontFamily: FIN.heb, fontSize: 12, color: FIN.ink70,
          textAlign: 'center', lineHeight: 1.4, fontWeight: 500,
        }}>
          אם הטקסט מטושטש או חתוך — תצלמי שוב.
        </div>
      </div>

      <FooterButtons ghost="צילום מחדש" primary="ניתוח" ghostFlex={1} primaryFlex={1.3} />
    </FinPhone>
  );
}

// ── D · OCR PROCESSING ──────────────────────────────────────────────────
function FinOCR() {
  const steps = [
    {label: 'קוראת את הקבלה', state: 'done'},
    {label: 'מזהה את המוצרים', state: 'active'},
    {label: 'משווה ל־32 רשתות', state: 'pending'},
    {label: 'מחשבת את מס הפראייר', state: 'pending'},
  ];

  return (
    <FinPhone>
      <FinHeader subtitle="עובדת על זה..." />

      <div className="fin-rtl" style={{
        flex: 1, padding: '20px 18px',
        display: 'flex', flexDirection: 'column', gap: 18,
        alignItems: 'center', justifyContent: 'center',
      }}>
        {/* Pulsing avatar */}
        <div style={{position: 'relative', width: 72, height: 72}}>
          <div style={{
            position: 'absolute', inset: -8,
            border: `2px solid ${FIN.mustard}`, borderRadius: '50%',
            opacity: 0.4,
          }} />
          <div style={{
            position: 'absolute', inset: -16,
            border: `1.5px solid ${FIN.mustard}`, borderRadius: '50%',
            opacity: 0.2,
          }} />
          <MeitalDot size={72} />
        </div>

        <div style={{textAlign: 'center'}}>
          <Kicker color={FIN.ink50}>סבלנות</Kicker>
          <div style={{fontFamily: FIN.display, fontWeight: 800, fontSize: 22, color: FIN.ink, marginTop: 6, letterSpacing: '-0.5px'}}>
            רגע, אני קוראת...
          </div>
          <div style={{fontFamily: FIN.heb, fontSize: 12, color: FIN.ink70, marginTop: 8, fontWeight: 500, lineHeight: 1.5}}>
            עוברת על כל פריט בקבלה<br/>ומשווה מחירים בזמן אמת
          </div>
        </div>

        {/* Step list */}
        <div style={{width: '85%', display: 'flex', flexDirection: 'column', gap: 12, marginTop: 4}}>
          {steps.map((s, i) => (
            <div key={i} style={{display: 'flex', alignItems: 'center', gap: 10}}>
              <div style={{
                width: 18, height: 18, borderRadius: '50%',
                border: `2px solid ${s.state === 'pending' ? FIN.ink30 : FIN.ink}`,
                background: s.state === 'done' ? FIN.ink : (s.state === 'active' ? FIN.mustard : 'transparent'),
                position: 'relative', flexShrink: 0,
              }}>
                {s.state === 'done' && (
                  <div style={{
                    position: 'absolute', inset: 3,
                    borderBottom: `2px solid ${FIN.cream}`,
                    borderLeft: `2px solid ${FIN.cream}`,
                    transform: 'rotate(-45deg) translate(1px, -1px)',
                  }} />
                )}
              </div>
              <div style={{
                flex: 1,
                fontFamily: FIN.heb, fontSize: 13, fontWeight: s.state === 'active' ? 700 : 500,
                color: s.state === 'pending' ? FIN.ink50 : FIN.ink,
              }}>{s.label}</div>
              {s.state === 'active' && (
                <Kicker color={FIN.ink70} style={{fontSize: 9}}>פועלת</Kicker>
              )}
            </div>
          ))}
        </div>

        <div style={{
          fontFamily: FIN.mono, fontSize: 10, color: FIN.ink50, fontWeight: 500,
          letterSpacing: '0.08em', marginTop: 4,
        }}>
          ~ 5–10 שניות
        </div>
      </div>
    </FinPhone>
  );
}

Object.assign(window, { FinLanding, FinUpload, FinPreview, FinOCR });
