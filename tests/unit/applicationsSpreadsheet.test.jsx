import { fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import ApplicationsView, {
  SPREADSHEET_COLUMNS,
  formatShortSheetDate
} from '../../src/views/mvp/ApplicationsView';
import { createInitialState } from '../../src/utils/storage';

function buildSeededState(overrides = {}) {
  const base = createInitialState();
  base.applications = [
    {
      id: 'app-alpha',
      company: 'CloudSEK',
      role: 'SDE Intern',
      status: 'Applied',
      confirmationStatus: 'user_confirmed',
      dateSaved: '2026-12-06',
      dateApplied: '2026-12-07',
      followUpDate: '2026-12-01', // overdue relative to today (2026-12-07+)
      deadline: '2026-12-20',
      salaryRange: '6 LPA',
      salaryStatus: 'verified',
      source: 'Greenhouse',
      location: 'Bengaluru',
      employmentType: 'Intern',
      internshipPpoStatus: 'no_ppo',
      verificationLevel: 'verified_official',
      referralContact: 'Rohan Nair',
      resumeVersion: 'SDE_v3.pdf',
      nextAction: 'Verify page',
      notes: 'Strong backend fit',
      archived: false,
      statusHistory: [{ status: 'Applied', timestamp: '2026-12-07T09:00:00.000Z', note: 'Applied' }]
    },
    {
      id: 'app-beta',
      company: 'CRED',
      role: 'Fraud Analytics Engineer',
      status: 'Assessment',
      confirmationStatus: 'user_confirmed',
      dateSaved: '2026-12-05',
      dateApplied: '2026-12-06',
      followUpDate: '2099-01-15', // future, not overdue
      deadline: '2026-12-25',
      salaryRange: '10 LPA',
      salaryStatus: 'verified',
      source: 'Careers',
      location: 'Bengaluru',
      employmentType: 'Full-Time',
      internshipPpoStatus: 'unknown',
      verificationLevel: 'verified_official',
      referralContact: '',
      resumeVersion: 'Data_v2.pdf',
      nextAction: 'Prepare OA',
      notes: 'SQL + fraud heuristics',
      archived: false,
      statusHistory: [{ status: 'Assessment', timestamp: '2026-12-06T10:00:00.000Z', note: 'OA invite' }]
    }
  ];
  return { ...base, ...overrides };
}

function ApplicationsHarness({ initialState, downloadSpy = vi.fn(), toastSpy = vi.fn() }) {
  const [state, setState] = useState(initialState);
  const mutateState = (fn) => {
    setState((prev) => {
      const clone = JSON.parse(JSON.stringify(prev));
      fn(clone);
      return clone;
    });
  };
  return (
    <ApplicationsView
      state={state}
      mutateState={mutateState}
      addToast={toastSpy}
      onExportJson={vi.fn()}
      downloadTextFile={downloadSpy}
      onNavigate={vi.fn()}
    />
  );
}

describe('ApplicationsView Excel-style spreadsheet', () => {
  it('formats ISO dates concisely and defaults to Spreadsheet view when applicationsViewMode is unset', () => {
    expect(formatShortSheetDate('2026-12-07')).toBe('07 Dec');
    expect(formatShortSheetDate('')).toBe('—');

    const initialState = buildSeededState();
    render(<ApplicationsHarness initialState={initialState} />);

    expect(screen.getByTestId('applications-spreadsheet')).toBeInTheDocument();
    const sheetBtn = screen.getByTestId('apps-view-sheet');
    expect(sheetBtn.className).toContain('btn-primary');

    // Default visible columns (excludes optional columns like Location / Notes initially)
    expect(screen.getByTestId('sheet-sort-company')).toBeInTheDocument();
    expect(screen.queryByTestId('sheet-sort-notes')).not.toBeInTheDocument();

    // Overdue row receives .sheet-row-overdue highlight
    expect(screen.getByTestId('app-item-app-alpha').className).toContain('sheet-row-overdue');
    expect(screen.getByTestId('app-item-app-beta').className).not.toContain('sheet-row-overdue');
  });

  it('preserves saved kanban view preference for existing users while allowing view switching', () => {
    const initialState = buildSeededState();
    initialState.userPreferences = {
      ...initialState.userPreferences,
      applicationsViewMode: 'kanban'
    };
    render(<ApplicationsHarness initialState={initialState} />);

    expect(screen.queryByTestId('applications-spreadsheet')).not.toBeInTheDocument();
    expect(screen.getByTestId('apps-view-kanban').className).toContain('btn-primary');

    fireEvent.click(screen.getByTestId('apps-view-sheet'));
    expect(screen.getByTestId('applications-spreadsheet')).toBeInTheDocument();
  });

  it('supports sorting, per-column filtering, and toggling column visibility', () => {
    render(<ApplicationsHarness initialState={buildSeededState()} />);

    // Sort by Company descending -> CRED before CloudSEK
    fireEvent.click(screen.getByTestId('sheet-sort-company')); // asc: CloudSEK, CRED
    let rows = screen.getAllByTestId(/^app-item-/);
    expect(rows[0]).toHaveTextContent('CloudSEK');
    fireEvent.click(screen.getByTestId('sheet-sort-company')); // desc: CRED, CloudSEK
    rows = screen.getAllByTestId(/^app-item-/);
    expect(rows[0]).toHaveTextContent('CRED');

    // Toggle column filters and filter Status = Assessment
    fireEvent.click(screen.getByTestId('toggle-col-filters-btn'));
    expect(screen.getByTestId('sheet-filter-row')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Column filter Status'), {
      target: { value: 'Assessment' }
    });
    expect(screen.queryByTestId('app-item-app-alpha')).not.toBeInTheDocument();
    expect(screen.getByTestId('app-item-app-beta')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('clear-col-filters-btn'));
    expect(screen.getByTestId('app-item-app-alpha')).toBeInTheDocument();

    // Open Column visibility menu and reveal Notes column
    fireEvent.click(screen.getByTestId('column-visibility-btn'));
    const menu = screen.getByTestId('column-visibility-menu');
    expect(SPREADSHEET_COLUMNS.length).toBeGreaterThanOrEqual(19);
    fireEvent.click(within(menu).getByLabelText('Notes'));
    expect(screen.getByTestId('sheet-sort-notes')).toBeInTheDocument();
    expect(screen.getByText('Strong backend fit')).toBeInTheDocument();
  });

  it('supports double-click inline cell editing, bulk status/archive/export actions, and right-side details drawer', () => {
    const downloadSpy = vi.fn();
    render(<ApplicationsHarness initialState={buildSeededState()} downloadSpy={downloadSpy} />);

    // Double-click Next action cell for CloudSEK and commit new text via Enter
    const alphaRow = screen.getByTestId('app-item-app-alpha');
    fireEvent.doubleClick(within(alphaRow).getByText('Verify page'));
    const inlineInput = screen.getByLabelText('Edit Next action for CloudSEK SDE Intern');
    fireEvent.change(inlineInput, { target: { value: 'Email recruiter tomorrow' } });
    fireEvent.keyDown(inlineInput, { key: 'Enter' });
    expect(within(screen.getByTestId('app-item-app-alpha')).getByText('Email recruiter tomorrow')).toBeInTheDocument();

    // Select both rows via header Select all checkbox and bulk export + bulk status update
    fireEvent.click(screen.getByLabelText('Select all applications'));
    const bulkBar = screen.getByTestId('sheet-bulk-actions');
    expect(bulkBar).toHaveTextContent('2 row(s) selected');

    fireEvent.click(screen.getByTestId('bulk-export-btn'));
    expect(downloadSpy).toHaveBeenCalledTimes(1);
    expect(downloadSpy.mock.calls[0][1]).toContain('CloudSEK');
    expect(downloadSpy.mock.calls[0][1]).toContain('CRED');

    fireEvent.change(screen.getByLabelText('Bulk status target'), {
      target: { value: 'Technical interview' }
    });
    fireEvent.click(screen.getByTestId('bulk-apply-status-btn'));
    expect(screen.getByLabelText('Status for CloudSEK SDE Intern').value).toBe('Technical interview');
    expect(screen.getByLabelText('Status for CRED Fraud Analytics Engineer').value).toBe('Technical interview');

    // Open right-side details drawer via Process button and verify process tabs + close
    fireEvent.click(within(screen.getByTestId('app-item-app-alpha')).getByRole('button', { name: /Process/ }));
    const drawer = screen.getByTestId('app-details-drawer');
    expect(drawer).toBeInTheDocument();
    expect(within(drawer).getByText(/CloudSEK/)).toBeInTheDocument();
    expect(within(drawer).getByTestId('app-process-panel-app-alpha')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('app-details-drawer-close'));
    expect(screen.queryByTestId('app-details-drawer')).not.toBeInTheDocument();

    // Bulk archive selected row
    fireEvent.click(screen.getByLabelText('Select CRED Fraud Analytics Engineer'));
    fireEvent.click(screen.getByTestId('bulk-archive-btn'));
    expect(screen.queryByTestId('app-item-app-beta')).not.toBeInTheDocument();
  });
});
