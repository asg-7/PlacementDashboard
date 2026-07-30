import React from 'react';

export default function TerminalActivityLog({ state }) {
  const probs = (state.dsaProblems || []).slice(0, 5);
  const comps = (state.companies || []).filter(c => c.status !== 'not applied').slice(0, 3);

  const logs = [];

  probs.forEach(p => {
    logs.push({
      id: `p-${p.id}`,
      time: p.date || 'Today',
      tag: p.status === 'solved' ? 'SOLVED' : 'ATTEMPTED',
      color: p.status === 'solved' ? '#10B981' : '#F59E0B',
      text: `${p.problem} (${p.difficulty || 'medium'}) — ${p.topic}`,
      integrity: p.status === 'solved' ? '🟢 Verified' : '🟡 Logged'
    });
  });

  comps.forEach(c => {
    logs.push({
      id: `c-${c.id}`,
      time: c.window || 'Recently',
      tag: 'APPLICATION',
      color: 'var(--electric)',
      text: `${c.companyName} — ${c.role} (${c.ctc})`,
      integrity: '🟢 Applied'
    });
  });

  return (
    <div className="card" style={{ background: '#05080F', border: '1px solid var(--border3)', fontFamily: 'var(--mono)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', borderBottom: '1px solid var(--border)', paddingBottom: '8px' }}>
        <span style={{ fontSize: '10px', color: 'var(--electric)', textTransform: 'uppercase', letterSpacing: '1px' }}>
          &gt;_ TERMINAL EXECUTION LOG (LIVE FEED)
        </span>
        <span style={{ fontSize: '10px', color: 'var(--t3)' }}>
          Cockpit OS Telemetry
        </span>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px', overflowY: 'auto' }}>
        {logs.map(log => (
          <div key={log.id} style={{ fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              <span style={{ color: 'var(--t3)' }}>[{log.time}]</span>
              <span style={{ color: log.color, fontWeight: 700 }}>[{log.tag}]</span>
              <span style={{ color: 'var(--t1)' }}>{log.text}</span>
            </div>
            <span style={{ fontSize: '10px', color: 'var(--t2)', whiteSpace: 'nowrap' }}>{log.integrity}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
