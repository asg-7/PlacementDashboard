import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ConnectionsShellView from '../../src/views/mvp/ConnectionsShellView';
import {
  CONNECTION_STATES,
  buildConnectionsMatrix
} from '../../src/domain/connectionsHealth';
import { createInitialState } from '../../src/utils/storage';

function walkFiles(dirPath, exts) {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full, exts));
    else if (exts.some((ext) => entry.name.endsWith(ext))) results.push(full);
  }
  return results;
}

describe('Unit 11 — Connections source health matrix, manual fallback & client secret scan', () => {
  it('computes all 5 PRD §11.1 states truthfully from live/fixture health records', () => {
    const base = createInitialState();

    // Empty / never backed up / never synced -> Not connected + Manual capture available + Partially supported + Error (backup missing)
    const emptyMatrix = buildConnectionsMatrix(base, {
      sourceHealth: { sources: [] },
      failedFetches: { failures: [] },
      now: new Date('2026-12-05T10:00:00Z')
    });
    const byIdEmpty = Object.fromEntries(emptyMatrix.map((r) => [r.id, r]));
    expect(byIdEmpty['public-ats-feeds'].status).toBe(CONNECTION_STATES.NOT_CONNECTED);
    expect(byIdEmpty['scheduled-feed-refresh'].status).toBe(CONNECTION_STATES.NOT_CONNECTED);
    expect(byIdEmpty['serverless-url-intake'].status).toBe(CONNECTION_STATES.PARTIALLY_SUPPORTED);
    expect(byIdEmpty['job-boards-manual-capture'].status).toBe(CONNECTION_STATES.MANUAL_CAPTURE);
    expect(byIdEmpty['local-backup-restore'].status).toBe(CONNECTION_STATES.ERROR);

    // Partial failure ATS + Synced refresh + Synced YouTube + Recent backup
    base.meta.lastJobRefreshAt = '2026-12-05T07:00:00Z';
    base.meta.lastExportAt = '2026-12-05T08:00:00Z';
    base.meta.mutationsSinceLastExport = 2;
    base.playlists = [{ id: 'pl1', syncStatus: 'synced', lastSyncedAt: '2026-12-05T06:00:00Z' }];
    const activeMatrix = buildConnectionsMatrix(base, {
      sourceHealth: {
        updatedAt: '2026-12-05T07:00:00Z',
        sources: [
          { sourceName: 'Razorpay', status: 'healthy', lastSuccessfulFetch: '2026-12-05T07:00:00Z' },
          { sourceName: 'CRED', status: 'error', lastError: 'HTTP 429 rate limit' }
        ]
      },
      failedFetches: { failures: [{ sourceName: 'CRED', error: 'HTTP 429 rate limit' }] },
      now: new Date('2026-12-05T10:00:00Z')
    });
    const byIdActive = Object.fromEntries(activeMatrix.map((r) => [r.id, r]));
    expect(byIdActive['public-ats-feeds'].status).toBe(CONNECTION_STATES.PARTIALLY_SUPPORTED);
    expect(byIdActive['public-ats-feeds'].lastError).toContain('429');
    expect(byIdActive['scheduled-feed-refresh'].status).toBe(CONNECTION_STATES.CONNECTED);
    expect(byIdActive['youtube-playlist-metadata'].status).toBe(CONNECTION_STATES.CONNECTED);
    expect(byIdActive['local-backup-restore'].status).toBe(CONNECTION_STATES.CONNECTED);
  });

  it('renders retry actions, failure log, status filters, and never claims fake profile syncs', () => {
    const onRunLiveRefresh = vi.fn();
    const onNavigate = vi.fn();
    const state = createInitialState();
    state.playlists = [{ id: 'pl-err', syncStatus: 'manual_only', sourceError: 'YOUTUBE_API_KEY unset' }];

    render(
      <ConnectionsShellView
        state={state}
        companies={state.companies}
        sourceHealth={{ sources: [{ sourceName: 'Meesho', status: 'error', lastError: 'Network timeout' }] }}
        failedFetches={{ failures: [{ sourceName: 'Meesho', atsType: 'lever', error: 'Network timeout', timestamp: '2026-12-05T02:00:00Z' }] }}
        onRunLiveRefresh={onRunLiveRefresh}
        onNavigate={onNavigate}
      />
    );

    expect(screen.getByTestId('connections-health-matrix')).toBeInTheDocument();
    expect(screen.getByTestId('connections-failure-log')).toHaveTextContent('Network timeout');
    expect(screen.getByTestId('connection-row-public-ats-feeds')).toHaveTextContent(CONNECTION_STATES.ERROR);
    expect(screen.getByTestId('connection-row-job-boards-manual-capture')).toHaveTextContent(
      CONNECTION_STATES.MANUAL_CAPTURE
    );

    fireEvent.click(screen.getByTestId('connection-action-public-ats-feeds'));
    expect(onRunLiveRefresh).toHaveBeenCalledTimes(1);

    // Filter to Error/needs attention only
    fireEvent.click(screen.getByTestId(`conn-filter-${CONNECTION_STATES.ERROR}`));
    expect(screen.getByTestId('connection-row-public-ats-feeds')).toBeInTheDocument();
    expect(screen.queryByTestId('connection-row-job-boards-manual-capture')).not.toBeInTheDocument();
  });

  it('contains zero exposed secrets or server API keys in client source files or vite config', () => {
    const root = process.cwd();
    const clientFiles = walkFiles(path.join(root, 'src'), ['.js', '.jsx', '.ts', '.tsx']);
    const viteCfg = fs.readFileSync(path.join(root, 'vite.config.js'), 'utf8');
    expect(viteCfg).not.toMatch(/sourcemap:\s*true/);

    const secretPatterns = [
      /AIza[0-9A-Za-z_-]{20,}/,
      /ghp_[0-9A-Za-z]{20,}/,
      /github_pat_[0-9A-Za-z_]{20,}/,
      /sk-[0-9A-Za-z]{20,}/,
      /process\.env\.YOUTUBE_API_KEY/
    ];

    for (const file of clientFiles) {
      const text = fs.readFileSync(file, 'utf8');
      for (const pat of secretPatterns) {
        expect(text, `Secret/server key pattern matched in ${file}`).not.toMatch(pat);
      }
    }
  });
});
