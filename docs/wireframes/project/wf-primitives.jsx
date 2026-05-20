// Wireframe primitives — mid-fi grayscale, no color
// Used across all Meital wireframe artboards.

const WF = {
  ink: '#1a1a1a',
  ink70: 'rgba(26,26,26,0.7)',
  ink50: 'rgba(26,26,26,0.5)',
  ink30: 'rgba(26,26,26,0.28)',
  ink15: 'rgba(26,26,26,0.13)',
  ink08: 'rgba(26,26,26,0.06)',
  bg: '#f5f4f1',
  paper: '#ffffff',
  panel: '#ececea',
  hatch: 'rgba(0,0,0,0.06)',
  font: '"Inter", "Helvetica Neue", -apple-system, system-ui, sans-serif',
  hebFont: '"Heebo", "Arial Hebrew", -apple-system, system-ui, sans-serif',
  mono: '"JetBrains Mono", "SF Mono", ui-monospace, Menlo, monospace',
};

if (typeof document !== 'undefined' && !document.getElementById('wf-fonts')) {
  const l = document.createElement('link');
  l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Heebo:wght@300;400;500;600;700;800&family=Inter:wght@300;400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap';
  document.head.appendChild(l);
  const s = document.createElement('style');
  s.id = 'wf-fonts';
  s.textContent = `
    .wf-bezel{width:320px;height:640px;border-radius:32px;border:2px solid ${WF.ink};background:${WF.bg};position:relative;overflow:hidden;display:flex;flex-direction:column;box-sizing:border-box}
    .wf-bezel::before{content:"";position:absolute;top:8px;left:50%;transform:translateX(-50%);width:90px;height:18px;background:${WF.ink};border-radius:10px;z-index:30}
    .wf-bezel::after{content:"";position:absolute;bottom:8px;left:50%;transform:translateX(-50%);width:100px;height:3px;background:${WF.ink};border-radius:2px;z-index:30;opacity:0.4}
    .wf-statusbar{padding:14px 20px 6px;display:flex;justify-content:space-between;font:600 11px ${WF.mono};color:${WF.ink};flex-shrink:0;height:34px;box-sizing:border-box}
    .wf-screen{flex:1;overflow:hidden;position:relative;display:flex;flex-direction:column;padding-bottom:18px}
    .wf-rtl{direction:rtl}
    .wf-ltr{direction:ltr}
    .wf-hatch{background:repeating-linear-gradient(45deg, transparent, transparent 4px, ${WF.hatch} 4px, ${WF.hatch} 5px)}
    .wf-anno{font:500 10px ${WF.mono};color:${WF.ink50};letter-spacing:0.02em;text-transform:uppercase}
    .wf-tag{display:inline-block;padding:2px 6px;border:1px solid ${WF.ink30};border-radius:3px;font:500 10px ${WF.mono};color:${WF.ink70};background:${WF.paper}}
    .wf-btn{border:1.5px solid ${WF.ink};border-radius:8px;padding:10px 14px;text-align:center;font:600 13px ${WF.font};background:${WF.paper};color:${WF.ink};cursor:default}
    .wf-btn-primary{background:${WF.ink};color:${WF.paper}}
    .wf-btn-ghost{border:1.5px dashed ${WF.ink50};background:transparent;color:${WF.ink70}}
    .wf-input{border:1.5px solid ${WF.ink30};border-radius:6px;padding:10px 12px;background:${WF.paper};font:400 13px ${WF.font};color:${WF.ink70}}
    .wf-bubble{padding:10px 12px;border-radius:14px;font:400 13px ${WF.hebFont};line-height:1.5;background:${WF.paper};border:1px solid ${WF.ink15};color:${WF.ink}}
    .wf-bubble-meital{background:${WF.panel};border-color:transparent}
    .wf-bubble-user{background:${WF.ink};color:${WF.paper};border-color:transparent}
    .wf-arrow{position:absolute;font:500 10px ${WF.mono};color:${WF.ink70};display:flex;align-items:center;gap:4px}
    .wf-branch{font:500 9px ${WF.mono};color:${WF.ink50};letter-spacing:0.04em;text-transform:uppercase;display:inline-block;padding:1px 5px;border-radius:2px;background:${WF.ink08}}
    .wf-callout{position:absolute;font:500 10px ${WF.mono};color:${WF.ink70};background:#fef4a8;padding:4px 7px;border-radius:3px;box-shadow:0 1px 2px rgba(0,0,0,0.08);max-width:160px;line-height:1.4;z-index:50}
    .wf-divider{height:1px;background:${WF.ink15};margin:8px 0}
    .wf-pill{border:1px solid ${WF.ink30};border-radius:999px;padding:4px 10px;font:500 11px ${WF.font};display:inline-block;background:${WF.paper}}
    .wf-loading-bar{height:4px;background:${WF.ink15};border-radius:2px;overflow:hidden;position:relative}
    .wf-loading-bar::after{content:"";position:absolute;top:0;left:0;width:40%;height:100%;background:${WF.ink};border-radius:2px}
  `;
  document.head.appendChild(s);
}

// Bezel — standalone, no iOS chrome (kept simple for wireframe register)
function Bezel({ children, label }) {
  return (
    <div className="wf-bezel">
      <div className="wf-statusbar"><span>9:41</span><span>●●● ▮</span></div>
      <div className="wf-screen">{children}</div>
    </div>
  );
}

// Annotated note — yellow callout pinned to canvas (outside bezel)
function Note({ children, top, left, right, bottom, w = 170 }) {
  return (
    <div className="wf-callout" style={{top, left, right, bottom, width: w}}>
      {children}
    </div>
  );
}

// Branch label (used in chat scenarios + logic graph)
function Branch({ children }) {
  return <span className="wf-branch">{children}</span>;
}

// Receipt placeholder visual
function ReceiptPlaceholder({ small = false, scribbled = true }) {
  const h = small ? 80 : 200;
  return (
    <div style={{
      width: small ? 60 : 130, height: h, background: WF.paper,
      border: `1px solid ${WF.ink30}`, borderRadius: 2,
      padding: small ? 6 : 10, boxSizing: 'border-box',
      display: 'flex', flexDirection: 'column', gap: small ? 2 : 4,
      boxShadow: '0 1px 3px rgba(0,0,0,0.08)',
    }}>
      <div style={{height: small ? 4 : 8, width: '70%', background: WF.ink70, borderRadius: 1}} />
      <div style={{height: 1, background: WF.ink15, margin: small ? '2px 0' : '4px 0'}} />
      {Array.from({length: small ? 4 : 8}).map((_, i) => (
        <div key={i} style={{display: 'flex', gap: 4}}>
          <div style={{flex: 1, height: small ? 2 : 4, background: WF.ink30, borderRadius: 1}} />
          <div style={{width: small ? 8 : 16, height: small ? 2 : 4, background: WF.ink50, borderRadius: 1}} />
        </div>
      ))}
      {!small && <div style={{height: 1, background: WF.ink15, margin: '4px 0'}} />}
      {!small && <div style={{height: 6, width: '50%', background: WF.ink, borderRadius: 1, alignSelf: 'flex-end'}} />}
    </div>
  );
}

// Avatar — circle with M
function MeitalAvatar({ size = 28 }) {
  return (
    <div style={{
      width: size, height: size, borderRadius: '50%',
      border: `1.5px solid ${WF.ink}`, background: WF.paper,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      font: `700 ${Math.round(size * 0.45)}px ${WF.font}`, color: WF.ink,
      flexShrink: 0,
    }}>M</div>
  );
}

// Chat header bar (inside bezel)
function ChatHeader({ rtl = true }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 10,
      padding: '10px 14px', borderBottom: `1px solid ${WF.ink15}`,
      background: WF.paper, flexShrink: 0,
      direction: rtl ? 'rtl' : 'ltr',
    }}>
      <MeitalAvatar size={32} />
      <div style={{flex: 1}}>
        <div style={{font: `600 13px ${WF.hebFont}`, color: WF.ink}}>מיטל</div>
        <div style={{font: `400 10px ${WF.font}`, color: WF.ink50}}>Frayer Tax Investigator</div>
      </div>
      <div style={{font: `400 18px ${WF.font}`, color: WF.ink50}}>×</div>
    </div>
  );
}

// Chat input bar (inside bezel)
function ChatInputBar({ ctaText = 'Show me more', muted = false }) {
  return (
    <div style={{
      padding: '10px 12px', borderTop: `1px solid ${WF.ink15}`,
      background: WF.paper, flexShrink: 0,
    }}>
      <div className={muted ? 'wf-btn wf-btn-ghost' : 'wf-btn wf-btn-primary'}
           style={{padding: '11px 14px', font: `600 12px ${WF.font}`}}>
        {ctaText}
      </div>
    </div>
  );
}

// SVG arrow connector for logic graph — straight line + arrowhead
function ArrowSVG({ x1, y1, x2, y2, label, dashed = false, labelSide = 'mid' }) {
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  return (
    <g>
      <line x1={x1} y1={y1} x2={x2} y2={y2}
            stroke={WF.ink} strokeWidth="1.4"
            strokeDasharray={dashed ? '4 3' : undefined}
            markerEnd="url(#wf-arrowhead)" />
      {label && (
        <foreignObject x={mx - 50} y={my - 12} width="100" height="24">
          <div style={{
            font: `500 9px ${WF.mono}`, color: WF.ink70,
            background: WF.bg, padding: '2px 5px', borderRadius: 2,
            display: 'inline-block', textAlign: 'center', whiteSpace: 'nowrap',
            border: `1px solid ${WF.ink15}`,
          }}>{label}</div>
        </foreignObject>
      )}
    </g>
  );
}

// Generic node for logic graph
function GraphNode({ x, y, w = 140, h = 56, title, subtitle, kind = 'screen' }) {
  const styles = {
    screen: { bg: WF.paper, border: WF.ink, dashed: false },
    error:  { bg: WF.panel, border: WF.ink, dashed: true },
    decision: { bg: WF.paper, border: WF.ink, dashed: false },
    terminal: { bg: WF.ink, border: WF.ink, dashed: false, color: WF.paper },
  }[kind] || { bg: WF.paper, border: WF.ink };
  return (
    <foreignObject x={x} y={y} width={w} height={h}>
      <div style={{
        width: w, height: h, boxSizing: 'border-box',
        background: styles.bg, border: `1.5px ${styles.dashed ? 'dashed' : 'solid'} ${styles.border}`,
        borderRadius: kind === 'decision' ? 4 : 8,
        padding: '8px 10px', display: 'flex', flexDirection: 'column',
        justifyContent: 'center', color: styles.color || WF.ink,
        transform: kind === 'decision' ? 'skewX(-8deg)' : 'none',
      }}>
        <div style={{
          font: `600 11px ${WF.font}`, lineHeight: 1.2,
          transform: kind === 'decision' ? 'skewX(8deg)' : 'none',
        }}>{title}</div>
        {subtitle && <div style={{
          font: `400 9px ${WF.mono}`, color: styles.color ? 'rgba(255,255,255,0.7)' : WF.ink50, marginTop: 2,
          transform: kind === 'decision' ? 'skewX(8deg)' : 'none',
        }}>{subtitle}</div>}
      </div>
    </foreignObject>
  );
}

Object.assign(window, { WF, Bezel, Note, Branch, ReceiptPlaceholder, MeitalAvatar, ChatHeader, ChatInputBar, ArrowSVG, GraphNode });
