// ════════════════════════════════════════════════════════════════════════
//  FINAL · SECTION 4 · ERRORS & EDGE CASES
//   Every realistic failure path with a clear recovery.
//   Each error reuses the same template so the developer can implement
//   one component and parameterize the rest.
// ════════════════════════════════════════════════════════════════════════

// ── Shared error template ──────────────────────────────────────────────
function FinErrorScreen({
  tag,  // kept for dev reference / analytics, NOT rendered
  icon = '!',
  iconColor = FIN.red,
  title,
  body,
  primary,
  secondary,
  hint = null,
}) {
  return (
    <FinPhone>
      <FinHeader subtitle="משהו לא הסתדר" compact />

      <div className="fin-rtl" style={{
        flex: 1, padding: '24px 22px',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 14,
      }}>
        {/* Icon disc */}
        <div style={{
          width: 72, height: 72, borderRadius: '50%',
          border: `2.5px solid ${iconColor}`,
          background: FIN.cream,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontFamily: FIN.sora, fontWeight: 800, fontSize: 32,
          color: iconColor,
        }}>{icon}</div>

        <div style={{textAlign: 'center'}}>
          <div style={{fontFamily: FIN.display, fontWeight: 800, fontSize: 22, color: FIN.ink, letterSpacing: '-0.5px', lineHeight: 1.2}}>
            {title}
          </div>
          <div style={{fontFamily: FIN.heb, fontSize: 13, color: FIN.ink70, marginTop: 10, lineHeight: 1.6, fontWeight: 500, maxWidth: 260}}>
            {body}
          </div>
        </div>

        {hint && (
          <EvidenceBubble style={{padding: '10px 12px', maxWidth: '100%', alignSelf: 'stretch'}}>
            <div style={{display: 'flex', gap: 8, alignItems: 'flex-start'}}>
              <div style={{fontSize: 14, lineHeight: 1}}>💡</div>
              <div style={{fontFamily: FIN.heb, fontSize: 11, color: FIN.ink, fontWeight: 500, lineHeight: 1.5}}>
                {hint}
              </div>
            </div>
          </EvidenceBubble>
        )}

        <div style={{flex: 1}} />

        <div style={{width: '100%', display: 'flex', flexDirection: 'column', gap: 8}}>
          {primary && <PrimaryButton arrow>{primary}</PrimaryButton>}
          {secondary && <GhostButton style={{textAlign: 'center'}}>{secondary}</GhostButton>}
        </div>
      </div>
    </FinPhone>
  );
}

// ── A · BAD PHOTO ──────────────────────────────────────────────────────
function FinErrBadPhoto() {
  return (
    <FinErrorScreen
      tag="BAD_PHOTO"
      icon="!"
      iconColor={FIN.red}
      title="הקבלה לא ברורה מספיק"
      body="התמונה מטושטשת או חתוכה. אני צריכה לראות את כל הקבלה — שורות, מחירים, סך־הכל — כדי שזה יעבוד."
      hint="נסי לצלם בתאורה טובה, מקרוב, וודאי שכל הקבלה בתוך המסגרת."
      primary="📷 צילום מחדש"
      secondary="בחירה מהגלריה"
    />
  );
}

// ── B · NO PRODUCTS EXTRACTED ─────────────────────────────────────────
function FinErrNoProducts() {
  return (
    <FinErrorScreen
      tag="NO_PRODUCTS"
      icon="∅"
      iconColor={FIN.ink}
      title="לא זיהיתי מוצרים"
      body="זה אולי לא קבלת סופר, או שהאיכות לא אפשרה לי לקרוא את הפריטים. נסי שוב — לפעמים זווית אחרת עושה את כל ההבדל."
      primary="↻ סריקה חדשה"
      secondary="חזרה למסך הבית"
    />
  );
}

// ── C · OCR API FAILED ────────────────────────────────────────────────
function FinErrOCRFailed() {
  return (
    <FinErrorScreen
      tag="OCR_API"
      icon="✕"
      iconColor={FIN.red}
      title="משהו השתבש בצד שלי"
      body="שירות הזיהוי לא זמין כרגע. זה זמני — לרוב חולף תוך שניות. הקבלה שלך לא אבדה."
      primary="↻ נסיון חוזר"
      secondary="דווחי על תקלה"
    />
  );
}

// ── D · RATE LIMITED ──────────────────────────────────────────────────
function FinErrRateLimit() {
  return (
    <FinErrorScreen
      tag="RATE_LIMIT"
      icon="⏳"
      iconColor={FIN.ink}
      title="לאט, לאט"
      body="סרקת הרבה קבלות בזמן קצר. תני לי 60 שניות לנשום ואז נמשיך."
      hint="התור יתחדש אוטומטית — אין צורך לרענן."
      primary="הבנתי, נחכה"
      secondary="עוד 47 שניות"
    />
  );
}

// ── E · PNG RENDER FAILED ─────────────────────────────────────────────
function FinErrPNGRender() {
  return (
    <FinErrorScreen
      tag="PNG_RENDER"
      icon="✕"
      iconColor={FIN.red}
      title="לא הצלחתי ליצור את התמונה"
      body="הניסיון לבנות את העדות לשיתוף נכשל. הנתונים שלך נשמרו — אפשר לנסות שוב."
      primary="↻ ניסיון חוזר"
      secondary="הורדה כטקסט במקום"
    />
  );
}

// ── F · OFFLINE ───────────────────────────────────────────────────────
function FinErrOffline() {
  return (
    <FinErrorScreen
      tag="OFFLINE"
      icon="⌀"
      iconColor={FIN.ink}
      title="אין חיבור לאינטרנט"
      body="אני צריכה רשת כדי להשוות מחירים מול 32 הרשתות. בדקי חיבור ונסי שוב."
      primary="↻ נסי שוב"
    />
  );
}

// ── G · FILE TOO LARGE ────────────────────────────────────────────────
function FinErrFileTooLarge() {
  return (
    <FinErrorScreen
      tag="FILE_SIZE"
      icon="↥"
      iconColor={FIN.red}
      title="התמונה גדולה מדי"
      body="הקובץ עובר את 10MB. צלמי שוב ברזולוציה נמוכה יותר, או חתכי את התמונה למה שבאמת צריך."
      primary="📷 צילום מחדש"
      secondary="בחירה מהגלריה"
    />
  );
}

// ── H · SESSION LOST ──────────────────────────────────────────────────
function FinErrSessionLost() {
  return (
    <FinErrorScreen
      tag="SESSION_LOST"
      icon="?"
      iconColor={FIN.ink}
      title="הסשן פג"
      body="עברו יותר מ־30 דקות מאז העלאת הקבלה. הנתונים נמחקו אוטומטית מטעמי פרטיות — נתחיל מחדש?"
      primary="📷 קבלה חדשה"
      secondary="חזרה למסך הבית"
    />
  );
}

// ── I · UNRECOGNIZED ITEM (inline, within chat) ───────────────────────
function FinErrUnrecognizedItem() {
  return (
    <FinPhone>
      <FinHeader subtitle="חושפת בזמן אמת" showClose />

      <div className="fin-rtl fin-scroll-hide" style={{
        flex: 1, overflowY: 'auto', padding: '12px 14px',
        display: 'flex', flexDirection: 'column', gap: 8,
      }}>
        <MBubble>יש לי בעיה עם פריט אחד בקבלה:</MBubble>

        {/* Unknown item card — dashed border, no verdict */}
        <div className="fin-rtl" style={{
          background: FIN.cream,
          border: `2px dashed ${FIN.ink50}`,
          borderRadius: 18, borderTopRightRadius: 4,
          padding: '12px 14px',
          maxWidth: '92%', alignSelf: 'flex-start',
        }}>
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start'}}>
            <div style={{flex: 1}}>
              <Kicker color={FIN.ink50}>פריט לא ברור</Kicker>
              <div style={{fontFamily: FIN.heb, fontSize: 14, color: FIN.ink70, fontWeight: 600, marginTop: 4}}>
                "בק׳ ל׳ם פ׳ ╳╳╳"
              </div>
              <div style={{
                fontFamily: FIN.mono, fontSize: 9, color: FIN.ink50,
                marginTop: 6, letterSpacing: '0.08em',
              }}>OCR · 31% confidence</div>
            </div>
            <div style={{
              fontFamily: FIN.mono, fontSize: 9, color: FIN.red,
              fontWeight: 600, padding: '2px 6px',
              border: `1.5px solid ${FIN.red}`, letterSpacing: '0.08em',
            }}>UNKNOWN</div>
          </div>
        </div>

        <MBubble style={{maxWidth: '90%'}}>
          לא הצלחתי לקרוא את השם, או שהוא לא במאגר שלי. דילגתי עליו — שאר התוצאות עדיין שוות 💪
        </MBubble>
      </div>

      <SingleFooter>המשך לראיה הבאה</SingleFooter>
    </FinPhone>
  );
}

Object.assign(window, {
  FinErrorScreen,
  FinErrBadPhoto, FinErrNoProducts, FinErrOCRFailed, FinErrRateLimit,
  FinErrPNGRender, FinErrOffline, FinErrFileTooLarge, FinErrSessionLost,
  FinErrUnrecognizedItem,
});
