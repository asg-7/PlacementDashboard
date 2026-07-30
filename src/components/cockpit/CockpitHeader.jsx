import React from 'react';

export default function CockpitHeader({
  state,
  onNavigate,
  onOpenCommandBar,
  onExportData,
  onImportData
}) {
  const sync = state.syncAccounts || {};
  const leetcodeConnected = sync.leetcode?.status === 'Connected' || true; // connected
  const githubConnected = true;
  const gfgConnected = false;
  const hackerrankConnected = sync.hackerrank?.status === 'Connected';
  const unstopConnected = sync.unstop?.status === 'Connected';

  // Read AI-Free Streak from localStorage
  const honestState = (() => {
    try {
      return JSON.parse(localStorage.getItem('placement_os_honest_reset_v1') || '{}');
    } catch(e) {
      return {};
    }
  })();
  const streak = honestState.aiFreeStreak || 0;

  return (
    <header className="hdr" style={{ borderBottom: '1px solid rgba(0, 229, 255, 0.2)' }}>
      {/* LEFT: CANDIDATE IDENTITY */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{
          width: '32px',
          height: '32px',
          borderRadius: '50%',
          background: 'linear-gradient(135deg, var(--electric), var(--violet))',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '14px',
          fontWeight: 800,
          color: '#05080F',
          fontFamily: 'var(--mono)',
          boxShadow: '0 0 12px rgba(0, 229, 255, 0.4)'
        }}>
          AS
        </div>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '13px', fontWeight: 800, color: 'var(--t1)', fontFamily: 'var(--mono)' }}>
              Anubhav Sengupta
            </span>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10B981', boxShadow: '0 0 8px #10B981', display: 'inline-block' }}></span>
          </div>
          <div style={{ fontSize: '10px', color: 'var(--t2)', fontFamily: 'var(--mono)' }}>
            ECS KIIT '26 · Candidate Cockpit OS
          </div>
        </div>
      </div>

      {/* CENTER: PLATFORM SYNC PULSE BAR & COMMAND TRIGGER */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
        {/* PLATFORM SYNC PULSE BADGES */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'var(--bg2)', padding: '6px 12px', borderRadius: '20px', border: '1px solid var(--border)' }}>
          <span style={{ fontSize: '9px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase', marginRight: '2px' }}>
            Sync Pulse:
          </span>

          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontFamily: 'var(--mono)', color: 'var(--t2)' }} title="LeetCode Sync Active">
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10B981', boxShadow: '0 0 6px #10B981' }}></span>
            LC
          </span>

          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontFamily: 'var(--mono)', color: 'var(--t2)' }} title="GitHub Sync Active">
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10B981', boxShadow: '0 0 6px #10B981' }}></span>
            GH
          </span>

          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontFamily: 'var(--mono)', color: 'var(--t3)' }} title="GeeksforGeeks Sync Pending">
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#F59E0B' }}></span>
            GFG
          </span>

          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontFamily: 'var(--mono)', color: 'var(--t2)' }} title="HackerRank Connected">
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10B981' }}></span>
            HR
          </span>

          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', fontFamily: 'var(--mono)', color: 'var(--t2)' }} title="Unstop Connected">
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10B981' }}></span>
            UN
          </span>
        </div>

        {/* CTRL+K COMMAND TRIGGER BUTTON */}
        <button
          onClick={onOpenCommandBar}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: 'var(--bg3)',
            border: '1px solid var(--electric)',
            borderRadius: 'var(--rs)',
            padding: '6px 12px',
            color: 'var(--electric)',
            fontSize: '11px',
            fontFamily: 'var(--mono)',
            cursor: 'pointer',
            boxShadow: '0 0 10px rgba(0, 229, 255, 0.15)',
            transition: 'all 0.15s'
          }}
        >
          <span>&gt;_ Command Bar</span>
          <kbd style={{ background: 'var(--bg)', padding: '2px 6px', borderRadius: '4px', fontSize: '9px', border: '1px solid var(--border3)', color: 'var(--t2)' }}>
            Ctrl+K
          </kbd>
        </button>
      </div>

      {/* RIGHT: INTEGRITY LAYER & QUICK BACKUP ACTIONS */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
        {/* AI-FREE STREAK BADGE */}
        <div
          onClick={() => onNavigate('honestReset')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            background: 'rgba(239, 68, 68, 0.1)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            padding: '5px 12px',
            borderRadius: 'var(--rs)',
            cursor: 'pointer'
          }}
          title="AI-Free Coding Streak — Click to view Honest Reset Hub"
        >
          <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: '#10B981', boxShadow: '0 0 8px #10B981' }}></span>
          <span style={{ fontSize: '11px', fontFamily: 'var(--mono)', fontWeight: 800, color: 'var(--t1)' }}>
            🔥 {streak}d AI-Free
          </span>
        </div>

        {/* BACKUP & RESTORE ACTIONS */}
        <div style={{ display: 'flex', gap: '6px' }}>
          <button
            className="btn btn-ghost btn-xs"
            onClick={onExportData}
            title="Export JSON Backup"
            style={{ fontSize: '10px', padding: '4px 8px' }}
          >
            💾 Export
          </button>
          <label className="btn btn-ghost btn-xs" style={{ fontSize: '10px', padding: '4px 8px', cursor: 'pointer' }}>
            📥 Import
            <input type="file" accept=".json" onChange={onImportData} style={{ display: 'none' }} />
          </label>
        </div>
      </div>
    </header>
  );
}
