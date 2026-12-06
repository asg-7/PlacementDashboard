import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../../src/App';
import RouteErrorBoundary from '../../src/components/shared/RouteErrorBoundary';
import {
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingState,
  ModulePlaceholderCard,
  PageHeader,
  StateBanner
} from '../../src/components/shared/StatePatterns';
import {
  applyStateMutation,
  createExportSnapshot,
  normalizeUserError
} from '../../src/services/dataAccess';
import {
  DEFAULT_ROUTE,
  PRIMARY_ROUTES,
  SECONDARY_ROUTES,
  formatRouteHash,
  parseRouteFromHash
} from '../../src/shell/routes';

describe('Unit 01 — Routing helpers & data-access boundary', () => {
  it('parses valid primary, secondary, aliased, empty, and unknown route hashes safely', () => {
    expect(parseRouteFromHash('')).toEqual({ routeId: DEFAULT_ROUTE, isUnknown: false, requestedSegment: '' });
    expect(parseRouteFromHash('#/')).toEqual({ routeId: DEFAULT_ROUTE, isUnknown: false, requestedSegment: '' });

    for (const r of [...PRIMARY_ROUTES, ...SECONDARY_ROUTES]) {
      expect(parseRouteFromHash(`#/${r.id}`)).toEqual({
        routeId: r.id,
        isUnknown: false,
        requestedSegment: r.id
      });
      expect(formatRouteHash(r.id)).toBe(`#/${r.id}`);
    }

    expect(parseRouteFromHash('#/outreach')).toEqual({
      routeId: 'applications',
      isUnknown: false,
      requestedSegment: 'outreach',
      aliasFrom: 'outreach'
    });
    expect(parseRouteFromHash('#/preparation')).toEqual({
      routeId: 'today',
      isUnknown: false,
      requestedSegment: 'preparation',
      aliasFrom: 'preparation'
    });
    expect(formatRouteHash('outreach')).toBe('#/applications?tab=outreach');
    expect(formatRouteHash('preparation')).toBe('#/today?panel=study');

    expect(parseRouteFromHash('#/does-not-exist')).toEqual({
      routeId: DEFAULT_ROUTE,
      isUnknown: true,
      requestedSegment: 'does-not-exist'
    });
    expect(formatRouteHash('unknown-id')).toBe(`#/${DEFAULT_ROUTE}`);
  });

  it('normalizes user errors and creates immutable state mutations & export snapshots', () => {
    expect(normalizeUserError(null, 'Fallback')).toEqual({
      message: 'Fallback',
      code: 'UNKNOWN_ERROR',
      isQuota: false
    });
    const quotaErr = new Error('Quota exceeded');
    quotaErr.name = 'QuotaExceededError';
    expect(normalizeUserError(quotaErr)).toEqual({
      message: 'Quota exceeded',
      code: 'QuotaExceededError',
      isQuota: true
    });

    const base = { count: 1, meta: { lastExportAt: null }, jobs: [] };
    const next = applyStateMutation(base, (draft) => {
      draft.count = 2;
    });
    expect(base.count).toBe(1);
    expect(next.count).toBe(2);

    const exported = createExportSnapshot(next, '2026-12-05T10:00:00.000Z');
    expect(exported.filename).toBe('placement-os-2027-2026-12-05.json');
    expect(exported.snapshot.meta.lastExportAt).toBe('2026-12-05T10:00:00.000Z');
  });
});

describe('Unit 01 — Shared UI state patterns & RouteErrorBoundary', () => {
  it('renders loading, empty, error, banner, page header, placeholder, and confirm dialog states', () => {
    const onRetry = vi.fn();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const onAction = vi.fn();

    render(
      <div>
        <PageHeader gate="Gate 1" title="Sample Header" subtitle="Subtitle" />
        <StateBanner tone="warn" title="Notice" message="Backup needed" actionLabel="Export" onAction={onAction} />
        <LoadingState label="Fetching feed..." detail="Checking ATS endpoints" />
        <EmptyState title="No items" description="Add one to begin" actionLabel="Add" onAction={onAction} />
        <ErrorState message="Failed to load" onRetry={onRetry} />
        <ModulePlaceholderCard gate="Gate 3" title="Projects" plannedUnit="Unit 09" summary="Placeholder" />
        <ConfirmDialog
          open
          title="Confirm action"
          description="Proceed carefully"
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      </div>
    );

    expect(screen.getByText('Sample Header')).toBeInTheDocument();
    expect(screen.getByText('Backup needed')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Fetching feed...');
    expect(screen.getByText('No items')).toBeInTheDocument();
    expect(screen.getByText('Failed to load')).toBeInTheDocument();
    expect(screen.getByText(/Not Yet Implemented \(Unit 09\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Retry Route' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Confirm' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it('isolates route render errors inside RouteErrorBoundary and recovers via Go Home', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onGoHome = vi.fn();
    const onReportError = vi.fn();

    function BrokenView() {
      throw new Error('Simulated route failure');
    }

    render(
      <RouteErrorBoundary
        routeId="projects"
        routeLabel="Projects"
        onGoHome={onGoHome}
        onReportError={onReportError}
      >
        <BrokenView />
      </RouteErrorBoundary>
    );

    expect(screen.getByTestId('route-error-fallback')).toBeInTheDocument();
    expect(screen.getByText(/Simulated route failure/i)).toBeInTheDocument();
    expect(onReportError).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Return to Today' }));
    expect(onGoHome).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });

  it('keeps sibling routes working when one route crashes inside RouteErrorBoundary', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    function CrashRoute() {
      throw new Error('Crash on projects');
    }

    function MiniShell() {
      const [route, setRoute] = useState('projects');
      return (
        <div>
          <button onClick={() => setRoute('today')}>Go Today</button>
          <RouteErrorBoundary key={route} routeId={route} onGoHome={() => setRoute('today')}>
            {route === 'projects' ? <CrashRoute /> : <div data-testid="healthy-today">Healthy Today</div>}
          </RouteErrorBoundary>
        </div>
      );
    }

    render(<MiniShell />);
    expect(screen.getByTestId('route-error-fallback')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Go Today' }));
    expect(screen.getByTestId('healthy-today')).toBeInTheDocument();
    spy.mockRestore();
  });
});

describe('Unit 01 — Application shell navigation & honest placeholders', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.location.hash = '';
  });

  it('renders all 7 PRD primary nav destinations and preserves workspace tools', () => {
    render(<App />);

    for (const r of PRIMARY_ROUTES) {
      expect(screen.getByTestId(`nav-${r.id}`)).toBeInTheDocument();
    }
    for (const r of SECONDARY_ROUTES) {
      expect(screen.getByTestId(`nav-${r.id}`)).toBeInTheDocument();
    }

    fireEvent.click(screen.getByTestId('nav-dsa'));
    expect(window.location.hash).toBe('#/dsa');
    expect(screen.getByTestId('view-dsa-shell')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('nav-learning'));
    expect(window.location.hash).toBe('#/learning');
    expect(screen.getByTestId('view-learning-shell')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('nav-projects'));
    expect(window.location.hash).toBe('#/projects');
    expect(screen.getByTestId('view-projects-shell')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('nav-connections'));
    expect(window.location.hash).toBe('#/connections');
    expect(screen.getByTestId('view-connections-shell')).toBeInTheDocument();
  });

  it('resolves unknown hash safely to Today with a dismissible notice', () => {
    window.location.hash = '#/invalid-route-xyz';
    render(<App />);
    expect(screen.getByTestId('unknown-route-banner')).toBeInTheDocument();
    expect(screen.getByTestId('nav-today')).toHaveAttribute('aria-current', 'page');
  });

  it('supports collapsible sidebar, Ctrl+K command palette, and Ctrl+J AI drawer', () => {
    render(<App />);
    const sidebar = screen.getByTestId('app-sidebar');
    expect(sidebar).not.toHaveClass('collapsed');

    fireEvent.click(screen.getByTestId('sidebar-collapse-toggle'));
    expect(sidebar).toHaveClass('collapsed');

    fireEvent.keyDown(window, { key: 'k', ctrlKey: true });
    expect(screen.getByTestId('command-palette')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('command-palette')).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'j', ctrlKey: true });
    expect(screen.getByTestId('global-ai-drawer')).toBeInTheDocument();
  });
});
