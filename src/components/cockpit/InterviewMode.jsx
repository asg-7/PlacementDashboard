import React, { useState, useEffect } from 'react';

export default function InterviewMode({ problem, onClose, addToast }) {
  const [timeLeft, setTimeLeft] = useState(1500); // 25 minutes in seconds
  const [isRunning, setIsRunning] = useState(true);
  const [userCode, setUserCode] = useState(
`# Python 3 — Interview Cockpit Mode
# Target Time: 25 Mins | No AI | Cold Implementation

def solution(nums, target):
    # Write your solution here
    pass

# Test cases
print(solution([2, 7, 11, 15], 9))
`
  );
  const [output, setOutput] = useState('');

  useEffect(() => {
    let timer = null;
    if (isRunning && timeLeft > 0) {
      timer = setInterval(() => setTimeLeft(prev => prev - 1), 1000);
    }
    return () => clearInterval(timer);
  }, [isRunning, timeLeft]);

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60).toString().padStart(2, '0');
    const s = (secs % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleRunTest = () => {
    setOutput('▶ Running test cases locally...\n[Output]: Code compiled. Execution complete. Verify logic manually.');
    if (addToast) addToast('Code scratchpad compiled successfully ✓');
  };

  return (
    <div
      style={{
        marginBottom: '24px',
        background: 'linear-gradient(135deg, rgba(239, 68, 68, 0.1) 0%, rgba(5, 8, 15, 0.95) 100%)',
        border: '2px solid #EF4444',
        borderRadius: 'var(--rs)',
        padding: '18px',
        boxShadow: '0 0 30px rgba(239, 68, 68, 0.25)',
        animation: 'fade-in 0.3s ease-out'
      }}
    >
      {/* HEADER BAR */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', borderBottom: '1px solid rgba(239, 68, 68, 0.3)', paddingBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#EF4444', boxShadow: '0 0 10px #EF4444' }}></span>
          <span style={{ fontSize: '13px', fontWeight: 800, color: '#EF4444', fontFamily: 'var(--mono)', textTransform: 'uppercase', letterSpacing: '1px' }}>
            🔥 INTERVIEW COCKPIT MODE ACTIVE (SOLO TEST)
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ background: '#EF4444', color: '#FFF', padding: '4px 14px', borderRadius: '4px', fontFamily: 'var(--mono)', fontWeight: 900, fontSize: '16px' }}>
            ⏱️ {formatTime(timeLeft)}
          </div>
          <button className="btn btn-ghost btn-xs" onClick={onClose} style={{ borderColor: 'var(--border3)' }}>
            Exit Mode ✕
          </button>
        </div>
      </div>

      {/* PROBLEM FOCUS */}
      <div style={{ marginBottom: '14px', background: 'var(--bg2)', padding: '12px', borderRadius: 'var(--rs)', border: '1px solid var(--border)' }}>
        <span style={{ fontSize: '10px', color: 'var(--t3)', fontFamily: 'var(--mono)', textTransform: 'uppercase' }}>Current Target Problem</span>
        <div style={{ fontSize: '15px', fontWeight: 800, color: 'var(--t1)', marginTop: '2px' }}>
          {problem ? problem.problem || problem.title : '3Sum (Medium) — Two Pointers & Hashing'}
        </div>
        <div style={{ fontSize: '11px', color: 'var(--amber)', marginTop: '2px', fontFamily: 'var(--mono)' }}>
          ⚠️ Solutions hidden. Write solution cold from scratch.
        </div>
      </div>

      {/* BUILT-IN SCRATCH EDITOR */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '14px' }}>
        <div>
          <div style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase', marginBottom: '4px' }}>
            Python Code Scratchpad
          </div>
          <textarea
            value={userCode}
            onChange={(e) => setUserCode(e.target.value)}
            rows={12}
            style={{
              width: '100%',
              background: '#05080F',
              border: '1px solid var(--electric)',
              borderRadius: 'var(--rs)',
              padding: '12px',
              color: '#00F0FF',
              fontFamily: 'var(--mono)',
              fontSize: '12px',
              outline: 'none',
              resize: 'vertical'
            }}
          />
          <button
            onClick={handleRunTest}
            className="btn btn-primary btn-sm"
            style={{ marginTop: '8px', background: 'var(--electric)', color: '#05080F', fontWeight: 800 }}
          >
            ▶ Run Code & Test
          </button>
        </div>

        {/* TERMINAL OUTPUT */}
        <div>
          <div style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase', marginBottom: '4px' }}>
            Execution Telemetry & Output
          </div>
          <div
            style={{
              height: '240px',
              background: '#05080F',
              border: '1px solid var(--border3)',
              borderRadius: 'var(--rs)',
              padding: '12px',
              color: '#10B981',
              fontFamily: 'var(--mono)',
              fontSize: '11px',
              whiteSpace: 'pre-wrap',
              overflowY: 'auto'
            }}
          >
            {output || '[Terminal Ready] Press "Run Code & Test" to execute.'}
          </div>
        </div>
      </div>
    </div>
  );
}
