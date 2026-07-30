import React from 'react';

export default function GapAnalyzer({ state, onNavigate, addToast }) {
  const s = state;
  const dsaSolved = (s.dsaProblems || []).filter(d => d.status === 'solved').length;
  const appSent = s.companies.filter(c => c.status !== 'not applied').length;
  const oas = s.companies.filter(c => c.status === 'oa' || c.status === 'interview' || c.status === 'placed').length;
  const interviews = s.companies.filter(c => c.status === 'interview' || c.status === 'placed').length;
  const offers = s.companies.filter(c => c.status === 'placed').length;

  const companyRequirements = [
    { company: 'Goldman Sachs', targetDsa: 120, reqs: ['Graphs (BFS/DFS)', 'DP', 'System Design'], tier: 0 },
    { company: 'LatentView Analytics', targetDsa: 40, reqs: ['Arrays & SQL', 'EDA', 'Regression'], tier: 3 },
    { company: 'EXL Service', targetDsa: 50, reqs: ['Python Data Structs', 'SQL Window Funcs'], tier: 2 },
    { company: 'Swiggy / Meesho', targetDsa: 90, reqs: ['Trees & BST', 'Dynamic Programming'], tier: 1 },
    { company: 'TCS Digital / Prime', targetDsa: 35, reqs: ['Arrays', 'Aptitude', 'Basic SQL'], tier: 3 }
  ];

  const handleQueueMissing = (compName, reqName) => {
    onNavigate('dsa');
    if (addToast) addToast(`Queued ${reqName} problems for ${compName} target!`);
  };

  return (
    <div style={{ marginBottom: '24px' }}>
      {/* COMPANY SKILL MATCHMAKER RADAR CARDS */}
      <div className="card" style={{ marginBottom: '20px', borderLeft: '4px solid var(--electric)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
          <div>
            <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--electric)', textTransform: 'uppercase', letterSpacing: '1px' }}>
              COMPANY MATCHMAKER & SKILL GAP RADAR
            </span>
            <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
              Requirements Match % & Gap Analysis
            </h3>
          </div>
          <span style={{ fontSize: '11px', color: 'var(--t3)', fontFamily: 'var(--mono)' }}>
            Scrapes DSA & CS Progress
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '12px' }}>
          {companyRequirements.map((cr, idx) => {
            const matchPct = Math.min(100, Math.round((dsaSolved / cr.targetDsa) * 100));
            const isReady = matchPct >= 75;

            return (
              <div
                key={idx}
                style={{
                  background: 'var(--bg2)',
                  border: isReady ? '1px solid #10B981' : '1px solid var(--border)',
                  borderRadius: 'var(--rs)',
                  padding: '12px',
                  display: 'flex',
                  flexDirection: 'column',
                  justify: 'space-between'
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--t1)' }}>{cr.company}</span>
                    <span
                      style={{
                        fontSize: '11px',
                        fontFamily: 'var(--mono)',
                        fontWeight: 800,
                        color: isReady ? '#10B981' : matchPct > 40 ? 'var(--gold)' : '#EF4444'
                      }}
                    >
                      {matchPct}% Match
                    </span>
                  </div>

                  <div className="pbar" style={{ marginBottom: '8px' }}>
                    <div
                      className="pfill"
                      style={{
                        width: `${matchPct}%`,
                        backgroundColor: isReady ? '#10B981' : matchPct > 40 ? 'var(--gold)' : '#EF4444'
                      }}
                    ></div>
                  </div>

                  <div style={{ fontSize: '11px', color: 'var(--t2)', lineHeight: 1.4 }}>
                    <strong>Key Needs:</strong> {cr.reqs.join(', ')}
                  </div>
                </div>

                <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid var(--border3)' }}>
                  <button
                    onClick={() => handleQueueMissing(cr.company, cr.reqs[0])}
                    className="btn btn-ghost btn-xs"
                    style={{ width: '100%', fontSize: '10px', textCenter: 'center', justifyContent: 'center' }}
                  >
                    Queue Missing Skills →
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* VISUAL APPLICATION FUNNEL PYRAMID */}
      <div className="card" style={{ borderLeft: '4px solid var(--gold)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
          <div>
            <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--gold)', textTransform: 'uppercase', letterSpacing: '1px' }}>
              APPLICATION CONVERSION FUNNEL
            </span>
            <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
              Recruitment Conversion Pipeline
            </h3>
          </div>
          <span style={{ fontSize: '11px', color: 'var(--t3)', fontFamily: 'var(--mono)' }}>
            Target: 80 Apps ➔ 20 OAs ➔ 5 Interviews ➔ Offers
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
          <div style={{ background: 'var(--bg2)', padding: '12px', borderRadius: 'var(--rs)', border: '1px solid var(--border)', textAlign: 'center' }}>
            <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase' }}>1. Applications Sent</span>
            <div style={{ fontSize: '24px', fontWeight: 900, color: 'var(--electric)', fontFamily: 'var(--display)', margin: '4px 0' }}>{appSent}</div>
            <span style={{ fontSize: '10px', color: 'var(--t2)' }}>Target: 80</span>
          </div>

          <div style={{ background: 'var(--bg2)', padding: '12px', borderRadius: 'var(--rs)', border: '1px solid var(--border)', textAlign: 'center' }}>
            <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase' }}>2. OAs Received</span>
            <div style={{ fontSize: '24px', fontWeight: 900, color: 'var(--gold)', fontFamily: 'var(--display)', margin: '4px 0' }}>{oas}</div>
            <span style={{ fontSize: '10px', color: 'var(--t2)' }}>Target: 20</span>
          </div>

          <div style={{ background: 'var(--bg2)', padding: '12px', borderRadius: 'var(--rs)', border: '1px solid var(--border)', textAlign: 'center' }}>
            <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase' }}>3. Interviews Shortlisted</span>
            <div style={{ fontSize: '24px', fontWeight: 900, color: '#A855F7', fontFamily: 'var(--display)', margin: '4px 0' }}>{interviews}</div>
            <span style={{ fontSize: '10px', color: 'var(--t2)' }}>Target: 5</span>
          </div>

          <div style={{ background: 'var(--bg2)', padding: '12px', borderRadius: 'var(--rs)', border: '1px solid var(--border)', textAlign: 'center' }}>
            <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase' }}>4. Offers Secured</span>
            <div style={{ fontSize: '24px', fontWeight: 900, color: '#10B981', fontFamily: 'var(--display)', margin: '4px 0' }}>{offers}</div>
            <span style={{ fontSize: '10px', color: 'var(--t2)' }}>Target: ≥ 1 (≥6 LPA)</span>
          </div>
        </div>
      </div>
    </div>
  );
}
