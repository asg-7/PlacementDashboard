import { useMemo, useState } from 'react';
import { PageHeader, StateBanner } from '../../components/shared/StatePatterns';
import {
  CONNECTION_BADGE_MAP,
  CONNECTION_STATES,
  buildConnectionCentreGroups,
  buildConnectionsMatrix
} from '../../domain/connectionsHealth';
import { syncCodeforcesAccount, importPlatformSubmissionsInDraft, upsertPlatformConnectionInDraft } from '../../domain/platformConnectors';

const REGISTRY_STATUS_BADGE = {
  verified_active: 'mvp-badge-likely_eligible',
  manual_only: 'mvp-badge-unclear',
  unverified: 'mvp-badge-neutral',
  failed: 'mvp-badge-not_eligible'
};

export default function ConnectionsShellView({
  state = {},
  mutateState,
  addToast,
  companies = [],
  sourceHealth,
  failedFetches,
  refreshingFeed = false,
  onReloadFeed,
  onRunLiveRefresh,
  onExportJson,
  onNavigate
}) {
  const [statusFilter, setStatusFilter] = useState('all');
  const [registryFilter, setRegistryFilter] = useState('all');
  const [companySearch, setCompanySearch] = useState('');
  const [syncingSupported, setSyncingSupported] = useState(false);
  const [supportedSyncReport, setSupportedSyncReport] = useState(null);

  const matrix = useMemo(
    () => buildConnectionsMatrix(state, { sourceHealth, failedFetches }),
    [state, sourceHealth, failedFetches]
  );

  const groups = useMemo(
    () => buildConnectionCentreGroups(state, { sourceHealth, failedFetches }),
    [state, sourceHealth, failedFetches]
  );

  const filteredMatrix = useMemo(() => {
    if (statusFilter === 'all') return matrix;
    return matrix.filter((m) => m.status === statusFilter);
  }, [matrix, statusFilter]);

  const failures = Array.isArray(failedFetches?.failures) ? failedFetches.failures : [];

  const verifiedActiveCount = companies.filter((c) => (c.source_status || c.test_status) === 'verified_active').length;
  const manualOnlyCount = companies.filter((c) => (c.source_status || c.test_status) === 'manual_only').length;
  const unverifiedCount = companies.filter((c) => (c.source_status || c.test_status) === 'unverified').length;
  const failedCount = companies.filter((c) => (c.source_status || c.test_status) === 'failed').length;

  const filteredCompanies = useMemo(() => {
    const q = companySearch.trim().toLowerCase();
    return companies.filter((c) => {
      const st = c.source_status || c.test_status || 'unverified';
      if (registryFilter !== 'all' && st !== registryFilter) return false;
      if (q) {
        const hay = `${c.company_name || c.name || ''} ${c.ats_provider || c.ats_type || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [companies, registryFilter, companySearch]);

  const handleChannelAction = (row) => {
    switch (row.actionType) {
      case 'retry_live_ats':
        if (onRunLiveRefresh) onRunLiveRefresh();
        else onNavigate?.('jobs');
        break;
      case 'reload_feed':
        if (onReloadFeed) onReloadFeed();
        else onNavigate?.('jobs');
        break;
      case 'open_jobs':
        onNavigate?.('jobs');
        break;
      case 'open_learning':
        onNavigate?.('learning');
        break;
      case 'open_projects':
        onNavigate?.('projects');
        break;
      case 'open_outreach':
        onNavigate?.('outreach');
        break;
      case 'export_json':
        if (onExportJson) onExportJson();
        else onNavigate?.('settings');
        break;
      default:
        onNavigate?.('jobs');
    }
  };

  const handleSyncSupportedAccounts = async () => {
    setSyncingSupported(true);
    const results = [];
    try {
      if (onRunLiveRefresh) {
        await onRunLiveRefresh();
        results.push({ provider: 'Public ATS Feeds', status: 'ok', detail: 'Refreshed verified employer boards' });
      }
      const cfConn = (state.platformConnections || []).find((c) => c.provider === 'codeforces' && c.handle);
      if (cfConn?.handle) {
        const cfRes = await syncCodeforcesAccount(cfConn.handle);
        if (cfRes.ok) {
          let stats = { importedSubmissions: 0, skippedDuplicates: 0 };
          mutateState?.((draft) => {
            stats = importPlatformSubmissionsInDraft(draft, cfRes.submissions, {
              provider: 'codeforces',
              handle: cfRes.profile.handle
            });
            upsertPlatformConnectionInDraft(draft, {
              id: 'conn-codeforces',
              provider: 'codeforces',
              status: 'connected',
              lastAttemptAt: cfRes.syncedAt,
              lastSuccessAt: cfRes.syncedAt,
              lastError: ''
            });
          });
          results.push({
            provider: `Codeforces (${cfConn.handle})`,
            status: 'ok',
            detail: `+${stats.importedSubmissions} new submissions`
          });
        } else {
          results.push({ provider: `Codeforces (${cfConn.handle})`, status: 'error', detail: cfRes.error });
        }
      } else {
        results.push({ provider: 'Codeforces', status: 'skipped', detail: 'No handle verified yet in DSA -> Platform Sync' });
      }
      results.push({
        provider: 'LeetCode / HackerRank / LinkedIn / Naukri / Glassdoor',
        status: 'manual',
        detail: 'Manual import / capture only (no automated private account sync)'
      });
      setSupportedSyncReport(results);
      addToast?.('Supported accounts sync finished — inspect per-provider report', 'info');
    } finally {
      setSyncingSupported(false);
    }
  };

  return (
    <div className="mvp-page" data-testid="view-connections-shell">
      <PageHeader
        gate="Gate 1 & Gate 4 · Connections & Source Health"
        title="Connections &amp; Company ATS Registry"
        subtitle="Truthful source-health matrix across ATS feeds, coding platforms, SQL practice sources, learning/GitHub providers, and backup safety."
        actions={
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {onNavigate && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => onNavigate('settings')}
                data-testid="connections-open-sync-hub-btn"
              >
                Accounts &amp; Integrations Hub →
              </button>
            )}
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={syncingSupported || refreshingFeed}
              onClick={handleSyncSupportedAccounts}
              data-testid="sync-supported-accounts-btn"
            >
              {syncingSupported ? 'Syncing Supported...' : 'Sync Supported Accounts'}
            </button>
            {onRunLiveRefresh && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={refreshingFeed}
                onClick={onRunLiveRefresh}
                data-testid="connections-retry-ats-btn"
              >
                {refreshingFeed ? 'Refreshing ATS...' : 'Retry Live ATS Refresh'}
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('jobs')}>
              Open Jobs &amp; Source Health
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => onNavigate('outreach')}>
              Open Outreach Log
            </button>
          </div>
        }
      />

      <StateBanner
        tone="info"
        title="Honest Integration Policy (Zero Fake Sync Claims)"
        message="Only tested public ATS endpoints (Greenhouse, Lever, Ashby, SmartRecruiters), official public APIs (Codeforces), and public GitHub repos can show live sync. LinkedIn, Naukri, Internshala, Unstop, Glassdoor, LeetCode, and HackerRank remain manual capture/import only — zero private login scraping or cookie storage."
      />

      {supportedSyncReport && (
        <div className="card" data-testid="supported-sync-report">
          <h3 style={{ margin: '0 0 8px 0' }}>Sync Supported Accounts Report</h3>
          <ul className="mvp-task-list">
            {supportedSyncReport.map((r) => (
              <li key={r.provider} style={{ fontSize: '12px' }}>
                <strong>{r.provider}</strong>: [{r.status}] {r.detail}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* GROUPED PROVIDER CARDS (Coding Platforms & SQL Sources) */}
      <div className="card" data-testid="connections-coding-sql-cards">
        <h2 style={{ margin: '0 0 8px 0', fontSize: '16px' }}>Coding &amp; SQL Platforms</h2>
        <div className="mvp-form-grid">
          {[...groups.codingPlatforms, ...groups.sqlSources].map((item) => (
            <div key={item.id} className="mvp-checkpoint-card" data-testid={`conn-card-${item.id}`}>
              <div className="mvp-job-title-row">
                <strong>{item.name}</strong>
                <span className={`mvp-badge ${CONNECTION_BADGE_MAP[item.status] || 'mvp-badge-neutral'}`}>
                  {item.status}
                </span>
              </div>
              <div className="mvp-muted-note" style={{ marginTop: '4px' }}>{item.capability}</div>
              <div className="mvp-muted-note" style={{ fontSize: '11px', marginTop: '4px' }}>
                Data: {item.dataTypes} · Last success: {item.lastSuccess} · Error: {item.lastError}
              </div>
              <div className="mvp-muted-note" style={{ fontSize: '11px' }}>
                Privacy: {item.privacyNote}
              </div>
              {onNavigate && (
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  style={{ marginTop: '6px' }}
                  onClick={() => onNavigate(item.routeTarget)}
                >
                  Manage in DSA / SQL
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* SOURCE HEALTH & PLATFORM MATRIX */}
      <div className="card" data-testid="connections-health-matrix">
        <div className="card-header-row" style={{ marginBottom: '10px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '16px' }}>Platform Capabilities &amp; Source Health</h2>
            <p className="mvp-muted-note">
              Real tested capability, last success, last error, and manual fallback for every integration channel.
            </p>
          </div>
          <div className="mvp-pill-row" role="group" aria-label="Filter sources by PRD status">
            <button
              type="button"
              className={`btn btn-xs ${statusFilter === 'all' ? 'btn-primary' : 'btn-ghost'}`}
              onClick={() => setStatusFilter('all')}
            >
              All ({matrix.length})
            </button>
            {Object.values(CONNECTION_STATES).map((st) => (
              <button
                key={st}
                type="button"
                className={`btn btn-xs ${statusFilter === st ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setStatusFilter(st)}
                data-testid={`conn-filter-${st}`}
              >
                {st} ({matrix.filter((m) => m.status === st).length})
              </button>
            ))}
          </div>
        </div>

        <div className="mvp-table-wrap">
          <table className="mvp-table" aria-label="Platform connections and source health">
            <thead>
              <tr>
                <th>Source / Channel</th>
                <th>PRD Status</th>
                <th>Capability &amp; Scope</th>
                <th>Last Successful Test</th>
                <th>Last Error</th>
                <th>Retry / Manual Fallback</th>
              </tr>
            </thead>
            <tbody>
              {filteredMatrix.map((row) => (
                <tr key={row.id} data-testid={`connection-row-${row.id}`}>
                  <td><strong>{row.sourceName}</strong></td>
                  <td>
                    <span className={`mvp-badge ${CONNECTION_BADGE_MAP[row.status] || 'mvp-badge-neutral'}`}>
                      {row.status}
                    </span>
                  </td>
                  <td>{row.capability}</td>
                  <td>{row.lastSuccess}</td>
                  <td>{row.lastError}</td>
                  <td>
                    <div className="mvp-muted-note" style={{ marginBottom: '4px' }}>
                      {row.userActionFallback}
                    </div>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      disabled={refreshingFeed && (row.actionType === 'retry_live_ats' || row.actionType === 'reload_feed')}
                      onClick={() => handleChannelAction(row)}
                      data-testid={`connection-action-${row.id}`}
                    >
                      {row.actionLabel}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* RECENT FAILURES LOG */}
      {failures.length > 0 && (
        <div className="card" data-testid="connections-failure-log">
          <h2 style={{ margin: '0 0 8px 0', fontSize: '16px' }}>
            Recent Fetch Errors ({failures.length})
          </h2>
          <ul className="mvp-task-list">
            {failures.slice(0, 6).map((f, idx) => (
              <li key={`${f.sourceName}-${idx}`} style={{ fontSize: '12px' }}>
                <strong>{f.sourceName}</strong> ({f.atsType || 'ATS'}): {f.error} —{' '}
                {f.timestamp ? f.timestamp.slice(0, 16).replace('T', ' ') : 'Recent'}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* COMPANY REGISTRY TABLE */}
      <div className="card" data-testid="company-registry-panel">
        <div className="card-header-row" style={{ marginBottom: '10px' }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '16px' }}>
              Bengaluru &amp; Hyderabad Company Registry ({companies.length})
            </h2>
            <p className="mvp-muted-note">
              verified_active: <strong>{verifiedActiveCount}</strong> · manual_only: <strong>{manualOnlyCount}</strong> · unverified: <strong>{unverifiedCount}</strong> · failed: <strong>{failedCount}</strong>
            </p>
          </div>
          <div className="mvp-filters-row" style={{ marginTop: 0 }}>
            <input
              type="search"
              aria-label="Filter companies in registry"
              placeholder="Search company or ATS..."
              value={companySearch}
              onChange={(e) => setCompanySearch(e.target.value)}
            />
            <select
              aria-label="Filter companies by source status"
              value={registryFilter}
              onChange={(e) => setRegistryFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              <option value="verified_active">verified_active ({verifiedActiveCount})</option>
              <option value="manual_only">manual_only ({manualOnlyCount})</option>
              <option value="unverified">unverified ({unverifiedCount})</option>
              <option value="failed">failed ({failedCount})</option>
            </select>
          </div>
        </div>

        <div className="mvp-table-wrap">
          <table className="mvp-table" aria-label="Company ATS registry">
            <thead>
              <tr>
                <th>Company</th>
                <th>Primary Locations</th>
                <th>ATS Provider</th>
                <th>Source Status</th>
                <th>Last Tested</th>
                <th>Careers URL</th>
              </tr>
            </thead>
            <tbody>
              {filteredCompanies.map((c) => {
                const status = c.source_status || c.test_status || 'unverified';
                const badgeClass = REGISTRY_STATUS_BADGE[status] || 'mvp-badge-neutral';
                const careersUrl = c.careers_url || c.official_careers_url;
                const locations = Array.isArray(c.primary_locations)
                  ? c.primary_locations
                  : Array.isArray(c.cities)
                    ? c.cities
                    : [];
                return (
                  <tr key={c.id || c.company_name || c.name}>
                    <td><strong>{c.company_name || c.name}</strong></td>
                    <td>{locations.length > 0 ? locations.join(', ') : 'Unconfirmed'}</td>
                    <td>{c.ats_provider || c.ats_type || 'manual'}</td>
                    <td><span className={`mvp-badge ${badgeClass}`}>{status}</span></td>
                    <td>{c.last_tested_date || c.last_verified || 'Never'}</td>
                    <td>
                      {careersUrl ? (
                        <a href={careersUrl} target="_blank" rel="noreferrer">Official Careers ↗</a>
                      ) : (
                        <span className="mvp-muted-note">Verify manually</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
