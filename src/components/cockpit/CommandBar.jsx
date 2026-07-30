import React, { useState, useEffect, useRef } from 'react';

export default function CommandBar({ isOpen, onClose, onNavigate, mutateState, addToast }) {
  const [query, setQuery] = useState('');
  const inputRef = useRef(null);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (isOpen) onClose();
        else onClose(true); // Toggle
      } else if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCommandExecute = (cmd) => {
    const trimmed = cmd.trim();
    if (!trimmed) return;

    if (trimmed.startsWith('/add dsa')) {
      // Syntax: /add dsa "Problem Name" "Difficulty" "Topic"
      const matches = trimmed.match(/\/add dsa\s+"([^"]+)"\s+"([^"]+)"\s+"([^"]+)"/i) ||
                      trimmed.match(/\/add dsa\s+(.+)/i);
      if (matches) {
        const title = matches[1] || 'New DSA Problem';
        const diff = matches[2]?.toLowerCase() || 'medium';
        const topic = matches[3] || 'Arrays';
        mutateState(draft => {
          if (!draft.dsaProblems) draft.dsaProblems = [];
          draft.dsaProblems.unshift({
            id: `d-${Date.now()}`,
            problem: title,
            difficulty: diff,
            topic: topic,
            platform: 'LeetCode',
            status: 'solved',
            date: new Date().toISOString().slice(0, 10),
            notes: 'Added via Cockpit Command Bar'
          });
        });
        addToast(`Added DSA Problem: "${title}" ✓`);
      }
      onClose();
      return;
    }

    if (trimmed.startsWith('/apply')) {
      const match = trimmed.match(/\/apply\s+(.+)/i);
      if (match) {
        const compName = match[1].trim();
        mutateState(draft => {
          const comp = draft.companies.find(c => c.companyName.toLowerCase().includes(compName.toLowerCase()));
          if (comp) {
            comp.status = 'applied';
          }
        });
        addToast(`Updated status to Applied for: ${compName} ✓`);
      }
      onClose();
      return;
    }

    // Direct View Navigation Commands
    if (trimmed.includes('dsa') || trimmed === '/dsa') {
      onNavigate('dsa');
      addToast('Switched to DSA Cockpit Arena');
    } else if (trimmed.includes('honest') || trimmed === '/honest') {
      onNavigate('honestReset');
      addToast('Switched to Honest Reset Hub');
    } else if (trimmed.includes('company') || trimmed.includes('companies') || trimmed === '/companies') {
      onNavigate('companies');
      addToast('Switched to Company Intel');
    } else if (trimmed.includes('project') || trimmed.includes('projects') || trimmed === '/projects') {
      onNavigate('projects');
      addToast('Switched to Projects');
    } else if (trimmed.includes('profile') || trimmed === '/profile') {
      onNavigate('profile');
      addToast('Switched to Profile');
    } else if (trimmed.includes('roadmap') || trimmed === '/roadmap') {
      onNavigate('roadmap');
      addToast('Switched to Sequential Roadmap');
    } else if (trimmed.includes('ml') || trimmed === '/ml') {
      onNavigate('ml');
      addToast('Switched to ML Roadmap');
    } else if (trimmed.includes('sys') || trimmed.includes('system') || trimmed === '/systemDesign') {
      onNavigate('systemDesign');
      addToast('Switched to System Design');
    } else {
      addToast(`Executed command: "${trimmed}"`);
    }

    onClose();
  };

  const commandPresets = [
    { label: '🚀 /add dsa "3Sum" "Medium" "Arrays"', action: () => handleCommandExecute('/add dsa "3Sum" "Medium" "Arrays"') },
    { label: '🎯 /apply "Goldman Sachs"', action: () => handleCommandExecute('/apply Goldman Sachs') },
    { label: '⚡ /honest — Open Honest Reset Hub', action: () => { onNavigate('honestReset'); onClose(); } },
    { label: '⟨⟩ /dsa — Open DSA Cockpit Arena', action: () => { onNavigate('dsa'); onClose(); } },
    { label: '◈ /companies — Open Company Intel', action: () => { onNavigate('companies'); onClose(); } },
    { label: '▣ /projects — Open Project Defense', action: () => { onNavigate('projects'); onClose(); } }
  ];

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(5, 8, 15, 0.85)',
        backdropFilter: 'blur(12px)',
        zIndex: 1000,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '100px',
        animation: 'fade-in 0.2s ease-out'
      }}
      onClick={onClose}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '620px',
          background: 'var(--bg2)',
          border: '1px solid var(--electric)',
          borderRadius: 'var(--rs)',
          boxShadow: '0 0 40px rgba(0, 229, 255, 0.25)',
          overflow: 'hidden'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* INPUT HEADER */}
        <div style={{ display: 'flex', alignItems: 'center', padding: '14px 18px', borderBottom: '1px solid var(--border)', gap: '12px', background: 'var(--bg)' }}>
          <span style={{ color: 'var(--electric)', fontSize: '16px', fontFamily: 'var(--mono)' }}>&gt;_</span>
          <input
            ref={inputRef}
            type="text"
            placeholder="Type a command or search... (e.g. /add dsa, /apply Goldman, /dsa)"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                handleCommandExecute(query);
              }
            }}
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--t1)',
              fontFamily: 'var(--mono)',
              fontSize: '14px'
            }}
          />
          <kbd style={{ background: 'var(--surface)', padding: '2px 6px', borderRadius: '4px', fontSize: '10px', color: 'var(--t2)', fontFamily: 'var(--mono)', border: '1px solid var(--border3)' }}>
            ESC
          </kbd>
        </div>

        {/* COMMAND PRESETS & SUGGESTIONS */}
        <div style={{ padding: '12px 14px', maxHeight: '320px', overflowY: 'auto' }}>
          <div style={{ fontSize: '10px', fontFamily: 'var(--mono)', color: 'var(--t3)', textTransform: 'uppercase', marginBottom: '8px', letterSpacing: '1px' }}>
            Quick Command Terminal Shortcuts
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {commandPresets
              .filter(p => !query || p.label.toLowerCase().includes(query.toLowerCase()))
              .map((p, idx) => (
                <button
                  key={idx}
                  onClick={p.action}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    borderRadius: 'var(--rs)',
                    background: 'var(--bg3)',
                    border: '1px solid var(--border)',
                    color: 'var(--t1)',
                    fontSize: '12px',
                    fontFamily: 'var(--mono)',
                    textAlign: 'left',
                    cursor: 'pointer',
                    transition: 'all 0.15s'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.borderColor = 'var(--electric)';
                    e.currentTarget.style.background = 'var(--surface)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.borderColor = 'var(--border)';
                    e.currentTarget.style.background = 'var(--bg3)';
                  }}
                >
                  <span>{p.label}</span>
                  <span style={{ fontSize: '10px', color: 'var(--electric)' }}>Execute ↵</span>
                </button>
              ))}
          </div>
        </div>

        {/* FOOTER */}
        <div style={{ padding: '8px 18px', background: 'var(--bg)', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', fontSize: '10px', color: 'var(--t3)', fontFamily: 'var(--mono)' }}>
          <span>Ctrl + K to toggle anywhere</span>
          <span>Placement OS Terminal v2.0</span>
        </div>
      </div>
    </div>
  );
}
