import { useMemo, useRef, useState } from 'react';
import { normalizeUrlKey } from '../../domain/canonicalModel';
import { dsaPatternsData } from '../../data/dsaPatterns';
import { sqlPatternsData } from '../../data/sqlPatterns';
import { normalizePatternName, normalizeSqlTopicName } from '../../domain/learningAndDsa';

function findCanonicalMatch(nodeProb, problems = []) {
  const pid = String(nodeProb.id || '').toLowerCase();
  const linkKey = normalizeUrlKey(nodeProb.link);
  const titleKey = String(nodeProb.title || '').trim().toLowerCase();

  return (
    problems.find(
      (p) =>
        (pid &&
          (String(p.id || '').toLowerCase() === pid ||
            String(p.canonicalProblemId || '').toLowerCase() === pid ||
            String(p.platformId || '').toLowerCase() === pid)) ||
        (linkKey && normalizeUrlKey(p.url) === linkKey) ||
        (titleKey && String(p.title || '').trim().toLowerCase() === titleKey)
    ) || null
  );
}

function getProblemSolveInfo(nodeProb, problems = [], todayIso = new Date().toISOString().slice(0, 10)) {
  const match = findCanonicalMatch(nodeProb, problems);
  if (!match) {
    return {
      solved: false,
      independent: false,
      assisted: false,
      platformAccepted: false,
      dueForRevision: false,
      match: null
    };
  }
  const independent = Boolean(
    match.independentSolved ||
      match.masteryState === 'solved_independent' ||
      match.masteryState === 'interview_ready'
  );
  const assisted =
    !independent &&
    (match.masteryState === 'solved_assisted' ||
      (Number(match.attemptCount) || 0) > 0 ||
      Boolean(match.platformAccepted));
  const solved = independent || assisted;
  const dueForRevision = Boolean(match.nextRevisionDate && match.nextRevisionDate <= todayIso);
  return {
    solved,
    independent,
    assisted,
    platformAccepted: Boolean(match.platformAccepted),
    dueForRevision,
    match
  };
}

function computeNodeStats(node, problems = [], todayIso) {
  const seen = new Map();
  const recurse = (n) => {
    if (Array.isArray(n.problems)) {
      for (const prob of n.problems) {
        const key = prob.id || normalizeUrlKey(prob.link) || String(prob.title || '').toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.set(key, getProblemSolveInfo(prob, problems, todayIso));
      }
    }
    if (Array.isArray(n.children)) {
      for (const child of n.children) recurse(child);
    }
  };
  recurse(node);

  let solved = 0;
  let independent = 0;
  let assisted = 0;
  let dueForRevision = 0;
  for (const info of seen.values()) {
    if (info.solved) solved += 1;
    if (info.independent) independent += 1;
    if (info.assisted) assisted += 1;
    if (info.dueForRevision) dueForRevision += 1;
  }
  const total = seen.size;
  const unsolved = Math.max(0, total - solved);
  const pct = total > 0 ? Math.round((solved / total) * 100) : 0;

  // Transparent node health: never colour a node Weak when < 2 attempted problems
  let health = 'Not started';
  if (solved >= 2 && independent / solved < 0.5) health = 'Weak';
  else if (dueForRevision >= 2) health = 'Weak';
  else if (solved === 0) health = 'Not started';
  else if (solved < 2) health = 'Insufficient data';
  else if (solved >= 5 && independent / solved >= 0.8) health = 'Strong';
  else health = 'Developing';

  return { solved, independent, assisted, unsolved, dueForRevision, total, pct, health };
}

function resolveCanonicalPatternFromPath(pathNames = [], mode = 'dsa') {
  if (mode === 'sql') {
    return normalizeSqlTopicName(pathNames[0] || pathNames[pathNames.length - 1] || '');
  }
  for (let i = pathNames.length - 1; i >= 0; i -= 1) {
    const raw = String(pathNames[i] || '').trim().toLowerCase();
    if (!raw) continue;
    if (
      raw.includes('two pointer') ||
      raw.includes('sliding') ||
      raw.includes('stack') ||
      raw.includes('binary search') ||
      raw.includes('linked') ||
      raw.includes('trie') ||
      raw.includes('tree') ||
      raw.includes('heap') ||
      raw.includes('priority') ||
      raw.includes('backtrack') ||
      raw.includes('graph') ||
      raw.includes('dp') ||
      raw.includes('dynamic') ||
      raw.includes('greedy') ||
      raw.includes('bit') ||
      raw.includes('array') ||
      raw.includes('hash')
    ) {
      return normalizePatternName(pathNames[i]);
    }
  }
  return normalizePatternName(pathNames[0] || '');
}

const HEALTH_STYLE = {
  Weak: { border: '#f87171', badge: 'not_eligible', label: 'Weak' },
  Developing: { border: '#fbbf24', badge: 'warn', label: 'Developing' },
  Strong: { border: '#34d399', badge: 'likely_eligible', label: 'Strong' },
  'Insufficient data': { border: 'var(--border2)', badge: 'neutral', label: 'Not enough data' },
  'Not started': { border: 'var(--border)', badge: 'neutral', label: 'Not started' }
};

function nodeMatchesFilter(node, problems, statusFilter, searchQuery, todayIso) {
  const q = searchQuery.trim().toLowerCase();
  const stats = computeNodeStats(node, problems, todayIso);

  if (statusFilter === 'unsolved' && stats.unsolved === 0 && stats.total > 0) return false;
  if (statusFilter === 'independent' && stats.independent === 0) return false;
  if (statusFilter === 'assisted' && stats.assisted === 0) return false;
  if (statusFilter === 'weak' && stats.health !== 'Weak') return false;
  if (statusFilter === 'revision' && stats.dueForRevision === 0) return false;

  if (!q) return true;
  const selfText = `${node.name || ''} ${node.description || ''}`.toLowerCase();
  if (selfText.includes(q)) return true;
  if (Array.isArray(node.problems) && node.problems.some((p) => (p.title || '').toLowerCase().includes(q))) {
    return true;
  }
  if (Array.isArray(node.children)) {
    return node.children.some((c) => nodeMatchesFilter(c, problems, statusFilter, searchQuery, todayIso));
  }
  return false;
}

function MindmapTreeNode({
  node,
  activeColor,
  problems,
  selectedLeafId,
  onSelectLeaf,
  collapsedIds,
  onToggleCollapse,
  statusFilter,
  searchQuery,
  todayIso,
  pathNames = [],
  isRoot = false,
  depth = 0
}) {
  if (!isRoot && !nodeMatchesFilter(node, problems, statusFilter, searchQuery, todayIso)) {
    return null;
  }

  const stats = computeNodeStats(node, problems, todayIso);
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const isLeaf = !hasChildren;
  const isCollapsed = collapsedIds.has(node.id);
  const isSelectedLeaf = isLeaf && selectedLeafId === node.id;
  const nextPath = [...pathNames, node.name];
  const hStyle = HEALTH_STYLE[stats.health] || HEALTH_STYLE['Not started'];

  const visibleChildren = hasChildren && !isCollapsed
    ? node.children.filter((c) => nodeMatchesFilter(c, problems, statusFilter, searchQuery, todayIso))
    : [];

  const boxStyle = {
    display: 'inline-flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    padding: '7px 11px',
    borderRadius: '8px',
    background: isRoot || isSelectedLeaf ? `${activeColor}20` : 'var(--bg2)',
    border: `1px solid ${isRoot || isSelectedLeaf ? activeColor : stats.health === 'Weak' ? '#f87171' : hStyle.border}`,
    boxShadow: isRoot || isSelectedLeaf ? `0 0 10px ${activeColor}30` : 'none',
    color: isRoot || isSelectedLeaf ? activeColor : 'var(--t1)',
    fontSize: '12px',
    fontWeight: isRoot || !isLeaf || isSelectedLeaf ? 600 : 400,
    whiteSpace: 'nowrap',
    gap: '3px',
    position: 'relative',
    zIndex: 2
  };

  const innerRow = (
    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
      <span>{node.name}</span>
      <span
        style={{
          fontSize: '10px',
          fontFamily: 'var(--mono)',
          background: stats.solved === stats.total && stats.total > 0 ? 'rgba(34, 197, 94, 0.2)' : 'rgba(255,255,255,0.08)',
          color: stats.solved === stats.total && stats.total > 0 ? '#34d399' : 'var(--t2)',
          padding: '2px 6px',
          borderRadius: '4px'
        }}
        title={`${stats.independent} independent, ${stats.assisted} assisted, ${stats.unsolved} unsolved`}
      >
        {stats.solved}/{stats.total} Qs ({stats.pct}%)
      </span>
      {stats.health !== 'Not started' && (
        <span className={`mvp-badge mvp-badge-${hStyle.badge}`} style={{ fontSize: '9px', padding: '1px 5px' }}>
          {hStyle.label}
        </span>
      )}
      {isLeaf && <span style={{ fontSize: '10px', opacity: 0.75 }}>↗</span>}
    </div>
  );

  return (
    <div style={{ display: 'flex', alignItems: 'center', position: 'relative', margin: '6px 0' }}>
      {isLeaf ? (
        <button
          type="button"
          style={{ ...boxStyle, cursor: 'pointer', textAlign: 'left' }}
          onClick={() => onSelectLeaf(node, nextPath)}
          data-testid={`mindmap-leaf-${node.id}`}
          aria-pressed={isSelectedLeaf}
          title={node.description || node.name}
        >
          {innerRow}
          {node.description && (
            <span style={{ fontSize: '10px', color: 'var(--t2)', maxWidth: '240px', whiteSpace: 'normal' }}>
              {node.description}
            </span>
          )}
        </button>
      ) : (
        <div style={boxStyle} title={node.description || node.name}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            {innerRow}
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              style={{ padding: '1px 6px', fontSize: '10px' }}
              onClick={() => onToggleCollapse(node.id)}
              aria-expanded={!isCollapsed}
              aria-label={`${isCollapsed ? 'Expand' : 'Collapse'} ${node.name}`}
            >
              {isCollapsed ? `+${node.children.length}` : '−'}
            </button>
          </div>
          {node.description && (
            <span style={{ fontSize: '10px', color: 'var(--t2)', maxWidth: '260px', whiteSpace: 'normal', fontWeight: 400 }}>
              {node.description}
            </span>
          )}
        </div>
      )}

      {visibleChildren.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', paddingLeft: '28px', position: 'relative' }}>
          <div
            style={{
              position: 'absolute',
              top: 0,
              bottom: 0,
              left: 0,
              width: '28px',
              pointerEvents: 'none',
              zIndex: 1
            }}
          >
            {visibleChildren.map((child, idx) => {
              const topPct = `${((idx + 0.5) / visibleChildren.length) * 100}%`;
              return (
                <svg
                  key={child.id}
                  style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    width: '28px',
                    height: '100%',
                    overflow: 'visible'
                  }}
                >
                  <path
                    d={`M 0,50% C 14,50% 14,${topPct} 28,${topPct}`}
                    fill="none"
                    stroke={activeColor}
                    strokeWidth="2"
                    opacity="0.5"
                  />
                </svg>
              );
            })}
          </div>
          {visibleChildren.map((child) => (
            <MindmapTreeNode
              key={child.id}
              node={child}
              activeColor={activeColor}
              problems={problems}
              selectedLeafId={selectedLeafId}
              onSelectLeaf={onSelectLeaf}
              collapsedIds={collapsedIds}
              onToggleCollapse={onToggleCollapse}
              statusFilter={statusFilter}
              searchQuery={searchQuery}
              todayIso={todayIso}
              pathNames={nextPath}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function AccessibleOutlineNode({
  node,
  problems,
  selectedLeafId,
  onSelectLeaf,
  statusFilter,
  searchQuery,
  todayIso,
  pathNames = [],
  depth = 0
}) {
  if (!nodeMatchesFilter(node, problems, statusFilter, searchQuery, todayIso)) return null;
  const stats = computeNodeStats(node, problems, todayIso);
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const isLeaf = !hasChildren;
  const nextPath = [...pathNames, node.name];
  const hStyle = HEALTH_STYLE[stats.health] || HEALTH_STYLE['Not started'];

  return (
    <div style={{ marginLeft: `${depth * 14}px`, marginTop: '6px' }}>
      <div className="mvp-checkpoint-card" style={{ padding: '8px 10px' }}>
        <div className="mvp-job-top">
          <div>
            <strong>{node.name}</strong>{' '}
            <span className="mvp-badge mvp-badge-neutral">
              {stats.solved}/{stats.total} Qs ({stats.pct}%)
            </span>{' '}
            <span className="mvp-badge mvp-badge-likely_eligible">Indep: {stats.independent}</span>{' '}
            <span className="mvp-badge mvp-badge-warn">Assisted: {stats.assisted}</span>{' '}
            <span className={`mvp-badge mvp-badge-${hStyle.badge}`}>{hStyle.label}</span>
            {node.description && <div className="mvp-muted-note" style={{ marginTop: '2px' }}>{node.description}</div>}
          </div>
          {isLeaf && (
            <button
              type="button"
              className={`btn btn-xs ${selectedLeafId === node.id ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => onSelectLeaf(node, nextPath)}
            >
              View Problems ({stats.total})
            </button>
          )}
        </div>
      </div>
      {hasChildren &&
        node.children.map((c) => (
          <AccessibleOutlineNode
            key={c.id}
            node={c}
            problems={problems}
            selectedLeafId={selectedLeafId}
            onSelectLeaf={onSelectLeaf}
            statusFilter={statusFilter}
            searchQuery={searchQuery}
            todayIso={todayIso}
            pathNames={nextPath}
            depth={depth + 1}
          />
        ))}
    </div>
  );
}

export default function DsaMindmapPanel({
  mode = 'dsa',
  treeData = null,
  dsaProblems = [],
  onLogProblemAttempt,
  onSelectProblem
}) {
  const isSql = mode === 'sql';
  const dataset = useMemo(
    () => (Array.isArray(treeData) ? treeData : isSql ? sqlPatternsData : dsaPatternsData),
    [treeData, isSql]
  );

  const [selectedCatId, setSelectedCatId] = useState(dataset[0]?.id || (isSql ? 'sql-foundations' : 'array'));
  const [selectedLeafState, setSelectedLeafState] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [viewMode, setViewMode] = useState('tree'); // 'tree' | 'list'
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [collapsedIds, setCollapsedIds] = useState(() => new Set());
  const dragRef = useRef(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const domainProblems = useMemo(
    () => (dsaProblems || []).filter((p) => (p.domain || 'dsa') === (isSql ? 'sql' : 'dsa')),
    [dsaProblems, isSql]
  );

  const selectedCategory = useMemo(
    () => dataset.find((c) => c.id === selectedCatId) || dataset[0],
    [dataset, selectedCatId]
  );

  const selectedLeaf = selectedLeafState?.node || null;

  const overallStats = useMemo(() => {
    const seen = new Map();
    const walk = (n) => {
      if (Array.isArray(n.problems)) {
        for (const p of n.problems) {
          const key = p.id || normalizeUrlKey(p.link) || String(p.title || '').toLowerCase();
          if (key && !seen.has(key)) seen.set(key, getProblemSolveInfo(p, domainProblems, todayIso));
        }
      }
      if (Array.isArray(n.children)) n.children.forEach(walk);
    };
    dataset.forEach(walk);
    let solved = 0;
    let independent = 0;
    let assisted = 0;
    for (const info of seen.values()) {
      if (info.solved) solved += 1;
      if (info.independent) independent += 1;
      if (info.assisted) assisted += 1;
    }
    return { solved, independent, assisted, total: seen.size };
  }, [dataset, domainProblems, todayIso]);

  const activeColor = selectedCategory?.color || '#00E5FF';

  const handleToggleCollapse = (id) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handlePointerDown = (e) => {
    if (e.target.closest('button') || e.target.closest('a')) return;
    dragRef.current = { startX: e.clientX - pan.x, startY: e.clientY - pan.y };
  };

  const handlePointerMove = (e) => {
    if (!dragRef.current) return;
    setPan({ x: e.clientX - dragRef.current.startX, y: e.clientY - dragRef.current.startY });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  return (
    <div className="card" data-testid={isSql ? 'sql-mindmap-panel' : 'dsa-mindmap-panel'}>
      <div className="card-header-row" style={{ marginBottom: '10px' }}>
        <div>
          <h3>
            {isSql
              ? 'SQL Interview Prep Mind Map — Topic → Pattern / Technique → Practice Problems'
              : 'Interactive DSA Mind Map — Topic → Pattern → Technique → Problems'}
          </h3>
          <p className="mvp-muted-note">
            {isSql
              ? 'First-party SQL curriculum covering 12 core topic groups with query templates, dialect notes, and practice problems.'
              : 'Local curriculum taxonomy modelled on Topic → Pattern → Technique hierarchy (18 topics). Click any technique node to open linked problems, or switch to List view on mobile.'}
          </p>
        </div>
        <span className="mvp-badge mvp-badge-likely_eligible" data-testid="mindmap-overall-solved">
          {overallStats.solved}/{overallStats.total} Qs Solved ({overallStats.independent} Independent · {overallStats.assisted} Assisted)
        </span>
      </div>

      {/* Search, Filters, Zoom & Accessible View Switch */}
      <div className="mvp-filters-row" style={{ marginBottom: '10px' }}>
        <input
          type="search"
          aria-label={isSql ? 'Search SQL mind map' : 'Search DSA mind map'}
          placeholder="Search topic, pattern, technique or problem..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          data-testid="mindmap-search-input"
        />
        <select
          aria-label="Filter mind map nodes"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          data-testid="mindmap-status-filter"
        >
          <option value="all">All Nodes</option>
          <option value="unsolved">Unsolved</option>
          <option value="independent">Solved Independently</option>
          <option value="assisted">Assisted Only</option>
          <option value="weak">Weak Patterns</option>
          <option value="revision">Due for Revision</option>
        </select>
        <div style={{ display: 'flex', gap: '4px', alignItems: 'center', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn btn-xs ${viewMode === 'tree' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setViewMode('tree')}
            data-testid="mindmap-view-tree"
          >
            Visual Map
          </button>
          <button
            type="button"
            className={`btn btn-xs ${viewMode === 'list' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setViewMode('list')}
            data-testid="mindmap-view-list"
          >
            List View (A11y)
          </button>
          {viewMode === 'tree' && (
            <>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.1).toFixed(2)))} aria-label="Zoom out">
                −
              </button>
              <span className="mvp-muted-note" style={{ fontSize: '11px', minWidth: '38px', textAlign: 'center' }}>
                {Math.round(zoom * 100)}%
              </span>
              <button type="button" className="btn btn-ghost btn-xs" onClick={() => setZoom((z) => Math.min(1.6, +(z + 0.1).toFixed(2)))} aria-label="Zoom in">
                +
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => {
                  setZoom(1);
                  setPan({ x: 0, y: 0 });
                }}
              >
                Reset
              </button>
            </>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="mvp-pill-row" style={{ marginBottom: '10px', fontSize: '11px' }} aria-label="Mind map legend">
        <span className="mvp-badge mvp-badge-neutral">Not started / Not enough data (&lt;2 attempts)</span>
        <span className="mvp-badge mvp-badge-not_eligible">Weak (&lt;50% indep or 2+ overdue)</span>
        <span className="mvp-badge mvp-badge-warn">Developing (50–79% indep)</span>
        <span className="mvp-badge mvp-badge-likely_eligible">Strong (≥80% indep &amp; ≥5 attempts)</span>
      </div>

      {/* Category pills showing Qs solved per topic */}
      <div
        className="mvp-pill-row"
        style={{ paddingBottom: '10px', borderBottom: '1px solid var(--border)' }}
        role="tablist"
        aria-label={isSql ? 'SQL Mindmap Topic Categories' : 'DSA Mindmap Pattern Categories'}
      >
        {dataset.map((cat) => {
          const st = computeNodeStats(cat, domainProblems, todayIso);
          const active = cat.id === selectedCategory?.id;
          return (
            <button
              key={cat.id}
              type="button"
              className={`btn btn-xs ${active ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => {
                setSelectedCatId(cat.id);
                setSelectedLeafState(null);
              }}
              data-testid={`mindmap-cat-${cat.id}`}
            >
              <span>{cat.name}</span>
              <strong>({st.solved}/{st.total})</strong>
            </button>
          );
        })}
      </div>

      {/* Visual Mind Map Canvas or Accessible Outline */}
      {viewMode === 'tree' ? (
        <div
          className="mvp-table-wrap"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          style={{
            marginTop: '10px',
            background: 'var(--bg1)',
            border: '1px solid var(--border)',
            borderRadius: '10px',
            padding: '16px',
            overflow: 'auto',
            cursor: 'grab',
            minHeight: '220px'
          }}
        >
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'top left',
              transition: dragRef.current ? 'none' : 'transform 0.15s ease'
            }}
          >
            <MindmapTreeNode
              node={selectedCategory}
              activeColor={activeColor}
              problems={domainProblems}
              selectedLeafId={selectedLeaf?.id}
              onSelectLeaf={(leaf, pathNames) => setSelectedLeafState({ node: leaf, pathNames })}
              collapsedIds={collapsedIds}
              onToggleCollapse={handleToggleCollapse}
              statusFilter={statusFilter}
              searchQuery={searchQuery}
              todayIso={todayIso}
              isRoot
            />
          </div>
        </div>
      ) : (
        <div style={{ marginTop: '10px' }} data-testid="mindmap-accessible-list">
          <AccessibleOutlineNode
            node={selectedCategory}
            problems={domainProblems}
            selectedLeafId={selectedLeaf?.id}
            onSelectLeaf={(leaf, pathNames) => setSelectedLeafState({ node: leaf, pathNames })}
            statusFilter={statusFilter}
            searchQuery={searchQuery}
            todayIso={todayIso}
          />
        </div>
      )}

      {/* Leaf technique & problem drawer */}
      {selectedLeaf && (
        <div className="mvp-elig-box" style={{ marginTop: '10px' }} data-testid="mindmap-leaf-drawer">
          <div className="card-header-row">
            <div>
              <strong>
                {selectedCategory.name} → {selectedLeaf.name}
              </strong>{' '}
              <span className="mvp-muted-note">
                ({computeNodeStats(selectedLeaf, domainProblems, todayIso).solved}/
                {computeNodeStats(selectedLeaf, domainProblems, todayIso).total} Qs solved)
              </span>
              {selectedLeaf.description && (
                <div className="mvp-muted-note" style={{ marginTop: '2px' }}>{selectedLeaf.description}</div>
              )}
            </div>
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => setSelectedLeafState(null)}>
              Close
            </button>
          </div>

          {isSql && (selectedLeaf.queryTemplate || selectedLeaf.interviewPrompt) && (
            <div className="card" style={{ marginTop: '8px', padding: '10px', background: 'var(--bg1)' }}>
              {selectedLeaf.dialect && (
                <div className="mvp-muted-note"><strong>Dialect:</strong> {selectedLeaf.dialect}</div>
              )}
              {selectedLeaf.prerequisites && (
                <div className="mvp-muted-note"><strong>Prerequisites:</strong> {selectedLeaf.prerequisites}</div>
              )}
              {selectedLeaf.interviewPrompt && (
                <div className="mvp-muted-note" style={{ marginTop: '4px' }}>
                  <strong>Common Interview Prompt:</strong> {selectedLeaf.interviewPrompt}
                </div>
              )}
              {selectedLeaf.queryTemplate && (
                <pre style={{ marginTop: '6px', fontSize: '11px', overflowX: 'auto', color: 'var(--electric)' }}>
                  {selectedLeaf.queryTemplate}
                </pre>
              )}
            </div>
          )}

          {!selectedLeaf.problems || selectedLeaf.problems.length === 0 ? (
            <div className="mvp-muted-note" style={{ marginTop: '6px' }}>
              No curated problems mapped to this technique yet — log custom problems using the Log Problem form.
            </div>
          ) : (
            <ul className="mvp-task-list" style={{ marginTop: '8px' }}>
              {selectedLeaf.problems.map((prob) => {
                const info = getProblemSolveInfo(prob, domainProblems, todayIso);
                const targetPattern = resolveCanonicalPatternFromPath(
                  selectedLeafState?.pathNames || [selectedCategory.name, selectedLeaf.name],
                  mode
                );
                return (
                  <li
                    key={prob.id}
                    className="mvp-action-row"
                    data-testid={`mindmap-problem-${prob.id}`}
                  >
                    <div>
                      <div className="mvp-job-title-row">
                        <strong>{prob.title}</strong>
                        {prob.platform && <span className="mvp-badge mvp-badge-neutral">{prob.platform}</span>}
                        {info.independent ? (
                          <span className="mvp-badge mvp-badge-likely_eligible">Independent ✓</span>
                        ) : info.assisted ? (
                          <span className="mvp-badge mvp-badge-warn">Assisted ✓</span>
                        ) : (
                          <span className="mvp-badge mvp-badge-neutral">Unsolved</span>
                        )}
                      </div>
                      {info.match?.mistakeNotes && (
                        <div className="mvp-muted-note" style={{ marginTop: '4px' }}>
                          Mistake / gap note: {info.match.mistakeNotes}
                        </div>
                      )}
                    </div>
                    <div className="mvp-job-actions">
                      {prob.link && (
                        <a className="btn btn-ghost btn-xs" href={prob.link} target="_blank" rel="noreferrer">
                          Solve ↗
                        </a>
                      )}
                      {onSelectProblem && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          onClick={() => onSelectProblem(info.match, { ...prob, primaryPattern: targetPattern, technique: selectedLeaf.name, domain: mode })}
                        >
                          Details
                        </button>
                      )}
                      {onLogProblemAttempt && (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary btn-xs"
                            onClick={() =>
                              onLogProblemAttempt(prob, targetPattern, 'independent', {
                                domain: mode,
                                topic: selectedCategory.name,
                                technique: selectedLeaf.name,
                                dialect: selectedLeaf.dialect || ''
                              })
                            }
                            data-testid={`mindmap-solve-indep-${prob.id}`}
                          >
                            Mark Independent
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() =>
                              onLogProblemAttempt(prob, targetPattern, 'hint_used', {
                                domain: mode,
                                topic: selectedCategory.name,
                                technique: selectedLeaf.name,
                                dialect: selectedLeaf.dialect || ''
                              })
                            }
                          >
                            Hint Used
                          </button>
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() =>
                              onLogProblemAttempt(prob, targetPattern, 'viewed_solution', {
                                domain: mode,
                                topic: selectedCategory.name,
                                technique: selectedLeaf.name,
                                dialect: selectedLeaf.dialect || ''
                              })
                            }
                          >
                            Viewed Sol
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
