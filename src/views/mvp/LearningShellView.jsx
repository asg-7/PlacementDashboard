import { useMemo, useState } from 'react';
import { EmptyState, PageHeader, StateBanner } from '../../components/shared/StatePatterns';
import { createLearningItem } from '../../domain/canonicalModel';
import {
  LEARNING_LEVELS,
  LEARNING_STATUSES,
  LEARNING_SUBJECTS,
  addManualVideoToPlaylistInDraft,
  computePlaylistProgress,
  mapTopicKeyToSubject,
  mergeStarterRoadmapInDraft,
  togglePlaylistVideoInDraft,
  upsertPlaylistAndMergeVideosInDraft
} from '../../domain/learningAndDsa';
import {
  checkPublicResourceUrl,
  fetchPublicPlaylistMetadata
} from '../../services/youtubePlaylist';

const VERIFICATION_BADGE = {
  verified: 'likely_eligible',
  unverified: 'neutral',
  link_pending: 'warn',
  unreachable: 'not_eligible'
};

export default function LearningShellView({ state, mutateState, addToast, onNavigate, focusedTopic = '' }) {
  const initialSubject = mapTopicKeyToSubject(focusedTopic) || 'all';
  const [subTab, setSubTab] = useState('roadmap'); // roadmap | playlists | resources
  const [subjectFilter, setSubjectFilter] = useState(initialSubject);
  const [editingItem, setEditingItem] = useState(null);
  const [playlistUrlInput, setPlaylistUrlInput] = useState('');
  const [playlistTitleInput, setPlaylistTitleInput] = useState('');
  const [importingPlaylist, setImportingPlaylist] = useState(false);
  const [checkingResourceName, setCheckingResourceName] = useState(null);

  const learningItems = useMemo(() => state?.learningItems || [], [state?.learningItems]);
  const playlists = useMemo(() => state?.playlists || [], [state?.playlists]);
  const playlistVideos = useMemo(() => state?.playlistVideos || [], [state?.playlistVideos]);
  const curriculumLinks = useMemo(() => state?.curriculumLinks || [], [state?.curriculumLinks]);

  const filteredItems = useMemo(() => {
    if (subjectFilter === 'all') return learningItems;
    return learningItems.filter((item) => item.category === subjectFilter);
  }, [learningItems, subjectFilter]);

  const handleLoadStarterRoadmap = () => {
    let added = 0;
    mutateState?.((draft) => {
      added = mergeStarterRoadmapInDraft(draft);
    });
    addToast?.(`Added ${added} beginner-first starter topics across 16 subjects ✓`, 'success');
  };

  const handleSaveLearningItem = (e) => {
    e.preventDefault();
    const f = e.target;
    const topic = f.topic.value.trim();
    if (!topic) {
      addToast?.('Topic name is required', 'warning');
      return;
    }

    const payload = createLearningItem({
      id: editingItem?.id,
      topic,
      category: f.category.value,
      level: f.level.value,
      status: f.status.value,
      plannedMinutes: Number(f.plannedMinutes.value) || 0,
      actualMinutes: Number(f.actualMinutes.value) || 0,
      resourceUrl: f.resourceUrl.value.trim(),
      notes: f.notes.value.trim(),
      nextAction: f.nextAction.value.trim(),
      updatedAt: new Date().toISOString()
    });

    mutateState?.((draft) => {
      if (!Array.isArray(draft.learningItems)) draft.learningItems = [];
      const idx = draft.learningItems.findIndex((x) => x.id === payload.id);
      if (idx >= 0) draft.learningItems[idx] = payload;
      else draft.learningItems.unshift(payload);
    });
    setEditingItem(null);
    addToast?.(`Saved learning item "${topic}" ✓`, 'success');
  };

  const handleImportPlaylist = async (e) => {
    e.preventDefault();
    const url = playlistUrlInput.trim();
    if (!url) {
      addToast?.('Enter a YouTube playlist URL', 'warning');
      return;
    }
    setImportingPlaylist(true);
    try {
      const res = await fetchPublicPlaylistMetadata(url);
      mutateState?.((draft) => {
        if (res.ok) {
          upsertPlaylistAndMergeVideosInDraft(draft, {
            playlistMeta: {
              url: res.playlist.url || url,
              title: playlistTitleInput.trim() || res.playlist.title,
              channel: res.playlist.channel,
              videoCount: res.playlist.videoCount
            },
            videos: res.videos,
            syncStatus: 'synced',
            sourceError: null
          });
        } else {
          upsertPlaylistAndMergeVideosInDraft(draft, {
            playlistMeta: {
              url,
              title: playlistTitleInput.trim() || 'Manual Playlist'
            },
            videos: [],
            syncStatus: 'manual_only',
            sourceError: res.error
          });
        }
      });

      if (res.ok) {
        addToast?.(`Imported "${res.playlist.title}" (${res.videos.length} videos) ✓`, 'success');
      } else {
        addToast?.(`Playlist saved in manual mode: ${res.error}`, 'warning');
      }
      setPlaylistUrlInput('');
      setPlaylistTitleInput('');
    } finally {
      setImportingPlaylist(false);
    }
  };

  const handleResyncPlaylist = async (pl) => {
    const res = await fetchPublicPlaylistMetadata(pl.url);
    mutateState?.((draft) => {
      if (res.ok) {
        upsertPlaylistAndMergeVideosInDraft(draft, {
          playlistMeta: { ...res.playlist, id: pl.id, url: pl.url },
          videos: res.videos,
          syncStatus: 'synced',
          sourceError: null
        });
      } else {
        const target = (draft.playlists || []).find((x) => x.id === pl.id);
        if (target) {
          target.sourceError = res.error;
          target.syncStatus = 'manual_only';
        }
      }
    });
    addToast?.(
      res.ok
        ? `Refreshed "${pl.title}" metadata (local video completion preserved) ✓`
        : `Metadata sync unavailable (${res.reason || 'fallback'}); local progress intact.`,
      res.ok ? 'success' : 'warning'
    );
  };

  const handleCheckResource = async (resItem) => {
    if (!resItem.url) {
      addToast?.('No URL saved yet for this resource (link_pending)', 'warning');
      return;
    }
    setCheckingResourceName(resItem.name);
    try {
      const check = await checkPublicResourceUrl(resItem.url);
      mutateState?.((draft) => {
        const target = (draft.curriculumLinks || []).find((r) => r.name === resItem.name);
        if (target) {
          target.last_checked_at = check.checkedAt || new Date().toISOString();
          if (check.verificationStatus === 'verified') {
            target.verified = true;
            target.verification_status = 'verified';
            target.verification_note = `HTTP ${check.httpStatus || 200} verified via serverless helper.`;
          } else if (check.verificationStatus === 'unreachable') {
            target.verified = false;
            target.verification_status = 'unreachable';
            target.verification_note = check.error || 'Link check failed.';
          }
        }
      });
      addToast?.(
        check.ok
          ? `Verified ${resItem.name} (HTTP ${check.httpStatus}) ✓`
          : check.error || `Could not verify ${resItem.name}`,
        check.ok ? 'success' : 'warning'
      );
    } finally {
      setCheckingResourceName(null);
    }
  };

  return (
    <div className="mvp-page" data-testid="view-learning-shell">
      <PageHeader
        gate="Gate 2 · Learning & Interview Preparation"
        title="Learning Roadmap & Playlist Progress"
        subtitle="Beginner-first multi-subject tracks, public playlist metadata with local checkboxes (no watch-history claims), and honestly labelled resources."
        actions={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                setEditingItem({
                  category: subjectFilter !== 'all' ? subjectFilter : 'Python fundamentals',
                  level: 'Beginner',
                  status: 'Not started'
                })
              }
              data-testid="add-learning-item-btn"
            >
              + Add Learning Item
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleLoadStarterRoadmap}
              data-testid="load-starter-roadmap-btn"
            >
              Load Starter Roadmap (16 Subjects)
            </button>
            {onNavigate && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('preparation')}>
                Study Timer
              </button>
            )}
          </div>
        }
      />

      {focusedTopic && (
        <StateBanner
          tone="info"
          title="Role-Prep Topic Selected"
          message={`Focused from job preparation checklist: "${focusedTopic}". Filtered matching roadmap track automatically where available.`}
          actionLabel="Create Learning Item"
          onAction={() =>
            setEditingItem({
              topic: focusedTopic,
              category: mapTopicKeyToSubject(focusedTopic) || 'Python fundamentals',
              level: 'Beginner',
              status: 'In progress'
            })
          }
          testId="focused-prep-topic"
        />
      )}

      {/* SUBTABS */}
      <div className="mvp-pill-row" role="tablist">
        <button
          type="button"
          className={`btn btn-sm ${subTab === 'roadmap' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setSubTab('roadmap')}
          data-testid="learning-tab-roadmap"
        >
          Learning Roadmap ({learningItems.length})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${subTab === 'playlists' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setSubTab('playlists')}
          data-testid="learning-tab-playlists"
        >
          YouTube Playlists ({playlists.length})
        </button>
        <button
          type="button"
          className={`btn btn-sm ${subTab === 'resources' ? 'btn-primary' : 'btn-ghost'}`}
          onClick={() => setSubTab('resources')}
          data-testid="learning-tab-resources"
        >
          Resource Catalogue ({curriculumLinks.length})
        </button>
      </div>

      {/* ADD / EDIT LEARNING ITEM */}
      {editingItem && (
        <form className="card" onSubmit={handleSaveLearningItem} data-testid="learning-item-form">
          <h3>{editingItem.id ? 'Edit Learning Item' : 'Add Learning Item'}</h3>
          <div className="mvp-form-grid">
            <label className="mvp-field">
              <span>Topic / Resource *</span>
              <input name="topic" defaultValue={editingItem.topic || ''} required />
            </label>
            <label className="mvp-field">
              <span>Subject / Category</span>
              <select name="category" defaultValue={editingItem.category || 'Python fundamentals'}>
                {LEARNING_SUBJECTS.map((sub) => (
                  <option key={sub} value={sub}>{sub}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Level</span>
              <select name="level" defaultValue={editingItem.level || 'Beginner'}>
                {LEARNING_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>{lvl}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Status</span>
              <select name="status" defaultValue={editingItem.status || 'Not started'}>
                {LEARNING_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
            </label>
            <label className="mvp-field">
              <span>Planned Minutes</span>
              <input name="plannedMinutes" type="number" min="0" defaultValue={editingItem.plannedMinutes || 60} />
            </label>
            <label className="mvp-field">
              <span>Actual Minutes</span>
              <input name="actualMinutes" type="number" min="0" defaultValue={editingItem.actualMinutes || 0} />
            </label>
            <label className="mvp-field">
              <span>Resource URL (optional)</span>
              <input name="resourceUrl" defaultValue={editingItem.resourceUrl || ''} />
            </label>
            <label className="mvp-field">
              <span>Next Action</span>
              <input name="nextAction" defaultValue={editingItem.nextAction || ''} placeholder="Specific next exercise..." />
            </label>
          </div>
          <label className="mvp-field" style={{ marginTop: '8px' }}>
            <span>Notes & Prerequisites</span>
            <textarea name="notes" rows={2} defaultValue={editingItem.notes || ''} />
          </label>
          <div className="mvp-action-row" style={{ marginTop: '10px' }}>
            <button type="submit" className="btn btn-primary btn-sm">Save Learning Item</button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingItem(null)}>Cancel</button>
          </div>
        </form>
      )}

      {/* TAB 1: LEARNING ROADMAP */}
      {subTab === 'roadmap' && (
        <div className="card">
          <div className="card-header-row">
            <div>
              <h3>Beginner-First Multi-Subject Roadmap</h3>
              <p className="mvp-muted-note">
                Covers all 16 PRD subjects. Completing a tutorial or course does not prove interview mastery — pair with independent practice.
              </p>
            </div>
            <select value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value)}>
              <option value="all">All 16 Subjects ({learningItems.length})</option>
              {LEARNING_SUBJECTS.map((sub) => (
                <option key={sub} value={sub}>
                  {sub} ({learningItems.filter((i) => i.category === sub).length})
                </option>
              ))}
            </select>
          </div>

          {filteredItems.length === 0 ? (
            <EmptyState
              title="No learning items in this subject yet"
              description="Click 'Load Starter Roadmap (16 Subjects)' or add a custom topic."
              actionLabel="Load Starter Roadmap"
              onAction={handleLoadStarterRoadmap}
            />
          ) : (
            <div className="mvp-stack" style={{ marginTop: '10px' }}>
              {filteredItems.map((item) => (
                <div key={item.id} className="mvp-checkpoint-card" data-testid={`learning-item-${item.id}`}>
                  <div className="mvp-job-top">
                    <div>
                      <div className="mvp-job-title-row">
                        <strong>{item.topic}</strong>
                        <span className="mvp-badge mvp-badge-neutral">{item.category}</span>
                        <span className="mvp-badge mvp-badge-neutral">{item.level}</span>
                        <span
                          className={`mvp-badge mvp-badge-${
                            item.status === 'Completed'
                              ? 'likely_eligible'
                              : item.status === 'Needs revision'
                                ? 'warn'
                                : 'neutral'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <div className="mvp-muted-note">
                        Time: {item.actualMinutes || 0}m / {item.plannedMinutes || 0}m planned
                        {item.nextAction ? ` · Next: ${item.nextAction}` : ''}
                      </div>
                      {item.notes && <div className="mvp-muted-note">{item.notes}</div>}
                    </div>
                    <div className="mvp-job-actions">
                      <select
                        aria-label={`Status for ${item.topic}`}
                        value={item.status}
                        onChange={(e) => {
                          const next = e.target.value;
                          mutateState?.((draft) => {
                            const target = (draft.learningItems || []).find((x) => x.id === item.id);
                            if (target) target.status = next;
                          });
                        }}
                      >
                        {LEARNING_STATUSES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                      <button type="button" className="btn btn-ghost btn-xs" onClick={() => setEditingItem(item)}>
                        Edit
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: YOUTUBE PLAYLISTS & LOCAL VIDEO CHECKBOXES */}
      {subTab === 'playlists' && (
        <div className="mvp-stack">
          <div className="card">
            <div className="mvp-banner mvp-banner-info" style={{ marginBottom: '12px' }}>
              <div>
                <strong>Honest Progress Policy:</strong> Public playlist imports use YouTube Data API v3 on the server (API key never exposed in browser). We <strong>never</strong> claim to read private YouTube watch history — completion percentage and &ldquo;Next up&rdquo; are computed solely from your local persistent checkboxes.
              </div>
            </div>

            <form onSubmit={handleImportPlaylist} className="mvp-form-grid" data-testid="playlist-import-form">
              <label className="mvp-field">
                <span>Public YouTube Playlist URL *</span>
                <input
                  value={playlistUrlInput}
                  onChange={(e) => setPlaylistUrlInput(e.target.value)}
                  placeholder="https://www.youtube.com/playlist?list=..."
                  data-testid="playlist-url-input"
                />
              </label>
              <label className="mvp-field">
                <span>Title Override (optional / manual mode)</span>
                <input
                  value={playlistTitleInput}
                  onChange={(e) => setPlaylistTitleInput(e.target.value)}
                  placeholder="e.g. Neso Academy C Playlist"
                  data-testid="playlist-title-input"
                />
              </label>
              <div style={{ display: 'flex', alignItems: 'flex-end' }}>
                <button type="submit" className="btn btn-primary btn-sm" disabled={importingPlaylist}>
                  {importingPlaylist ? 'Fetching Metadata...' : '+ Add / Import Playlist'}
                </button>
              </div>
            </form>
          </div>

          {playlists.length === 0 ? (
            <EmptyState
              title="No playlists tracked yet"
              description="Paste a public YouTube playlist URL above. If YouTube API is unavailable, manual video tracking turns on automatically."
            />
          ) : (
            playlists.map((pl) => {
              const progress = computePlaylistProgress(pl.id, playlistVideos);
              return (
                <div key={pl.id} className="card" data-testid={`playlist-card-${pl.id}`}>
                  <div className="card-header-row">
                    <div>
                      <div className="mvp-job-title-row">
                        <strong>{pl.title}</strong>
                        <span className={`mvp-badge mvp-badge-${pl.syncStatus === 'synced' ? 'likely_eligible' : 'warn'}`}>
                          {pl.syncStatus}
                        </span>
                        <span className="mvp-badge mvp-badge-neutral">
                          {progress.completedCount}/{progress.total} ({progress.percentage}%)
                        </span>
                      </div>
                      <div className="mvp-muted-note">
                        {pl.channel ? `${pl.channel} · ` : ''}
                        Next up:{' '}
                        <strong>
                          {progress.nextUpVideo ? progress.nextUpVideo.title : progress.total > 0 ? 'All tracked videos completed!' : 'No videos added yet'}
                        </strong>
                      </div>
                      {pl.sourceError && (
                        <div className="mvp-muted-note" style={{ color: '#fbbf24' }}>
                          Manual fallback active: {pl.sourceError}
                        </div>
                      )}
                    </div>
                    <div className="mvp-job-actions">
                      {pl.url && (
                        <a className="btn btn-ghost btn-xs" href={pl.url} target="_blank" rel="noreferrer">
                          Open Playlist ↗
                        </a>
                      )}
                      <button type="button" className="btn btn-ghost btn-xs" onClick={() => handleResyncPlaylist(pl)}>
                        Re-sync Metadata
                      </button>
                    </div>
                  </div>

                  {/* Manual add video fallback */}
                  <form
                    className="mvp-inline-form"
                    style={{ marginTop: '10px' }}
                    data-testid={`manual-video-form-${pl.id}`}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = e.target;
                      const vTitle = f.vTitle.value.trim();
                      if (!vTitle) return;
                      mutateState?.((draft) => {
                        addManualVideoToPlaylistInDraft(draft, pl.id, {
                          title: vTitle,
                          url: f.vUrl.value.trim(),
                          duration: f.vDuration.value.trim()
                        });
                      });
                      f.reset();
                      addToast?.(`Added video "${vTitle}" locally ✓`, 'success');
                    }}
                  >
                    <input name="vTitle" placeholder="Add manual video title..." />
                    <input name="vUrl" placeholder="Video URL (optional)" />
                    <input name="vDuration" placeholder="Duration (e.g. 18:30)" style={{ width: '130px' }} />
                    <button type="submit" className="btn btn-ghost btn-xs">+ Add Video Manually</button>
                  </form>

                  {progress.videos.length > 0 && (
                    <ul className="mvp-task-list" style={{ marginTop: '10px' }}>
                      {progress.videos.map((v, idx) => (
                        <li key={v.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                          <label className="mvp-check-row">
                            <input
                              type="checkbox"
                              checked={Boolean(v.completed)}
                              onChange={() => {
                                mutateState?.((draft) => {
                                  togglePlaylistVideoInDraft(draft, v.id);
                                });
                              }}
                              data-testid={`video-checkbox-${v.id}`}
                            />
                            <span>
                              {idx + 1}. {v.title}
                              {v.duration ? ` (${v.duration})` : ''}
                              {v.unavailable ? ' [Unavailable / removed from playlist — history preserved]' : ''}
                            </span>
                          </label>
                          {v.url && (
                            <a className="btn btn-ghost btn-xs" href={v.url} target="_blank" rel="noreferrer">
                              Watch ↗
                            </a>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* TAB 3: RESOURCE CATALOGUE & HONEST VERIFICATION */}
      {subTab === 'resources' && (
        <div className="card" data-testid="resource-catalogue-card">
          <h3>Learning Resource Catalogue (Verified vs Unverified / Pending)</h3>
          <p className="mvp-muted-note">
            Every entry shows its live verification status honestly. Never assume unverified or link_pending entries are working until checked.
          </p>
          <div className="mvp-table-wrap" style={{ marginTop: '10px' }}>
            <table className="mvp-table">
              <thead>
                <tr>
                  <th>Resource</th>
                  <th>Subject / Language</th>
                  <th>Cost</th>
                  <th>Verification Status</th>
                  <th>Notes & Actions</th>
                </tr>
              </thead>
              <tbody>
                {curriculumLinks.map((res) => {
                  const status =
                    res.verification_status ||
                    (res.verified ? 'verified' : res.url ? 'unverified' : 'link_pending');
                  return (
                    <tr key={res.name} data-testid={`resource-row-${res.name}`}>
                      <td>
                        <strong>{res.name}</strong>
                        <div className="mvp-muted-note" style={{ fontSize: '11px' }}>
                          {res.url || 'No verified URL recorded yet'}
                        </div>
                      </td>
                      <td>
                        {res.category}
                        {res.language ? ` · ${res.language}` : ''}
                      </td>
                      <td>{res.free_status || 'Unknown'}</td>
                      <td>
                        <span className={`mvp-badge mvp-badge-${VERIFICATION_BADGE[status] || 'neutral'}`}>
                          {status}
                        </span>
                      </td>
                      <td>
                        <div className="mvp-muted-note" style={{ fontSize: '11px' }}>
                          {res.verification_note}
                        </div>
                        <div style={{ display: 'flex', gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
                          {res.url && (
                            <>
                              <a className="btn btn-ghost btn-xs" href={res.url} target="_blank" rel="noreferrer">
                                Open ↗
                              </a>
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                disabled={checkingResourceName === res.name}
                                onClick={() => handleCheckResource(res)}
                              >
                                {checkingResourceName === res.name ? 'Checking...' : 'Check Link'}
                              </button>
                              <button
                                type="button"
                                className="btn btn-ghost btn-xs"
                                onClick={() => {
                                  mutateState?.((draft) => {
                                    const target = (draft.curriculumLinks || []).find((r) => r.name === res.name);
                                    if (target) {
                                      target.verified = true;
                                      target.verification_status = 'verified';
                                      target.last_checked_at = new Date().toISOString();
                                      target.verification_note = 'Manually opened and confirmed working by user.';
                                    }
                                  });
                                  addToast?.(`Marked ${res.name} verified ✓`, 'success');
                                }}
                              >
                                Confirm Working
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
