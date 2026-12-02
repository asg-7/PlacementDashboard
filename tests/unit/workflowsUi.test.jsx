import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useState } from 'react';
import ApplicationsView from '../../src/views/mvp/ApplicationsView';
import PreparationView from '../../src/views/mvp/PreparationView';
import { createInitialState } from '../../src/utils/storage';

function PrepHarness() {
  const [state, setState] = useState(() => createInitialState());
  const mutateState = (fn) =>
    setState((prev) => {
      const clone = JSON.parse(JSON.stringify(prev));
      fn(clone);
      return clone;
    });
  return <PreparationView state={state} mutateState={mutateState} addToast={vi.fn()} />;
}

function AppsHarness({ initialApps }) {
  const [state, setState] = useState(() => {
    const s = createInitialState();
    s.applications = initialApps;
    return s;
  });
  const mutateState = (fn) =>
    setState((prev) => {
      const clone = JSON.parse(JSON.stringify(prev));
      fn(clone);
      return clone;
    });
  return (
    <ApplicationsView
      state={state}
      mutateState={mutateState}
      addToast={vi.fn()}
      onExportJson={vi.fn()}
      downloadTextFile={vi.fn()}
    />
  );
}

describe('Minimum-day actions and Offer-received workflow (§13, §16)', () => {
  it('tracks minimum-day DSA + meaningful actions and rest days without penalty', () => {
    render(<PrepHarness />);

    fireEvent.change(screen.getByTestId('dsa-title-input'), { target: { value: 'Two Sum' } });
    fireEvent.click(screen.getByRole('button', { name: 'Log DSA Entry' }));
    expect(screen.getByText(/DSA \/ Revision today:/i).parentElement).toHaveTextContent('1/1');

    fireEvent.change(screen.getByPlaceholderText(/Specific detail/i), {
      target: { value: 'Messaged alumni at Synthetic Corp' }
    });
    fireEvent.click(screen.getByRole('button', { name: 'Log' }));
    expect(screen.getByText(/Meaningful app\/outreach actions today:/i).parentElement).toHaveTextContent('1/2');

    fireEvent.click(screen.getByRole('button', { name: 'Log Rest Day Today' }));
    expect(screen.getByText(/Rest day active/i)).toBeInTheDocument();
  });

  it('shows Offer-received workflow, allows pausing new apps, and keeps other active apps open', () => {
    render(
      <AppsHarness
        initialApps={[
          {
            id: 'a1',
            company: 'Alpha Corp',
            role: 'Data Analyst',
            status: 'Offer',
            verificationLevel: 'manually_confirmed'
          },
          {
            id: 'a2',
            company: 'Beta Labs',
            role: 'Data Engineer',
            status: 'Technical Interview',
            verificationLevel: 'link_checked'
          }
        ]}
      />
    );

    expect(screen.getByTestId('offer-workflow-banner')).toBeInTheDocument();
    expect(screen.getByText(/Other Active Processes \(1\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pause New Applications' }));
    expect(screen.getByText(/Paused until/i)).toBeInTheDocument();
    // Other active process remains intact in list and active processes section
    expect(screen.getAllByText(/Beta Labs/i).length).toBeGreaterThanOrEqual(2);
  });
});
