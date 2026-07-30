import React from 'react';

export default function HUDRadar({ state, onNavigate }) {
  const s = state;
  const honestState = (() => {
    try {
      return JSON.parse(localStorage.getItem('placement_os_honest_reset_v1') || '{}');
    } catch(e) { return {}; }
  })();

  const dsaSolved = (s.dsaProblems || []).filter(d => d.status === 'solved').length;
  const appSent = (s.companies || []).filter(c => c.status !== 'not applied').length;
  const streak = honestState.aiFreeStreak || 0;
  const independentSolves = honestState.dsaIndependent || 0;

  // Vector 1: Raw Volume (Target: 150 DSA solves + 50 Apps = 200 total weight)
  const volumePct = Math.min(100, Math.round(((dsaSolved / 150) * 0.7 + (appSent / 50) * 0.3) * 100));

  // Vector 2: Retention (Spaced Repetition & Independent Solves)
  const retentionPct = Math.min(100, Math.round((independentSolves / 50) * 100));

  // Vector 3: Depth (Project Defense Code Audit)
  const projectChecks = (() => {
    try {
      return JSON.parse(localStorage.getItem('placement_os_honest_project_checks') || "[]").length;
    } catch(e) { return 0; }
  })();
  const depthPct = Math.min(100, Math.round((projectChecks / 36) * 100)); // 36 defense checks total

  // Vector 4: Consistency (AI-Free Streak & Weekly Tasks)
  let tasksDone = 0, totalTasks = 0;
  Object.values(s.weekTasks || {}).forEach(arr => {
    arr.forEach(v => {
      totalTasks++;
      if (v) tasksDone++;
    });
  });
  const taskPct = totalTasks > 0 ? (tasksDone / totalTasks) : 0;
  const streakPct = Math.min(1, streak / 30);
  const consistencyPct = Math.min(100, Math.round((streakPct * 0.5 + taskPct * 0.5) * 100));

  // Overall Combat Readiness Index (Weighted)
  const combatReadiness = Math.round(
    (volumePct * 0.30) +
    (retentionPct * 0.25) +
    (depthPct * 0.25) +
    (consistencyPct * 0.20)
  );

  const getStatusMessage = (score) => {
    if (score < 35) return { text: "Weapons system offline. Hit the LeetCode gym.", color: "#EF4444", status: "OFFLINE", bg: "rgba(239, 68, 68, 0.1)", border: "rgba(239, 68, 68, 0.3)" };
    if (score < 70) return { text: "Awareness mode active. Schedule a mock dogfight.", color: "#F59E0B", status: "AWARENESS", bg: "rgba(245, 158, 11, 0.1)", border: "rgba(245, 158, 11, 0.3)" };
    return { text: "Cleared for takeoff. Apply to Goldman & Tier-1 roles.", color: "#10B981", status: "TAKEOFF CLEARED", bg: "rgba(16, 185, 129, 0.1)", border: "rgba(16, 185, 129, 0.3)" };
  };

  const statusInfo = getStatusMessage(combatReadiness);

  return (
    <div
      className="card"
      style={{
        marginBottom: '20px',
        background: 'radial-gradient(ellipse at top, rgba(0, 229, 255, 0.05) 0%, var(--bg2) 100%)',
        border: `1px solid ${statusInfo.border}`,
        position: 'relative',
        overflow: 'hidden',
        boxShadow: `0 0 30px ${statusInfo.bg}`
      }}
    >
      {/* HUD TITLE STRIP */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', borderBottom: '1px solid var(--border)', paddingBottom: '12px' }}>
        <div>
          <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--electric)', textTransform: 'uppercase', letterSpacing: '1.5px', display: 'block' }}>
            COCKPIT NAVIGATION HUD v2.0
          </span>
          <h2 style={{ fontFamily: 'var(--display)', fontSize: '18px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
            Candidate Combat Readiness Vectors
          </h2>
        </div>

        <div style={{ background: statusInfo.bg, border: `1px solid ${statusInfo.border}`, padding: '6px 14px', borderRadius: '20px', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: statusInfo.color, boxShadow: `0 0 10px ${statusInfo.color}` }}></span>
          <span style={{ fontSize: '11px', fontFamily: 'var(--mono)', fontWeight: 800, color: statusInfo.color }}>
            STATUS: {statusInfo.status}
          </span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px', alignItems: 'center' }}>
        {/* CENTER COMBAT READINESS RADIAL GAUGE */}
        <div style={{ textAlign: 'center', padding: '16px', background: 'var(--bg)', borderRadius: 'var(--rs)', border: '1px solid var(--border3)', position: 'relative' }}>
          <div style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px' }}>
            Combat Readiness Index
          </div>

          <div style={{ position: 'relative', width: '130px', height: '130px', margin: '0 auto' }}>
            <svg width="130" height="130" viewBox="0 0 130 130">
              <circle cx="65" cy="65" r="54" fill="none" stroke="var(--border2)" strokeWidth="8" />
              <circle
                cx="65"
                cy="65"
                r="54"
                fill="none"
                stroke={statusInfo.color}
                strokeWidth="8"
                strokeDasharray={339.29}
                strokeDashoffset={339.29 - (339.29 * combatReadiness) / 100}
                strokeLinecap="round"
                transform="rotate(-90 65 65)"
                style={{ transition: 'stroke-dashoffset 1s ease-out' }}
              />
            </svg>

            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
              <span style={{ fontSize: '32px', fontWeight: 900, color: statusInfo.color, fontFamily: 'var(--display)', lineHeight: 1 }}>
                {combatReadiness}%
              </span>
              <span style={{ fontSize: '9px', fontFamily: 'var(--mono)', color: 'var(--t3)', marginTop: '2px' }}>
                OVERALL
              </span>
            </div>
          </div>

          <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t1)', marginTop: '12px', lineHeight: 1.4 }}>
            {statusInfo.text}
          </div>
        </div>

        {/* 4 VECTOR BREAKDOWN GAUGE LINES */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Vector 1: Volume */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontFamily: 'var(--mono)', marginBottom: '4px' }}>
              <span style={{ color: 'var(--t2)' }}>1. Raw Volume (DSA + Apps)</span>
              <span style={{ color: 'var(--electric)', fontWeight: 800 }}>{volumePct}%</span>
            </div>
            <div className="pbar">
              <div className="pfill" style={{ width: `${volumePct}%`, backgroundColor: 'var(--electric)' }}></div>
            </div>
          </div>

          {/* Vector 2: Retention */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontFamily: 'var(--mono)', marginBottom: '4px' }}>
              <span style={{ color: 'var(--t2)' }}>2. Retention (Solo Independent Solves)</span>
              <span style={{ color: '#10B981', fontWeight: 800 }}>{retentionPct}%</span>
            </div>
            <div className="pbar">
              <div className="pfill" style={{ width: `${retentionPct}%`, backgroundColor: '#10B981' }}></div>
            </div>
          </div>

          {/* Vector 3: Depth */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontFamily: 'var(--mono)', marginBottom: '4px' }}>
              <span style={{ color: 'var(--t2)' }}>3. Depth (Project Code Defense)</span>
              <span style={{ color: '#F59E0B', fontWeight: 800 }}>{depthPct}%</span>
            </div>
            <div className="pbar">
              <div className="pfill" style={{ width: `${depthPct}%`, backgroundColor: '#F59E0B' }}></div>
            </div>
          </div>

          {/* Vector 4: Consistency */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontFamily: 'var(--mono)', marginBottom: '4px' }}>
              <span style={{ color: 'var(--t2)' }}>4. Consistency (AI-Free Streak & Tasks)</span>
              <span style={{ color: '#A855F7', fontWeight: 800 }}>{consistencyPct}%</span>
            </div>
            <div className="pbar">
              <div className="pfill" style={{ width: `${consistencyPct}%`, backgroundColor: '#A855F7' }}></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
