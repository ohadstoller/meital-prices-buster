// Screens 3: Frayer Tax summary, Share (3 variants), PNG infographic, Restart, Errors

// ── Frayer Tax final summary ──
function ScreenFrayerSummary() {
  return (
    <Bezel>
      <ChatHeader />
      <div className="wf-rtl" style={{flex: 1, overflowY: 'auto', padding: '14px 14px'}}>
        <div style={{textAlign: 'center', marginBottom: 14}}>
          <div style={{font: `400 11px ${WF.hebFont}`, color: WF.ink70}}>סך הכל בקבלה</div>
          <div style={{font: `800 36px ${WF.font}`, color: WF.ink, lineHeight: 1.1, marginTop: 4}}>₪53.60</div>
          <div style={{font: `600 12px ${WF.hebFont}`, color: WF.ink, marginTop: 2}}>מס פראייר</div>
        </div>

        <div style={{
          background: WF.paper, border: `1.5px solid ${WF.ink}`,
          borderRadius: 10, padding: 12, marginBottom: 12,
        }}>
          <div style={{font: `600 11px ${WF.hebFont}`, color: WF.ink, marginBottom: 8}}>
            5 פריטים שחרגו במיוחד
          </div>
          {[
            {n: 'קורנפלקס תלמה', d: 9.20},
            {n: 'שמן זית קולומלה', d: 14.50},
            {n: 'שמפו הד אנד שולדרס', d: 8.30},
            {n: 'פסטה ברילה', d: 6.10},
            {n: 'גבינה צהובה תנובה', d: 5.40},
          ].map((p, i) => (
            <div key={i} style={{
              display: 'flex', justifyContent: 'space-between',
              padding: '6px 0', borderBottom: i < 4 ? `1px solid ${WF.ink15}` : 'none',
            }}>
              <div style={{font: `500 11px ${WF.hebFont}`, color: WF.ink}}>{p.n}</div>
              <div style={{font: `700 11px ${WF.font}`, color: WF.ink}}>+₪{p.d.toFixed(2)}</div>
            </div>
          ))}
        </div>

        <div style={{
          background: WF.panel, borderRadius: 10, padding: 10,
          font: `400 11px ${WF.hebFont}`, color: WF.ink70, lineHeight: 1.6, marginBottom: 12,
        }}>
          על פני שנה זה <b style={{color: WF.ink}}>~₪2,860 שנתי</b> (בקצב הנוכחי).
          זה חופשה. או ביטוח רכב. את בוחרת.
        </div>
      </div>
      <div style={{padding: '10px 12px', borderTop: `1px solid ${WF.ink15}`, background: WF.paper, display: 'flex', flexDirection: 'column', gap: 6}}>
        <div className="wf-btn wf-btn-primary" style={{font: `700 13px ${WF.hebFont}`}}>
          📤 שתפי את זה בוואטסאפ
        </div>
        <div className="wf-btn wf-btn-ghost" style={{font: `500 11px ${WF.hebFont}`, padding: 8}}>
          סרקי קבלה אחרת
        </div>
      </div>
    </Bezel>
  );
}

// ── Share variants ──
// Variant A: Modal overlay
function ScreenShareModal() {
  return (
    <Bezel>
      {/* Background chat dimmed */}
      <ChatHeader />
      <div className="wf-rtl" style={{flex: 1, padding: 12, position: 'relative', background: WF.bg, opacity: 0.4}}>
        <div className="wf-bubble wf-bubble-meital" style={{margin: '4px 26px', font: `400 11px ${WF.hebFont}`}}>
          לורם איפסום קבלה תקציר...
        </div>
      </div>
      {/* Modal overlay */}
      <div style={{
        position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)',
        display: 'flex', alignItems: 'flex-end', justifyContent: 'center', zIndex: 40,
      }}>
        <div style={{
          background: WF.paper, width: '100%',
          borderTopLeftRadius: 18, borderTopRightRadius: 18,
          padding: '18px 16px 24px', boxSizing: 'border-box',
          display: 'flex', flexDirection: 'column', gap: 12,
          direction: 'rtl',
        }}>
          <div style={{width: 36, height: 4, background: WF.ink15, borderRadius: 2, alignSelf: 'center'}} />
          <div style={{font: `700 14px ${WF.hebFont}`, textAlign: 'center'}}>שתפי את התוצאה</div>
          {/* PNG preview thumbnail */}
          <div className="wf-hatch" style={{
            border: `1.5px solid ${WF.ink30}`, borderRadius: 8,
            aspectRatio: '4/5', display: 'flex', alignItems: 'center', justifyContent: 'center',
            position: 'relative',
          }}>
            <div style={{font: `500 10px ${WF.mono}`, color: WF.ink50}}>PNG PREVIEW</div>
            <div style={{position: 'absolute', top: 6, right: 6}} className="wf-tag">1080×1350</div>
          </div>
          <div style={{display: 'flex', gap: 8}}>
            <div className="wf-btn" style={{flex: 1, font: `500 11px ${WF.hebFont}`, padding: 8}}>הורדה</div>
            <div className="wf-btn wf-btn-primary" style={{flex: 1.4, font: `600 12px ${WF.hebFont}`, padding: 8}}>וואטסאפ ←</div>
          </div>
        </div>
      </div>
    </Bezel>
  );
}

// Variant B: Dedicated full screen
function ScreenShareFullscreen() {
  return (
    <Bezel>
      <div className="wf-rtl" style={{padding: '14px 14px', flex: 1, display: 'flex', flexDirection: 'column', gap: 12}}>
        <div style={{display: 'flex', alignItems: 'center'}}>
          <div style={{font: `400 18px ${WF.font}`, color: WF.ink70}}>×</div>
          <div style={{font: `700 14px ${WF.hebFont}`, flex: 1, textAlign: 'center'}}>שתפי</div>
          <div style={{width: 18}} />
        </div>

        <div className="wf-hatch" style={{
          flex: 1, border: `1.5px solid ${WF.ink30}`, borderRadius: 8,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          position: 'relative', padding: 12,
        }}>
          <div style={{
            background: WF.paper, border: `1px solid ${WF.ink}`, padding: 14,
            width: '100%', maxWidth: 200, aspectRatio: '4/5',
            display: 'flex', flexDirection: 'column', gap: 6,
          }}>
            <div style={{font: `700 9px ${WF.mono}`, color: WF.ink, textAlign: 'center'}}>FRAYER TAX</div>
            <div style={{font: `800 22px ${WF.font}`, color: WF.ink, textAlign: 'center'}}>₪53.60</div>
            <div style={{height: 1, background: WF.ink15}} />
            {Array.from({length: 4}).map((_, i) => (
              <div key={i} style={{display: 'flex', justifyContent: 'space-between', font: `400 8px ${WF.hebFont}`}}>
                <span style={{color: WF.ink70}}>───────</span>
                <span style={{color: WF.ink}}>₪──</span>
              </div>
            ))}
          </div>
          <div style={{position: 'absolute', top: 6, right: 6}} className="wf-tag">PNG</div>
        </div>

        <div style={{display: 'flex', gap: 6, justifyContent: 'space-around'}}>
          {['וואטסאפ', 'הורדה', 'העתקה'].map((t, i) => (
            <div key={i} style={{
              flex: 1, border: `1.5px solid ${WF.ink}`, borderRadius: 8,
              padding: '10px 4px', textAlign: 'center',
              font: `600 11px ${WF.hebFont}`,
              background: i === 0 ? WF.ink : WF.paper,
              color: i === 0 ? WF.paper : WF.ink,
            }}>{t}</div>
          ))}
        </div>
      </div>
    </Bezel>
  );
}

// Variant C: Inline in chat — Meital "sends" the image
function ScreenShareInline() {
  return (
    <Bezel>
      <ChatHeader />
      <ChatScrollPad>
        <MessageRow>הנה התמונה. שלחי אותה לקבוצה.</MessageRow>

        <div style={{margin: '4px 26px 4px 0'}}>
          <div className="wf-hatch" style={{
            border: `1.5px solid ${WF.ink30}`, borderRadius: 12,
            background: WF.paper, padding: 8,
            aspectRatio: '4/5', maxWidth: 160,
            display: 'flex', flexDirection: 'column', gap: 4,
            position: 'relative',
          }}>
            <div style={{font: `700 8px ${WF.mono}`, color: WF.ink, textAlign: 'center'}}>FRAYER TAX</div>
            <div style={{font: `800 18px ${WF.font}`, textAlign: 'center'}}>₪53.60</div>
            <div style={{height: 1, background: WF.ink15}} />
            <div style={{flex: 1}} />
            <div style={{font: `600 7px ${WF.mono}`, color: WF.ink50, textAlign: 'center'}}>meital.app</div>
          </div>
          <div style={{display: 'flex', gap: 6, marginTop: 6}}>
            <div className="wf-btn" style={{flex: 1, padding: 6, font: `500 10px ${WF.hebFont}`}}>שמירה</div>
            <div className="wf-btn wf-btn-primary" style={{flex: 1, padding: 6, font: `600 10px ${WF.hebFont}`}}>שתפי</div>
          </div>
        </div>

        <MessageRow>אם תרצי, אפשר לסרוק עוד קבלה.</MessageRow>
      </ChatScrollPad>
      <ChatInputBar ctaText="קבלה אחרת ↻" muted />
    </Bezel>
  );
}

// ── PNG infographic (the actual shareable image, full size) ──
function PNGInfographic() {
  return (
    <div style={{
      width: 320, height: 400, background: WF.paper, border: `2px solid ${WF.ink}`,
      padding: 22, boxSizing: 'border-box', display: 'flex', flexDirection: 'column',
      gap: 10, direction: 'rtl', position: 'relative',
    }}>
      <div style={{position: 'absolute', top: 8, right: 8}} className="wf-tag">1080×1350 PNG</div>
      <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
        <MeitalAvatar size={28} />
        <div style={{font: `700 13px ${WF.hebFont}`}}>מיטל מכסחת המחירים</div>
      </div>
      <div style={{font: `400 11px ${WF.hebFont}`, color: WF.ink70, marginTop: 4}}>
        סרקתי קבלה מ־<b style={{color: WF.ink}}>שופרסל דיל</b>. ככה זה יצא:
      </div>
      <div style={{
        border: `1.5px solid ${WF.ink}`, padding: 12, marginTop: 4,
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4,
      }}>
        <div style={{font: `400 10px ${WF.hebFont}`, color: WF.ink70}}>מס פראייר</div>
        <div style={{font: `800 38px ${WF.font}`, lineHeight: 1, color: WF.ink}}>₪53.60</div>
        <div style={{font: `500 10px ${WF.hebFont}`, color: WF.ink70}}>21.6% יותר ממה שצריך</div>
      </div>
      <div style={{font: `600 11px ${WF.hebFont}`, color: WF.ink, marginTop: 6}}>חורגים בולטים:</div>
      <div style={{display: 'flex', flexDirection: 'column', gap: 4}}>
        {[
          {n: 'קורנפלקס תלמה', d: 9.20},
          {n: 'שמן זית קולומלה', d: 14.50},
          {n: 'שמפו הד אנד שולדרס', d: 8.30},
        ].map((p, i) => (
          <div key={i} style={{display: 'flex', justifyContent: 'space-between', font: `400 11px ${WF.hebFont}`}}>
            <span>{p.n}</span><b>+₪{p.d.toFixed(2)}</b>
          </div>
        ))}
      </div>
      <div style={{flex: 1}} />
      <div style={{
        textAlign: 'center', font: `600 10px ${WF.mono}`, color: WF.ink,
        padding: '6px 0', borderTop: `1px solid ${WF.ink}`,
      }}>
        בדקי את שלך → meital.app
      </div>
    </div>
  );
}

// ── Restart / Scan another receipt ──
function ScreenRestart() {
  return (
    <Bezel>
      <div className="wf-rtl" style={{flex: 1, padding: '24px 18px', display: 'flex', flexDirection: 'column', gap: 14, alignItems: 'center', justifyContent: 'center'}}>
        <div style={{
          width: 68, height: 68, borderRadius: '50%',
          border: `1.5px solid ${WF.ink}`, display: 'flex', alignItems: 'center', justifyContent: 'center',
          font: `400 32px ${WF.font}`, color: WF.ink,
        }}>↻</div>
        <div style={{textAlign: 'center'}}>
          <div style={{font: `700 18px ${WF.hebFont}`}}>סבב נוסף?</div>
          <div style={{font: `400 12px ${WF.hebFont}`, color: WF.ink70, marginTop: 6, lineHeight: 1.5}}>
            יש לך עוד קבלות בארנק? בואי נבדוק כמה את משלמת באמת.
          </div>
        </div>
        <div style={{width: '100%', display: 'flex', flexDirection: 'column', gap: 8, marginTop: 10}}>
          <div className="wf-btn wf-btn-primary" style={{font: `700 13px ${WF.hebFont}`}}>📷 צלמי קבלה חדשה</div>
          <div className="wf-btn" style={{font: `500 12px ${WF.hebFont}`}}>חזרה לסיכום</div>
          <div className="wf-btn wf-btn-ghost" style={{font: `500 11px ${WF.hebFont}`}}>סיימתי, תודה</div>
        </div>
      </div>
    </Bezel>
  );
}

Object.assign(window, { ScreenFrayerSummary, ScreenShareModal, ScreenShareFullscreen, ScreenShareInline, PNGInfographic, ScreenRestart });
