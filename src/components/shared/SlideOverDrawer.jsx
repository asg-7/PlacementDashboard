import { useEffect } from 'react';

/**
 * Reusable accessible right-side slide-over drawer (bottom sheet on mobile).
 * Pressing Escape or clicking the backdrop dismisses it cleanly.
 */
export default function SlideOverDrawer({
  open,
  title,
  subtitle = '',
  onClose,
  children,
  width = '520px',
  testId = 'slide-over-drawer',
  headerExtra = null,
  blocking = false
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className={`drawer-backdrop ${blocking ? '' : 'non-blocking'}`}
      role="presentation"
      onClick={(e) => {
        if (blocking && e.target === e.currentTarget) onClose?.();
      }}
      data-testid={`${testId}-backdrop`}
    >
      <aside
        className="slide-drawer"
        role="dialog"
        aria-modal="true"
        aria-label={title || 'Details panel'}
        style={{ '--drawer-width': width }}
        data-testid={testId}
      >
        <div className="slide-drawer-header">
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2 className="slide-drawer-title">{title}</h2>
            {subtitle && <p className="slide-drawer-subtitle">{subtitle}</p>}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            {headerExtra}
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              onClick={onClose}
              aria-label="Close drawer"
              data-testid={`${testId}-close`}
            >
              Close
            </button>
          </div>
        </div>
        <div className="slide-drawer-body">{children}</div>
      </aside>
    </div>
  );
}
