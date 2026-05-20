// Screens 4: Error states (comprehensive)

function ErrorScreen({ icon = '!', title, body, primary, secondary, tag }) {
  return (
    <Bezel>
      <div className="wf-rtl" style={{flex: 1, padding: '20px 18px', display: 'flex', flexDirection: 'column'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12}}>
          <MeitalAvatar size={26} />
          <div style={{font: `600 13px ${WF.hebFont}`}}>מיטל</div>
          <div style={{flex: 1}} />
          {tag && <div className="wf-tag" style={{font: `500 8px ${WF.mono}`}}>{tag}</div>}
        </div>

        <div style={{flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12, textAlign: 'center'}}>
          <div style={{
            width: 56, height: 56, borderRadius: '50%',
            border: `2px dashed ${WF.ink}`, display: 'flex', alignItems: 'center', justifyContent: 'center',
            font: `700 26px ${WF.font}`, color: WF.ink,
          }}>{icon}</div>
          <div style={{font: `700 16px ${WF.hebFont}`, color: WF.ink, lineHeight: 1.3}}>{title}</div>
          <div style={{font: `400 12px ${WF.hebFont}`, color: WF.ink70, lineHeight: 1.6, maxWidth: 240}}>{body}</div>
        </div>

        <div style={{display: 'flex', flexDirection: 'column', gap: 6}}>
          {primary && <div className="wf-btn wf-btn-primary" style={{font: `700 13px ${WF.hebFont}`}}>{primary}</div>}
          {secondary && <div className="wf-btn wf-btn-ghost" style={{font: `500 11px ${WF.hebFont}`, padding: 8}}>{secondary}</div>}
        </div>
      </div>
    </Bezel>
  );
}

function ErrBadPhoto() {
  return (
    <ErrorScreen
      icon="!"
      tag="ERR · BAD_PHOTO"
      title="הקבלה לא ברורה מספיק"
      body="התמונה מטושטשת או חתוכה. אני צריכה לראות את כל הקבלה כדי שזה יעבוד."
      primary="📷 צילום מחדש"
      secondary="בחירה מהגלריה"
    />
  );
}

function ErrNoProducts() {
  return (
    <ErrorScreen
      icon="∅"
      tag="ERR · NO_PRODUCTS"
      title="לא זיהיתי מוצרים"
      body="זה אולי לא קבלת סופר, או שהאיכות לא אפשרה לי לקרוא. נסי שוב?"
      primary="↻ סריקה חדשה"
      secondary="חזרה למסך הבית"
    />
  );
}

function ErrOCRFailed() {
  return (
    <ErrorScreen
      icon="✕"
      tag="ERR · OCR_API"
      title="משהו השתבש בשרת"
      body="שירות הזיהוי לא זמין כרגע. נסי שוב בעוד רגע — לרוב זה חולף תוך שניות."
      primary="↻ נסיון חוזר"
      secondary="דווחי על תקלה"
    />
  );
}

function ErrRateLimit() {
  return (
    <ErrorScreen
      icon="⏳"
      tag="ERR · RATE_LIMIT"
      title="לאט, לאט"
      body="סרקת הרבה קבלות בזמן קצר. תני לי 60 שניות לנשום ואז נמשיך."
      primary="הבנתי, נחכה"
      secondary="מתי אוכל שוב? עוד 47 שניות"
    />
  );
}

function ErrUnrecognizedItem() {
  // Inline error within chat — single product flagged
  return (
    <Bezel>
      <ChatHeader />
      <ChatScrollPad>
        <MessageRow>יש לי בעיה עם פריט אחד בקבלה:</MessageRow>

        <div style={{
          background: WF.paper, border: `1.5px dashed ${WF.ink50}`,
          borderRadius: 12, padding: 11, margin: '4px 26px 4px 0',
        }}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start'}}>
            <div style={{flex: 1}}>
              <div style={{font: `600 12px ${WF.hebFont}`, color: WF.ink70}}>"בק׳ ל׳ם פ׳ ╳╳╳"</div>
              <div style={{font: `400 10px ${WF.mono}`, color: WF.ink50, marginTop: 4}}>OCR confidence: 31%</div>
            </div>
            <div className="wf-tag" style={{font: `500 9px ${WF.mono}`}}>UNKNOWN</div>
          </div>
        </div>

        <MessageRow>לא הצלחתי לקרוא את השם, או שהוא לא במאגר שלי. דילגתי עליו — שאר התוצאות עדיין שוות.</MessageRow>
      </ChatScrollPad>
      <ChatInputBar ctaText="המשך ←" />
    </Bezel>
  );
}

function ErrPNGRender() {
  return (
    <ErrorScreen
      icon="✕"
      tag="ERR · PNG_RENDER"
      title="לא הצלחתי ליצור את התמונה"
      body="הניסיון ליצור את התמונה לשיתוף נכשל. אפשר לנסות שוב — הנתונים שלך נשמרו."
      primary="↻ ניסיון חוזר"
      secondary="הורדה כטקסט במקום"
    />
  );
}

function ErrOffline() {
  return (
    <ErrorScreen
      icon="⌀"
      tag="ERR · OFFLINE"
      title="אין חיבור לאינטרנט"
      body="אני צריכה רשת כדי להשוות מחירים. בדקי חיבור ונסי שוב."
      primary="↻ נסי שוב"
    />
  );
}

function ErrFileTooLarge() {
  return (
    <ErrorScreen
      icon="↥"
      tag="ERR · FILE_SIZE"
      title="התמונה גדולה מדי"
      body="הקובץ עובר את 10MB. צלמי שוב ברזולוציה נמוכה יותר, או חתכי את התמונה."
      primary="📷 צילום מחדש"
      secondary="בחירה מהגלריה"
    />
  );
}

function ErrSessionLost() {
  return (
    <ErrorScreen
      icon="?"
      tag="ERR · SESSION_LOST"
      title="הסשן פג"
      body="עברו יותר מ־30 דקות מאז העלאת הקבלה. צריך להתחיל מחדש."
      primary="📷 קבלה חדשה"
    />
  );
}

Object.assign(window, {
  ErrBadPhoto, ErrNoProducts, ErrOCRFailed, ErrRateLimit,
  ErrUnrecognizedItem, ErrPNGRender, ErrOffline, ErrFileTooLarge, ErrSessionLost,
});
