// ════════════════════════════════════════════════════════════════════════
//  FINAL · SECTION 2 · CHAT WITH MEITAL
//   A. Intro + Frayer Tax summary (the reveal)
//   B. Progressive reveal — page 2/6 (two product cards)
//   C. Product WITH editorial insight (one heavy item + mustard insight)
//   D. Product WITHOUT insight (price comparison across chains)
// ════════════════════════════════════════════════════════════════════════

// ── Scroll pad shared across chat screens ──────────────────────────────
function ChatPad({ children, style = {} }) {
  return (
    <div className="fin-rtl fin-scroll-hide" style={{
      flex: 1, overflowY: 'auto', overflowX: 'hidden',
      padding: '12px 14px',
      display: 'flex', flexDirection: 'column', gap: 8,
      ...style,
    }}>
      {children}
    </div>
  );
}

// ── A · CHAT INTRO + FRAYER SUMMARY ────────────────────────────────────
function FinChatIntro() {
  return (
    <FinPhone>
      <FinHeader subtitle="חושפת בזמן אמת" showClose />

      <ChatPad>
        <DayDivider>זה עתה</DayDivider>

        <MBubble>שלום, בדקתי את הקבלה שלך.</MBubble>
        <MBubble style={{maxWidth: '88%'}}>
          <b>שופרסל דיל</b>, רמת גן · 14 מוצרים. הנה הסיכום הראשוני:
        </MBubble>

        {/* Frayer summary evidence bubble */}
        <EvidenceBubble style={{marginTop: 2, padding: '14px 16px'}}>
          <Kicker style={{marginBottom: 8}}>מס הפראייר · קבלה זו</Kicker>

          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'}}>
            <div style={{fontFamily: FIN.heb, fontSize: 13, color: FIN.ink70, fontWeight: 500}}>שילמת בפועל</div>
            <StruckPrice size={17}>₪247.80</StruckPrice>
          </div>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 6}}>
            <div style={{fontFamily: FIN.heb, fontSize: 13, color: FIN.ink70, fontWeight: 500}}>הזול ביותר</div>
            <Display size={17}>₪194.20</Display>
          </div>

          <div style={{
            marginTop: 12, paddingTop: 10, borderTop: `1.5px solid ${FIN.ink}`,
            display: 'flex', justifyContent: 'space-between', alignItems: 'baseline',
          }}>
            <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: 13, color: FIN.ink}}>הפסדת</div>
            <MustardHighlight>
              <Display size={28}>₪53.60</Display>
            </MustardHighlight>
          </div>

          <div style={{
            fontFamily: FIN.heb, fontSize: 11, color: FIN.ink70, fontWeight: 500,
            marginTop: 8, lineHeight: 1.5,
          }}>
            21.6% יותר ממה שצריך · 5 חורגים בולטים
          </div>

          <div style={{position: 'absolute', top: -10, left: -10}}>
            <Stamp rotate={-9} size={10}>שוד יום</Stamp>
          </div>
        </EvidenceBubble>

        <MBubble style={{marginTop: 2}}>
          זה לא הרבה ולא מעט. אבל יש שם סיפורים.
        </MBubble>
        <MBubble>רוצה לראות? 👀</MBubble>
      </ChatPad>

      <SingleFooter>גלי לי הכל</SingleFooter>
    </FinPhone>
  );
}

// ── B · PROGRESSIVE REVEAL (page 2/6) ──────────────────────────────────
function FinChatProgressive() {
  return (
    <FinPhone>
      <FinHeader subtitle="2 מתוך 6" showClose />

      <ChatPad>
        {/* Page indicator */}
        <div style={{display: 'flex', justifyContent: 'center', margin: '2px 0 4px'}}>
          <div style={{
            background: FIN.creamDeep,
            padding: '4px 10px', borderRadius: 999,
            display: 'flex', alignItems: 'center', gap: 6,
          }}>
            <Kicker color={FIN.ink70} style={{fontSize: 9}}>עמוד 2 / 6</Kicker>
            <div style={{display: 'flex', gap: 3}}>
              {[1,1,0,0,0,0].map((on, i) => (
                <div key={i} style={{
                  width: 5, height: 5, borderRadius: '50%',
                  background: on ? FIN.ink : FIN.ink30,
                }} />
              ))}
            </div>
          </div>
        </div>

        <MBubble>הנה שניים נוספים שמצאתי. תתפלאי.</MBubble>

        {/* Product 1 — compact card */}
        <EvidenceBubble style={{padding: 0, overflow: 'visible', maxWidth: '92%'}}>
          <div style={{
            background: FIN.ink, color: FIN.cream,
            padding: '6px 12px',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            fontFamily: FIN.mono, fontSize: 10, letterSpacing: '0.1em', fontWeight: 600,
            borderTopRightRadius: 2, borderTopLeftRadius: 14,
          }}>
            <span>ראיה 03</span>
            <span style={{color: FIN.mustard}}>+₪2.40</span>
          </div>
          <div style={{padding: '11px 14px 12px'}}>
            <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: 14, color: FIN.ink}}>
              קוטג׳ תנובה 250ג׳
            </div>
            <div style={{
              marginTop: 8, display: 'flex', justifyContent: 'space-between',
              alignItems: 'baseline', gap: 12,
            }}>
              <div>
                <Kicker color={FIN.ink50} style={{fontSize: 9}}>שילמת</Kicker>
                <div style={{marginTop: 2}}><StruckPrice size={15}>₪7.90</StruckPrice></div>
              </div>
              <div>
                <Kicker color={FIN.ink50} style={{fontSize: 9}}>הוגן</Kicker>
                <div style={{marginTop: 2}}><Display size={15}>₪5.50</Display></div>
              </div>
              <div style={{textAlign: 'left', flex: 1}}>
                <Kicker color={FIN.ink50} style={{fontSize: 9}}>הזול ביותר</Kicker>
                <div style={{fontFamily: FIN.heb, fontSize: 11, color: FIN.ink, fontWeight: 600, marginTop: 4}}>
                  רמי לוי<br/>גבעת שמואל
                </div>
              </div>
            </div>
          </div>
        </EvidenceBubble>

        {/* Product 2 — compact card */}
        <EvidenceBubble style={{padding: 0, overflow: 'visible', maxWidth: '92%'}}>
          <div style={{
            background: FIN.ink, color: FIN.cream,
            padding: '6px 12px',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            fontFamily: FIN.mono, fontSize: 10, letterSpacing: '0.1em', fontWeight: 600,
            borderTopRightRadius: 2, borderTopLeftRadius: 14,
          }}>
            <span>ראיה 04</span>
            <span style={{color: FIN.mustard}}>+₪1.30</span>
          </div>
          <div style={{padding: '11px 14px 12px'}}>
            <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: 14, color: FIN.ink}}>
              במבה אסם 80ג׳
            </div>
            <div style={{
              marginTop: 8, display: 'flex', justifyContent: 'space-between',
              alignItems: 'baseline', gap: 12,
            }}>
              <div>
                <Kicker color={FIN.ink50} style={{fontSize: 9}}>שילמת</Kicker>
                <div style={{marginTop: 2}}><StruckPrice size={15}>₪5.20</StruckPrice></div>
              </div>
              <div>
                <Kicker color={FIN.ink50} style={{fontSize: 9}}>הוגן</Kicker>
                <div style={{marginTop: 2}}><Display size={15}>₪3.90</Display></div>
              </div>
              <div style={{textAlign: 'left', flex: 1}}>
                <Kicker color={FIN.ink50} style={{fontSize: 9}}>הזול ביותר</Kicker>
                <div style={{fontFamily: FIN.heb, fontSize: 11, color: FIN.ink, fontWeight: 600, marginTop: 4}}>
                  יוחננוף<br/>תל אביב
                </div>
              </div>
            </div>
          </div>
        </EvidenceBubble>
      </ChatPad>

      <FooterButtons ghost="דלגי לסיכום" primary="עוד 2 מוצרים" />
    </FinPhone>
  );
}

// ── C · PRODUCT WITH EDITORIAL INSIGHT ────────────────────────────────
function FinChatInsight() {
  return (
    <FinPhone>
      <FinHeader subtitle="חושפת בזמן אמת" showClose />

      <ChatPad>
        <MBubble>הא, מצאתי משהו שכואב.</MBubble>

        {/* Heavy evidence card with verdict + stamp */}
        <EvidenceProductCard
          name="קורנפלקס תלמה 750ג׳"
          paid="22.90"
          fair="13.70"
          pct={67}
          evidenceNum={5}
          overcharge="9.20"
          stampText="מונופול"
          stampColor={FIN.red}
        />

        {/* Insight bubble — mustard soft */}
        <MBubble soft style={{maxWidth: '90%'}}>
          <Kicker style={{marginBottom: 4}}>למה זה ככה?</Kicker>
          <div style={{fontFamily: FIN.heb, fontSize: 13, color: FIN.ink, fontWeight: 500, lineHeight: 1.5}}>
            יבואן <b>אחד</b> בישראל. מונופול דה־פקטו.<br/>
            בארה״ב? ‎$3.20. אצלנו תכפילי בשלוש 🥲
          </div>
        </MBubble>

        <MBubble>זה לא במקרה. זה תכנון.</MBubble>
      </ChatPad>

      <FooterButtons ghost="דלגי לסיכום" primary="הראיה הבאה" />
    </FinPhone>
  );
}

// ── D · PRODUCT WITHOUT INSIGHT (chain comparison) ────────────────────
function FinChatNoInsight() {
  const chains = [
    {chain: 'שופרסל דיל', v: 38.90, paid: true},
    {chain: 'ויקטורי',    v: 36.50},
    {chain: 'יוחננוף',    v: 35.20},
    {chain: 'רמי לוי',    v: 34.80, cheapest: true},
  ];
  const maxV = 38.90;

  return (
    <FinPhone>
      <FinHeader subtitle="חושפת בזמן אמת" showClose />

      <ChatPad>
        <MBubble>וזה? סתם יקר. בלי דרמה.</MBubble>

        {/* Comparison evidence card */}
        <EvidenceBubble style={{padding: 0, overflow: 'visible', maxWidth: '94%'}}>
          <div style={{
            background: FIN.ink, color: FIN.cream,
            padding: '6px 12px',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            fontFamily: FIN.mono, fontSize: 10, letterSpacing: '0.1em', fontWeight: 600,
            borderTopRightRadius: 2, borderTopLeftRadius: 14,
          }}>
            <span>ראיה 07</span>
            <span style={{color: FIN.mustard}}>+₪4.10</span>
          </div>

          <div style={{padding: '12px 14px 14px'}}>
            <div style={{fontFamily: FIN.display, fontWeight: 700, fontSize: 14, color: FIN.ink, marginBottom: 2}}>
              נייר טואלט סופט 32 גלילים
            </div>
            <Kicker color={FIN.ink50} style={{fontSize: 9}}>השוואה ברשתות</Kicker>

            <div style={{display: 'flex', flexDirection: 'column', gap: 6, marginTop: 10}}>
              {chains.map((c, i) => (
                <div key={i} style={{display: 'flex', alignItems: 'center', gap: 8}}>
                  <div style={{
                    width: 72, flexShrink: 0,
                    fontFamily: FIN.heb, fontSize: 11,
                    color: c.paid ? FIN.ink : FIN.ink70,
                    fontWeight: c.paid ? 700 : 500,
                  }}>{c.chain}</div>
                  <div style={{flex: 1, height: 10, background: FIN.ink08, position: 'relative', borderRadius: 1}}>
                    <div style={{
                      position: 'absolute', top: 0, right: 0,
                      width: `${(c.v / maxV) * 100}%`, height: '100%',
                      background: c.paid ? FIN.red : (c.cheapest ? FIN.ink : FIN.ink50),
                    }} />
                  </div>
                  <div style={{
                    width: 44, textAlign: 'left',
                    fontFamily: FIN.display, fontWeight: c.paid || c.cheapest ? 800 : 600,
                    fontSize: 12, color: FIN.ink, direction: 'ltr',
                  }}>₪{c.v.toFixed(2)}</div>
                </div>
              ))}
            </div>

            <div style={{
              marginTop: 12, paddingTop: 10, borderTop: `1px solid ${FIN.ink15}`,
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            }}>
              <Kicker color={FIN.ink50}>הזול ביותר</Kicker>
              <div style={{fontFamily: FIN.heb, fontSize: 12, color: FIN.ink, fontWeight: 600}}>
                📍 רמי לוי · גבעת שמואל
              </div>
            </div>
          </div>
        </EvidenceBubble>

        <MBubble style={{maxWidth: '70%', fontStyle: 'italic', fontSize: 12, color: 'rgba(251,248,241,0.85)'}}>
          אין לי תובנה מיוחדת על זה — רק עובדה.
        </MBubble>
      </ChatPad>

      <FooterButtons ghost="דלגי לסיכום" primary="עוד מוצר" />
    </FinPhone>
  );
}

Object.assign(window, { FinChatIntro, FinChatProgressive, FinChatInsight, FinChatNoInsight, ChatPad });
