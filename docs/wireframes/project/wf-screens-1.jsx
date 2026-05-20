// Screens 1: Logic Graph + Landing + Upload + OCR

function LogicGraph() {
  // Canvas size
  const W = 1400, H = 720;
  return (
    <div style={{width: W, height: H, background: WF.bg, position: 'relative', padding: 24, boxSizing: 'border-box'}}>
      <div style={{position: 'absolute', top: 24, left: 24}}>
        <div style={{font: `700 22px ${WF.font}`, color: WF.ink}}>Meital 2.0 — Full Logic Graph</div>
        <div style={{font: `400 12px ${WF.mono}`, color: WF.ink50, marginTop: 4}}>
          Happy path: solid arrows · Failure / fallback: dashed arrows · Diamond = decision
        </div>
      </div>
      <svg width={W - 48} height={H - 80} style={{position: 'absolute', top: 70, left: 24}} viewBox={`0 0 ${W - 48} ${H - 80}`}>
        <defs>
          <marker id="wf-arrowhead" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill={WF.ink} />
          </marker>
        </defs>

        {/* Row 1: Landing → Upload → Preview */}
        <GraphNode x={20} y={30} title="Landing" subtitle="SEO · CTA" />
        <ArrowSVG x1={160} y1={58} x2={210} y2={58} label="Tap CTA" />
        <GraphNode x={210} y={30} title="Upload" subtitle="Camera / Gallery" />
        <ArrowSVG x1={350} y1={58} x2={400} y2={58} label="Photo selected" />
        <GraphNode x={400} y={30} title="Preview" subtitle="Confirm / Retake" />
        <ArrowSVG x1={540} y1={58} x2={590} y2={58} label="Confirm" />

        {/* Decision: image quality */}
        <GraphNode x={590} y={26} w={140} h={64} kind="decision" title="Image readable?" />
        <ArrowSVG x1={730} y1={58} x2={790} y2={58} label="Yes" />

        {/* OCR */}
        <GraphNode x={790} y={30} title="OCR Processing" subtitle="Gemini Flash" />
        <ArrowSVG x1={930} y1={58} x2={990} y2={58} label="Parsed" />

        {/* Decision: any products extracted */}
        <GraphNode x={990} y={26} w={140} h={64} kind="decision" title="Products found?" />
        <ArrowSVG x1={1130} y1={58} x2={1190} y2={58} label="≥1" />

        <GraphNode x={1190} y={30} title="Chat: Intro + Summary" subtitle="Meital persona" />

        {/* Quality fail branch (dashed down from decision) */}
        <ArrowSVG x1={660} y1={90} x2={660} y2={170} label="Blurry / no receipt" dashed />
        <GraphNode x={590} y={170} w={140} kind="error" title="Error: Bad Photo" subtitle="Retake CTA" />
        <ArrowSVG x1={590} y1={198} x2={490} y2={198} label="Retry" dashed />
        <line x1={490} y1={198} x2={470} y2={88} stroke={WF.ink} strokeWidth="1.4" strokeDasharray="4 3" markerEnd="url(#wf-arrowhead)" />

        {/* No products fail branch */}
        <ArrowSVG x1={1060} y1={90} x2={1060} y2={170} label="0 products" dashed />
        <GraphNode x={990} y={170} w={140} kind="error" title="Error: No Products" subtitle="Restart CTA" />

        {/* Row 2: Chat sub-flow */}
        <GraphNode x={20} y={280} title="Chat: Progressive" subtitle="2–3 items / page" />
        <ArrowSVG x1={160} y1={308} x2={210} y2={308} label="Per item" />

        {/* Decision: insight present */}
        <GraphNode x={210} y={276} w={140} h={64} kind="decision" title="Insight match?" />

        <ArrowSVG x1={350} y1={300} x2={400} y2={270} label="Yes" />
        <GraphNode x={400} y={244} title="Product + Insight" subtitle="Editorial commentary" />

        {/* Loop back from insight branch */}
        <ArrowSVG x1={540} y1={270} x2={680} y2={300} />

        <GraphNode x={680} y={282} title="Show me more?" kind="decision" h={64} w={140} />
        <ArrowSVG x1={750} y1={346} x2={750} y2={400} label="Continue" />
        <line x1={820} y1={314} x2={870} y2={314} stroke={WF.ink} strokeWidth="1.4" markerEnd="url(#wf-arrowhead)" />

        <GraphNode x={870} y={286} title="Frayer Tax Summary" subtitle="Total + breakdown" />
        <foreignObject x={815} y={290} width="60" height="20">
          <div style={{font: `500 9px ${WF.mono}`, color: WF.ink70}}>Skip</div>
        </foreignObject>

        {/* Loop arrow */}
        <path d={`M 750 400 Q 400 460 90 350`} stroke={WF.ink} strokeWidth="1.4" fill="none" markerEnd="url(#wf-arrowhead)" />
        <foreignObject x="380" y="430" width="120" height="20">
          <div style={{font: `500 9px ${WF.mono}`, color: WF.ink70, background: WF.bg, padding: '1px 4px', display: 'inline-block', border: `1px solid ${WF.ink15}`, borderRadius: 2}}>Next page (2–3 items)</div>
        </foreignObject>

        {/* Row 3: Share + restart */}
        <ArrowSVG x1={1010} y1={314} x2={1080} y2={314} label="Tap CTA" />
        <GraphNode x={1080} y={286} title="Share Screen" subtitle="PNG generation" />
        <ArrowSVG x1={1150} y1={342} x2={1150} y2={400} label="Render OK" />
        <GraphNode x={1080} y={400} title="PNG Ready" subtitle="Download / WhatsApp" />

        {/* PNG generation fail */}
        <ArrowSVG x1={1220} y1={314} x2={1280} y2={314} label="Render fail" dashed />
        <GraphNode x={1280} y={286} kind="error" title="Error: PNG Failed" subtitle="Retry" w={100}/>

        <ArrowSVG x1={1130} y1={460} x2={1130} y2={520} label="Done" />
        <GraphNode x={1080} y={520} title="Scan another?" subtitle="Restart loop" kind="terminal" />
        <path d={`M 1080 545 Q 600 600 30 90`} stroke={WF.ink} strokeWidth="1.2" fill="none" strokeDasharray="3 3" markerEnd="url(#wf-arrowhead)" />
        <foreignObject x="500" y="560" width="160" height="20">
          <div style={{font: `500 9px ${WF.mono}`, color: WF.ink50, background: WF.bg, padding: '1px 4px', display: 'inline-block'}}>New session → Upload</div>
        </foreignObject>

        {/* Cross-cutting: rate limit */}
        <GraphNode x={20} y={520} kind="error" w={160} title="Error: Rate Limited" subtitle="Cross-cutting · API guard" />
        <foreignObject x={20} y={560} width="320" height="40">
          <div style={{font: `400 9px ${WF.mono}`, color: WF.ink70, lineHeight: 1.4}}>
            Can fire from: OCR, Chat orchestration, PNG render.<br/>
            Recovery: wait + retry. Persists session in localStorage.
          </div>
        </foreignObject>

        <GraphNode x={210} y={520} kind="error" w={160} title="Error: OCR Failed" subtitle="Gemini API down" />
        <foreignObject x={210} y={560} width="200" height="40">
          <div style={{font: `400 9px ${WF.mono}`, color: WF.ink70, lineHeight: 1.4}}>Recovery: retry / contact.</div>
        </foreignObject>
      </svg>
    </div>
  );
}

// ── LANDING ─────────────────────────────────────────────────
function ScreenLanding() {
  return (
    <Bezel>
      <div className="wf-rtl" style={{padding: '20px 18px', flex: 1, display: 'flex', flexDirection: 'column', gap: 14, fontFamily: WF.hebFont}}>
        <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center'}}>
          <div style={{display: 'flex', alignItems: 'center', gap: 8}}>
            <MeitalAvatar size={28} />
            <div style={{font: `700 14px ${WF.hebFont}`}}>מיטל</div>
          </div>
          <div className="wf-anno" style={{fontSize: 9}}>אודות</div>
        </div>

        <div style={{marginTop: 10}}>
          <div style={{font: `800 26px ${WF.hebFont}`, lineHeight: 1.15, color: WF.ink}}>
            כמה שילמת מיותר<br/>על הקנייה בסופר?
          </div>
          <div style={{font: `400 13px ${WF.hebFont}`, color: WF.ink70, marginTop: 10, lineHeight: 1.5}}>
            צלמי קבלה, ומיטל תחשוף לך את "מס הפראייר" — כמה שילמת יותר ממה שצריך, ואיפה היה זול יותר.
          </div>
        </div>

        {/* Hero placeholder */}
        <div className="wf-hatch" style={{
          flex: 1, minHeight: 140, border: `1.5px dashed ${WF.ink50}`, borderRadius: 8,
          display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative',
        }}>
          <div style={{position: 'absolute', top: 8, right: 8}} className="wf-tag">HERO IMG</div>
          <ReceiptPlaceholder />
          <div style={{position: 'absolute', bottom: 10, left: 10, font: `500 10px ${WF.mono}`, color: WF.ink50}}>
            illustration / receipt mock
          </div>
        </div>

        <div style={{display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'space-around', padding: '4px 0'}}>
          {['1. צלמי', '2. נתח', '3. שתפי'].map((t,i) => (
            <div key={i} style={{textAlign: 'center', flex: 1}}>
              <div style={{width: 28, height: 28, border: `1.5px solid ${WF.ink}`, borderRadius: '50%', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', font: `700 12px ${WF.font}`}}>{i+1}</div>
              <div style={{font: `500 11px ${WF.hebFont}`, marginTop: 4, color: WF.ink70}}>{t.split('. ')[1]}</div>
            </div>
          ))}
        </div>

        <div className="wf-btn wf-btn-primary" style={{font: `700 14px ${WF.hebFont}`}}>
          העלאת קבלה →
        </div>
        <div style={{font: `400 10px ${WF.hebFont}`, color: WF.ink50, textAlign: 'center'}}>
          ללא הרשמה · אנונימי · 30 שניות
        </div>
      </div>
    </Bezel>
  );
}

// ── UPLOAD ──────────────────────────────────────────────────
function ScreenUpload() {
  return (
    <Bezel>
      <div className="wf-rtl" style={{padding: '20px 18px', flex: 1, display: 'flex', flexDirection: 'column', gap: 16}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
          <div style={{font: `400 18px ${WF.font}`, color: WF.ink70}}>‹</div>
          <div style={{font: `700 16px ${WF.hebFont}`, flex: 1, textAlign: 'center'}}>העלאת קבלה</div>
          <div style={{width: 18}} />
        </div>

        <div style={{font: `400 12px ${WF.hebFont}`, color: WF.ink70, lineHeight: 1.5, textAlign: 'center'}}>
          איך תרצי להעלות את הקבלה?
        </div>

        {/* Camera tile (primary) */}
        <div style={{
          border: `1.5px solid ${WF.ink}`, borderRadius: 12, padding: 18,
          background: WF.paper, display: 'flex', flexDirection: 'column',
          alignItems: 'center', gap: 8,
        }}>
          <div style={{
            width: 44, height: 36, border: `1.5px solid ${WF.ink}`, borderRadius: 6,
            position: 'relative',
          }}>
            <div style={{position: 'absolute', top: -5, right: 14, width: 16, height: 5, background: WF.bg, border: `1.5px solid ${WF.ink}`, borderRadius: 1}} />
            <div style={{position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%,-50%)', width: 18, height: 18, border: `1.5px solid ${WF.ink}`, borderRadius: '50%'}} />
          </div>
          <div style={{font: `700 14px ${WF.hebFont}`}}>צילום קבלה</div>
          <div style={{font: `400 11px ${WF.hebFont}`, color: WF.ink50}}>מצלמת המכשיר</div>
        </div>

        {/* Gallery tile */}
        <div style={{
          border: `1.5px dashed ${WF.ink50}`, borderRadius: 12, padding: 16,
          background: 'transparent', display: 'flex', flexDirection: 'column',
          alignItems: 'center', gap: 6,
        }}>
          <div style={{
            width: 36, height: 28, border: `1.5px solid ${WF.ink70}`, borderRadius: 4, position: 'relative',
            background: WF.bg,
          }}>
            <div style={{position: 'absolute', bottom: 4, left: 4, width: 10, height: 10, border: `1.2px solid ${WF.ink70}`, borderRadius: '50%'}} />
          </div>
          <div style={{font: `600 13px ${WF.hebFont}`, color: WF.ink70}}>בחירה מהגלריה</div>
        </div>

        <div style={{flex: 1}} />

        <div style={{
          border: `1px solid ${WF.ink15}`, background: WF.panel,
          borderRadius: 8, padding: 10,
          font: `400 11px ${WF.hebFont}`, color: WF.ink70, lineHeight: 1.5,
        }}>
          💡 טיפ: ודאי שכל הקבלה נראית, האור טוב, והטקסט חד.
        </div>
      </div>
    </Bezel>
  );
}

function ScreenUploadPreview() {
  return (
    <Bezel>
      <div className="wf-rtl" style={{padding: '20px 18px', flex: 1, display: 'flex', flexDirection: 'column', gap: 14}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 10}}>
          <div style={{font: `400 18px ${WF.font}`, color: WF.ink70}}>‹</div>
          <div style={{font: `700 16px ${WF.hebFont}`, flex: 1, textAlign: 'center'}}>תצוגה מקדימה</div>
          <div style={{width: 18}} />
        </div>

        <div className="wf-hatch" style={{
          flex: 1, border: `1.5px solid ${WF.ink30}`, borderRadius: 8,
          display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative',
          padding: 20,
        }}>
          <ReceiptPlaceholder />
          <div style={{position: 'absolute', top: 8, right: 8}} className="wf-tag">USER PHOTO</div>
        </div>

        <div style={{font: `400 11px ${WF.hebFont}`, color: WF.ink70, textAlign: 'center', lineHeight: 1.4}}>
          האם הקבלה ברורה ומלאה?
        </div>

        <div style={{display: 'flex', gap: 8}}>
          <div className="wf-btn" style={{flex: 1, font: `600 12px ${WF.hebFont}`}}>
            צילום מחדש
          </div>
          <div className="wf-btn wf-btn-primary" style={{flex: 1.4, font: `700 13px ${WF.hebFont}`}}>
            ניתוח →
          </div>
        </div>
      </div>
    </Bezel>
  );
}

function ScreenOCR() {
  return (
    <Bezel>
      <div className="wf-rtl" style={{padding: '20px 18px', flex: 1, display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'center', justifyContent: 'center'}}>
        <MeitalAvatar size={56} />
        <div style={{textAlign: 'center'}}>
          <div style={{font: `700 18px ${WF.hebFont}`, color: WF.ink}}>רגע, אני קוראת...</div>
          <div style={{font: `400 12px ${WF.hebFont}`, color: WF.ink70, marginTop: 6, lineHeight: 1.5}}>
            מנתחת את הקבלה ומשווה מחירים<br/>ב־32 רשתות
          </div>
        </div>

        <div style={{width: '80%', display: 'flex', flexDirection: 'column', gap: 10, marginTop: 6}}>
          {[
            {label: 'קריאת קבלה (OCR)', state: 'done'},
            {label: 'זיהוי מוצרים', state: 'active'},
            {label: 'השוואת מחירים', state: 'pending'},
            {label: 'חישוב מס הפראייר', state: 'pending'},
          ].map((s, i) => (
            <div key={i} style={{display: 'flex', alignItems: 'center', gap: 10}}>
              <div style={{
                width: 14, height: 14, borderRadius: '50%',
                border: `1.5px solid ${s.state === 'pending' ? WF.ink30 : WF.ink}`,
                background: s.state === 'done' ? WF.ink : 'transparent',
                position: 'relative',
              }}>
                {s.state === 'done' && <div style={{position: 'absolute', inset: 2, border: '1.5px solid white', borderTop: 0, borderRight: 0, transform: 'rotate(-45deg) translate(1px, -1px)', height: 5, width: 8}} />}
                {s.state === 'active' && <div style={{position: 'absolute', inset: 3, borderRadius: '50%', background: WF.ink}} />}
              </div>
              <div style={{
                flex: 1, font: `500 12px ${WF.hebFont}`,
                color: s.state === 'pending' ? WF.ink50 : WF.ink,
              }}>{s.label}</div>
              {s.state === 'active' && <div style={{font: `500 10px ${WF.mono}`, color: WF.ink70}}>...</div>}
            </div>
          ))}
        </div>

        <div className="wf-loading-bar" style={{width: '70%', marginTop: 8}} />
        <div style={{font: `400 10px ${WF.hebFont}`, color: WF.ink50}}>בערך 5–10 שניות</div>
      </div>
    </Bezel>
  );
}

Object.assign(window, { LogicGraph, ScreenLanding, ScreenUpload, ScreenUploadPreview, ScreenOCR });
