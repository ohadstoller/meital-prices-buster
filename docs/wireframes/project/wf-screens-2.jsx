// Screens 2: Chat (intro/summary, paged products, with insight, no insight)

function MessageRow({ from = 'meital', children }) {
  const isMeital = from === 'meital';
  return (
    <div style={{
      display: 'flex', gap: 6, alignItems: 'flex-end',
      flexDirection: isMeital ? 'row' : 'row-reverse',
      marginBottom: 6,
    }}>
      {isMeital && <MeitalAvatar size={22} />}
      <div className={`wf-bubble ${isMeital ? 'wf-bubble-meital' : 'wf-bubble-user'}`}
           style={{maxWidth: '80%', font: `400 12px ${WF.hebFont}`, lineHeight: 1.55}}>
        {children}
      </div>
    </div>
  );
}

function ChatScrollPad({ children }) {
  return (
    <div className="wf-rtl" style={{
      flex: 1, overflowY: 'auto', padding: '12px 12px',
      display: 'flex', flexDirection: 'column', gap: 4,
    }}>
      {children}
    </div>
  );
}

// ── Chat: Intro + Summary ──
function ScreenChatIntro() {
  return (
    <Bezel>
      <ChatHeader />
      <ChatScrollPad>
        <MessageRow>שלום, אני מיטל. הבטחתי לעצמי לא להתעצבן הפעם, אבל בוא/י נראה.</MessageRow>
        <MessageRow>בדקתי את הקבלה שלך מ־<b>שופרסל דיל</b>, רמת גן. הנה הסיכום:</MessageRow>
        <div style={{
          background: WF.paper, border: `1.5px solid ${WF.ink}`,
          borderRadius: 12, padding: 12, margin: '6px 26px 6px 0',
          display: 'flex', flexDirection: 'column', gap: 8,
        }}>
          <div style={{display: 'flex', justifyContent: 'space-between'}}>
            <div style={{font: `400 11px ${WF.hebFont}`, color: WF.ink70}}>שילמת בפועל</div>
            <div style={{font: `700 13px ${WF.font}`, color: WF.ink}}>₪247.80</div>
          </div>
          <div style={{display: 'flex', justifyContent: 'space-between'}}>
            <div style={{font: `400 11px ${WF.hebFont}`, color: WF.ink70}}>מחיר הוגן (זול ביותר)</div>
            <div style={{font: `700 13px ${WF.font}`, color: WF.ink}}>₪194.20</div>
          </div>
          <div className="wf-divider" />
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
            <div style={{font: `700 13px ${WF.hebFont}`, color: WF.ink}}>מס הפראייר 🤡</div>
            <div style={{font: `800 18px ${WF.font}`, color: WF.ink}}>₪53.60</div>
          </div>
          <div style={{font: `400 10px ${WF.hebFont}`, color: WF.ink50}}>
            21.6% יותר ממה שיכולת לשלם · 14 מוצרים · 5 חורגים בולטים
          </div>
        </div>
        <MessageRow>זה לא הרבה ולא מעט. אבל יש שם סיפורים. רוצה לראות?</MessageRow>
      </ChatScrollPad>
      <ChatInputBar ctaText="כן, גלי לי הכל ←" />
    </Bezel>
  );
}

// ── Chat: Progressive product reveal (page 2 of N) ──
function ScreenChatProgressive() {
  return (
    <Bezel>
      <ChatHeader />
      <ChatScrollPad>
        <div style={{display: 'flex', justifyContent: 'center', margin: '4px 0'}}>
          <div className="wf-pill" style={{font: `500 10px ${WF.mono}`}}>2 / 6</div>
        </div>
        <MessageRow>הנה שני מוצרים נוספים שמצאתי. תתפלא/י.</MessageRow>

        {[
          {name: 'קוטג׳ תנובה 250ג׳', paid: 7.90, fair: 5.50, where: 'רמי לוי, גבעת שמואל', diff: 2.40},
          {name: 'במבה אסם 80ג׳', paid: 5.20, fair: 3.90, where: 'יוחננוף, ת״א', diff: 1.30},
        ].map((p, i) => (
          <div key={i} style={{
            background: WF.paper, border: `1px solid ${WF.ink15}`,
            borderRadius: 12, padding: 10, margin: '4px 26px 4px 0',
            display: 'flex', flexDirection: 'column', gap: 6,
          }}>
            <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start'}}>
              <div style={{font: `600 12px ${WF.hebFont}`, color: WF.ink, flex: 1}}>{p.name}</div>
              <div style={{
                font: `700 11px ${WF.font}`, color: WF.ink, padding: '2px 6px',
                border: `1.5px solid ${WF.ink}`, borderRadius: 4,
              }}>+₪{p.diff.toFixed(2)}</div>
            </div>
            <div style={{display: 'flex', gap: 12, font: `400 10px ${WF.hebFont}`, color: WF.ink70}}>
              <div>שילמת: <b style={{color: WF.ink}}>₪{p.paid}</b></div>
              <div>הזול ביותר: <b style={{color: WF.ink}}>₪{p.fair}</b></div>
            </div>
            <div style={{font: `400 10px ${WF.hebFont}`, color: WF.ink50}}>📍 {p.where}</div>
          </div>
        ))}
      </ChatScrollPad>
      <div style={{display: 'flex', gap: 6, padding: '10px 12px', borderTop: `1px solid ${WF.ink15}`, background: WF.paper}}>
        <div className="wf-btn wf-btn-ghost" style={{flex: 1, font: `500 11px ${WF.hebFont}`, padding: 10}}>דלגי לסיכום</div>
        <div className="wf-btn wf-btn-primary" style={{flex: 1.3, font: `600 12px ${WF.hebFont}`, padding: 10}}>עוד 2 מוצרים ←</div>
      </div>
    </Bezel>
  );
}

// ── Chat: Product WITH insight ──
function ScreenChatInsight() {
  return (
    <Bezel>
      <ChatHeader />
      <ChatScrollPad>
        <MessageRow>הנה אחד שכואב במיוחד:</MessageRow>

        <div style={{
          background: WF.paper, border: `1.5px solid ${WF.ink}`,
          borderRadius: 12, padding: 11, margin: '4px 26px 4px 0',
        }}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6}}>
            <div style={{font: `700 13px ${WF.hebFont}`, color: WF.ink, flex: 1}}>קורנפלקס תלמה 750ג׳</div>
            <div style={{font: `700 11px ${WF.font}`, color: WF.paper, background: WF.ink, padding: '2px 6px', borderRadius: 4}}>+₪9.20</div>
          </div>
          <div style={{display: 'flex', justifyContent: 'space-between', font: `400 11px ${WF.hebFont}`, color: WF.ink70, marginBottom: 4}}>
            <span>שילמת: <b style={{color: WF.ink}}>₪22.90</b></span>
            <span>הוגן: <b style={{color: WF.ink}}>₪13.70</b></span>
          </div>
          <div style={{font: `400 10px ${WF.hebFont}`, color: WF.ink50}}>📍 אושר עד, בני ברק</div>
        </div>

        <div style={{
          background: WF.panel, borderRadius: 12,
          padding: '10px 11px', margin: '4px 26px 4px 0',
          borderLeft: `3px solid ${WF.ink}`,
          position: 'relative',
        }}>
          <div style={{
            position: 'absolute', top: -7, right: 10,
            background: WF.ink, color: WF.paper, font: `600 9px ${WF.mono}`,
            padding: '2px 6px', borderRadius: 3, letterSpacing: '0.04em',
          }}>INSIGHT · מונופול ייבוא</div>
          <div style={{font: `400 12px ${WF.hebFont}`, color: WF.ink, lineHeight: 1.6, marginTop: 4}}>
            למה זה ככה? כי בישראל יש יבואן בלעדי לקורנפלקס הזה, ויש לו מונופול דה־פקטו. בארה״ב אותו מוצר עולה $3.20. כאן? תכפילי בשלוש.
          </div>
        </div>

        <MessageRow>זה לא במקרה. זה תכנון.</MessageRow>
      </ChatScrollPad>
      <ChatInputBar ctaText="המשך ←" />
    </Bezel>
  );
}

// ── Chat: Product WITHOUT insight ──
function ScreenChatNoInsight() {
  return (
    <Bezel>
      <ChatHeader />
      <ChatScrollPad>
        <MessageRow>וזה? סתם יקר. בלי דרמה.</MessageRow>

        <div style={{
          background: WF.paper, border: `1px solid ${WF.ink15}`,
          borderRadius: 12, padding: 11, margin: '4px 26px 4px 0',
        }}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8}}>
            <div style={{font: `600 12px ${WF.hebFont}`, color: WF.ink, flex: 1}}>נייר טואלט סופט 32 גלילים</div>
            <div className="wf-tag">+₪4.10</div>
          </div>

          {/* mini bar chart across 4 chains */}
          <div style={{display: 'flex', flexDirection: 'column', gap: 4, margin: '6px 0'}}>
            {[
              {chain: 'שילמת (שופרסל)', v: 38.90, max: true},
              {chain: 'ויקטורי', v: 36.50},
              {chain: 'יוחננוף', v: 35.20},
              {chain: 'רמי לוי', v: 34.80, min: true},
            ].map((c, i) => (
              <div key={i} style={{display: 'flex', alignItems: 'center', gap: 6}}>
                <div style={{width: 80, font: `400 10px ${WF.hebFont}`, color: c.max ? WF.ink : WF.ink70, fontWeight: c.max ? 600 : 400}}>{c.chain}</div>
                <div style={{flex: 1, height: 8, background: WF.bg, borderRadius: 1, position: 'relative'}}>
                  <div style={{
                    position: 'absolute', top: 0, right: 0,
                    width: `${(c.v / 38.90) * 100}%`, height: '100%',
                    background: c.max ? WF.ink : (c.min ? WF.ink : WF.ink50),
                    backgroundImage: c.min ? `repeating-linear-gradient(45deg, transparent, transparent 2px, ${WF.paper} 2px, ${WF.paper} 3px)` : 'none',
                    borderRadius: 1,
                  }} />
                </div>
                <div style={{width: 36, font: `600 10px ${WF.font}`, color: WF.ink, textAlign: 'left'}}>₪{c.v}</div>
              </div>
            ))}
          </div>

          <div style={{font: `400 10px ${WF.hebFont}`, color: WF.ink50, marginTop: 4}}>
            📍 הזול ביותר: רמי לוי, גבעת שמואל
          </div>
        </div>

        <div style={{
          font: `400 10px ${WF.hebFont}`, color: WF.ink50,
          margin: '4px 26px 0 0', fontStyle: 'italic',
        }}>אין לי תובנה מיוחדת על זה — רק עובדה.</div>
      </ChatScrollPad>
      <ChatInputBar ctaText="עוד מוצר ←" />
    </Bezel>
  );
}

Object.assign(window, { ScreenChatIntro, ScreenChatProgressive, ScreenChatInsight, ScreenChatNoInsight });
