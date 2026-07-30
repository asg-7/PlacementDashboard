import React from 'react';

export default function ThreatDetector({ state, onNavigate }) {
  const s = state;
  const honestState = (() => {
    try { return JSON.parse(localStorage.getItem('placement_os_honest_reset_v1') || '{}'); } catch(e) { return {}; }
  })();

  const dsaSolved = (s.dsaProblems || []).filter(d => d.status === 'solved').length;
  const appSent = (s.companies || []).filter(c => c.status !== 'not applied').length;
  const streak = honestState.aiFreeStreak || 0;
  const projectChecksCount = (() => {
    try { return JSON.parse(localStorage.getItem('placement_os_honest_project_checks') || "[]").length; } catch(e) { return 0; }
  })();

  // Dynamically compute gaps
  const threats = [];

  if (streak < 7) {
    threats.push({
      id: 'ai_streak',
      severity: 'CRITICAL',
      title: 'AI-Free Streak Below Target (<7 Days)',
      description: 'Dependence on AI for practice code will result in failure during live technical rounds.',
      actionLabel: 'Go to Honest Reset',
      action: () => onNavigate('honestReset')
    });
  }

  if (projectChecksCount < 10) {
    threats.push({
      id: 'project_defense',
      severity: 'HIGH',
      title: 'Project Code Defense Audit Pending',
      description: 'You cannot currently explain line-by-line code logic for Tata Steel & EV Battery projects.',
      actionLabel: 'Audit Projects',
      action: () => onNavigate('honestReset')
    });
  }

  if (dsaSolved < 30) {
    threats.push({
      id: 'dsa_volume',
      severity: 'HIGH',
      title: 'DSA Solved Volume Below Baseline (<30 Solves)',
      description: 'Online Assessments require speed on Arrays, Binary Search, Trees & DP.',
      actionLabel: 'Open DSA Arena',
      action: () => onNavigate('dsa')
    });
  }

  if (appSent < 5) {
    threats.push({
      id: 'apps_volume',
      severity: 'MEDIUM',
      title: 'Active Application Volume Low (<5 Sent)',
      description: 'Open rolling application windows for LatentView, EXL, and Genpact are active right now.',
      actionLabel: 'View Open Companies',
      action: () => onNavigate('companies')
    });
  }

  // Ensure top 3 threats
  const displayThreats = threats.slice(0, 3);

  return (
    <div className="card" style={{ borderLeft: '4px solid #EF4444' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
        <div>
          <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: '#EF4444', textTransform: 'uppercase', letterSpacing: '1px' }}>
            RIGHT RAIL INTELLIGENCE
          </span>
          <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
            ⚠️ Threat Detector & Performance Gaps
          </h3>
        </div>
        <span className="badge b-red" style={{ fontSize: '9px' }}>
          {displayThreats.length} Gaps Flagged
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {displayThreats.map(t => (
          <div
            key={t.id}
            style={{
              padding: '10px 12px',
              borderRadius: 'var(--rs)',
              background: 'var(--bg2)',
              border: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '10px'
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                <span className={`badge ${t.severity === 'CRITICAL' ? 'b-red' : 'b-amber'}`} style={{ fontSize: '8px' }}>
                  {t.severity}
                </span>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t1)' }}>
                  {t.title}
                </span>
              </div>
              <div style={{ fontSize: '11px', color: 'var(--t2)', lineHeight: 1.4 }}>
                {t.description}
              </div>
            </div>

            <button
              onClick={t.action}
              className="btn btn-ghost btn-xs"
              style={{ fontSize: '10px', whitespace: 'nowrap', borderColor: 'var(--border3)' }}
            >
              {t.actionLabel} →
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
