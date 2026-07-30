import React from 'react';
import { dsaTopicsData } from '../../data/dsaTopics';
import { useProgress } from '../../hooks/useProgress';

export default function PatternMatrix({ state, addToast }) {
  const { done: dsaRoadmapProgress, toggle: toggleRoadmapProblem } = useProgress('dsa_roadmap');
  const { done: striverProgress } = useProgress('striver_a2z');
  const { done: neetcodeProgress } = useProgress('neetcode_150');

  const isSolved = (prob) => {
    if (prob.id) {
      if (prob.id.startsWith('nc-')) return neetcodeProgress.has(prob.id);
      if (prob.id.startsWith('s-')) return striverProgress.has(prob.id);
      if (prob.id.startsWith('d-') || prob.id.startsWith('d1')) return dsaRoadmapProgress.has(prob.id);
    }
    const foundInKits = (state.dsaProblems || []).some(
      x => x.problem.toLowerCase() === prob.title.toLowerCase() && x.status === 'solved'
    );
    if (foundInKits) return true;
    return dsaRoadmapProgress.has(prob.id || prob.title);
  };

  return (
    <div className="card" style={{ marginBottom: '20px', borderLeft: '4px solid var(--electric)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid var(--border)', paddingBottom: '10px' }}>
        <div>
          <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--electric)', textTransform: 'uppercase', letterSpacing: '1px' }}>
            PATTERNS HEATMAP MATRIX
          </span>
          <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--t1)', margin: 0 }}>
            DSA Pattern Coverage & Visual Gap Heatmap
          </h3>
        </div>
        <div style={{ display: 'flex', gap: '12px', fontSize: '11px', fontFamily: 'var(--mono)' }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '2px', backgroundColor: '#10B981' }}></span> Solved (🟢 Verified)
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '8px', height: '8px', borderRadius: '2px', backgroundColor: 'var(--bg3)', border: '1px solid var(--border3)' }}></span> Pending
          </span>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
        {dsaTopicsData.map(topic => {
          const probs = topic.problems || [];
          const solvedCount = probs.filter(isSolved).length;
          const totalCount = probs.length;
          const pct = totalCount > 0 ? Math.round((solvedCount / totalCount) * 100) : 0;

          return (
            <div
              key={topic.id}
              style={{
                background: 'var(--bg2)',
                border: '1px solid var(--border)',
                borderRadius: 'var(--rs)',
                padding: '12px'
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--t1)' }}>{topic.title}</span>
                <span style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: pct === 100 ? '#10B981' : 'var(--t3)' }}>
                  {solvedCount}/{totalCount}
                </span>
              </div>

              {/* HEATMAP CELLS */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                {probs.map((p, idx) => {
                  const done = isSolved(p);
                  return (
                    <div
                      key={p.id || idx}
                      onClick={() => {
                        toggleRoadmapProblem(p.id || p.title);
                        if (addToast) addToast(`Toggled: ${p.title}`);
                      }}
                      title={`${p.title} (${p.difficulty}) - ${done ? 'Solved' : 'Pending'}`}
                      style={{
                        width: '14px',
                        height: '14px',
                        borderRadius: '2px',
                        backgroundColor: done ? '#10B981' : 'var(--bg3)',
                        border: done ? '1px solid #10B981' : '1px solid var(--border)',
                        boxShadow: done ? '0 0 6px rgba(16, 185, 129, 0.4)' : 'none',
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
