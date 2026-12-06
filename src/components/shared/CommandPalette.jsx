import { useEffect, useMemo, useRef, useState } from 'react';
import { ALL_ROUTES } from '../../shell/routes';

export default function CommandPalette({ open, onClose, state, onNavigate, onExportJson, onOpenAi }) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
      return undefined;
    }
    const timer = setTimeout(() => inputRef.current?.focus(), 20);
    return () => clearTimeout(timer);
  }, [open]);

  const items = useMemo(() => {
    const out = [];

    for (const r of ALL_ROUTES) {
      out.push({
        id: `route-${r.id}`,
        group: 'Navigation',
        title: r.label,
        subtitle: r.description,
        badge: `#/${r.id}`,
        onSelect: () => onNavigate(r.id)
      });
    }

    out.push({
      id: 'alias-outreach',
      group: 'Navigation',
      title: 'Outreach & Referrals',
      subtitle: 'Alumni, recruiters, and guided outreach templates',
      badge: 'Applications',
      onSelect: () => onNavigate('applications', { tab: 'outreach' })
    });

    out.push({
      id: 'action-ai-drawer',
      group: 'Actions',
      title: 'Open Local AI Coach Drawer',
      subtitle: 'Contextual Ollama / deterministic assistant (Ctrl+J)',
      badge: 'Ctrl+J',
      onSelect: () => onOpenAi?.()
    });

    out.push({
      id: 'action-export-json',
      group: 'Actions',
      title: 'Export JSON Backup',
      subtitle: 'Download full versioned placement-os-2027 snapshot',
      badge: 'Backup',
      onSelect: () => onExportJson?.()
    });

    const jobs = Array.isArray(state?.jobs) ? state.jobs : [];
    for (const j of jobs.slice(0, 80)) {
      out.push({
        id: `job-${j.id}`,
        group: 'Jobs',
        title: `${j.title} — ${j.company}`,
        subtitle: `${j.location || 'Location unknown'} · ${j.eligibilityResult || 'unclear'}`,
        badge: 'Job',
        onSelect: () => onNavigate('jobs')
      });
    }

    const apps = Array.isArray(state?.applications) ? state.applications : [];
    for (const a of apps.filter((x) => !x.archived).slice(0, 60)) {
      out.push({
        id: `app-${a.id}`,
        group: 'Applications',
        title: `${a.company} — ${a.role}`,
        subtitle: `Status: ${a.status}`,
        badge: a.status,
        onSelect: () => onNavigate('applications')
      });
    }

    const projects = Array.isArray(state?.projects) ? state.projects : [];
    for (const p of projects.slice(0, 40)) {
      out.push({
        id: `proj-${p.id}`,
        group: 'Projects',
        title: p.name,
        subtitle: p.status || p.decision || 'Project',
        badge: p.resumeReady ? 'Resume Ready' : 'Project',
        onSelect: () => onNavigate('projects')
      });
    }

    const playlists = Array.isArray(state?.playlists) ? state.playlists : [];
    for (const pl of playlists.slice(0, 30)) {
      out.push({
        id: `pl-${pl.id}`,
        group: 'Playlists',
        title: pl.title,
        subtitle: pl.channel || 'YouTube playlist',
        badge: 'Learning',
        onSelect: () => onNavigate('learning')
      });
    }

    return out;
  }, [state, onNavigate, onExportJson, onOpenAi]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items.slice(0, 12);
    return items
      .filter((it) => `${it.title} ${it.subtitle} ${it.group} ${it.badge}`.toLowerCase().includes(q))
      .slice(0, 14);
  }, [items, query]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onSelect();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, filtered, activeIndex]);

  if (!open) return null;

  return (
    <div
      className="mvp-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      data-testid="command-palette-backdrop"
    >
      <div
        className="cmd-palette-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Quick jump and search"
        data-testid="command-palette"
      >
        <div className="cmd-palette-input-row">
          <input
            ref={inputRef}
            type="search"
            className="cmd-palette-input"
            placeholder="Jump to view, job, application, project, or action..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            data-testid="command-palette-input"
          />
          <kbd className="cmd-kbd">ESC</kbd>
        </div>

        <div className="cmd-palette-results" role="listbox" aria-label="Search results">
          {filtered.length === 0 ? (
            <div className="mvp-muted-note" style={{ padding: '16px', textAlign: 'center' }}>
              No matching views or saved records for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === activeIndex}
                className={`cmd-palette-item ${idx === activeIndex ? 'active' : ''}`}
                onMouseEnter={() => setActiveIndex(idx)}
                onClick={() => {
                  item.onSelect();
                  onClose();
                }}
              >
                <div style={{ minWidth: 0, textAlign: 'left' }}>
                  <div className="cmd-item-title">{item.title}</div>
                  <div className="cmd-item-sub">{item.subtitle}</div>
                </div>
                <span className="mvp-badge mvp-badge-neutral" style={{ flexShrink: 0 }}>
                  {item.badge}
                </span>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
