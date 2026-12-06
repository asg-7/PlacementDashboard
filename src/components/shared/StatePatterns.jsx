import { useEffect } from 'react';

export function PageHeader({ gate, title, subtitle, actions }) {
  return (
    <div className="card mvp-page-header">
      <div className="card-header-row">
        <div>
          {gate && <div className="mvp-eyebrow">{gate}</div>}
          <h1 className="mvp-title" style={{ marginBottom: subtitle ? '6px' : 0 }}>
            {title}
          </h1>
          {subtitle && <p className="mvp-subtitle">{subtitle}</p>}
        </div>
        {actions && <div className="mvp-hero-actions">{actions}</div>}
      </div>
    </div>
  );
}

export function StateBanner({
  tone = 'info',
  title,
  message,
  actionLabel,
  onAction,
  onDismiss,
  testId
}) {
  const toneClass =
    tone === 'warn'
      ? 'mvp-banner-warn'
      : tone === 'success'
        ? 'mvp-banner-success'
        : tone === 'error'
          ? 'mvp-banner-error'
          : 'mvp-banner-info';

  const role = tone === 'error' || tone === 'warn' ? 'alert' : 'status';

  return (
    <div className={`mvp-banner ${toneClass}`} role={role} data-testid={testId}>
      <div>
        {title && <strong>{title}: </strong>}
        <span>{message}</span>
      </div>
      {(actionLabel || onDismiss) && (
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', flexShrink: 0 }}>
          {actionLabel && onAction && (
            <button type="button" className="btn btn-primary btn-xs" onClick={onAction}>
              {actionLabel}
            </button>
          )}
          {onDismiss && (
            <button type="button" className="btn btn-ghost btn-xs" onClick={onDismiss}>
              Dismiss
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export function LoadingState({ label = 'Loading...', detail, testId }) {
  return (
    <div className="card mvp-state-card" role="status" aria-live="polite" data-testid={testId}>
      <div className="mvp-state-row">
        <span className="mvp-spinner" aria-hidden="true" />
        <div>
          <div className="mvp-action-title">{label}</div>
          {detail && <div className="mvp-muted-note">{detail}</div>}
        </div>
      </div>
    </div>
  );
}

export function SkeletonBlock({ lines = 3, testId }) {
  return (
    <div className="card" aria-busy="true" aria-label="Loading content" data-testid={testId}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {Array.from({ length: lines }).map((_, idx) => (
          <div
            key={idx}
            className="skeleton-line"
            style={{ width: idx === 0 ? '45%' : idx === lines - 1 ? '72%' : '100%' }}
          />
        ))}
      </div>
    </div>
  );
}

export function EmptyState({ title, description, actionLabel, onAction, secondaryAction, testId }) {
  return (
    <div className="card mvp-empty" data-testid={testId}>
      <div className="mvp-action-title" style={{ marginBottom: '6px', color: 'var(--t1)' }}>
        {title}
      </div>
      {description && (
        <p className="mvp-muted-note" style={{ maxWidth: '560px', margin: '0 auto 12px auto' }}>
          {description}
        </p>
      )}
      {(actionLabel || secondaryAction) && (
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
          {actionLabel && onAction && (
            <button type="button" className="btn btn-primary btn-sm" onClick={onAction}>
              {actionLabel}
            </button>
          )}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}

export function ErrorState({
  title = 'Unable to render this section',
  message,
  onRetry,
  secondaryLabel,
  onSecondary,
  testId
}) {
  return (
    <div className="card mvp-state-error-card" role="alert" data-testid={testId}>
      <div className="mvp-eyebrow" style={{ color: '#f87171' }}>
        ERROR RECOVERY
      </div>
      <h2 style={{ margin: '0 0 6px 0', fontSize: '18px' }}>{title}</h2>
      <p className="mvp-muted-note" style={{ marginBottom: '12px' }}>
        {message || 'An unexpected error occurred in this route. Unrelated routes and saved data remain intact.'}
      </p>
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {onRetry && (
          <button type="button" className="btn btn-primary btn-sm" onClick={onRetry}>
            Retry Route
          </button>
        )}
        {secondaryLabel && onSecondary && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={onSecondary}>
            {secondaryLabel}
          </button>
        )}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  disabled = false,
  onConfirm,
  onCancel,
  testId
}) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && onCancel) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onCancel]);

  if (!open) return null;

  return (
    <div className="mvp-modal-backdrop" role="presentation">
      <div
        className="card mvp-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        data-testid={testId}
      >
        <h2 id="confirm-dialog-title" style={{ margin: '0 0 8px 0', fontSize: '17px' }}>
          {title}
        </h2>
        <p className="mvp-muted-note" style={{ marginBottom: '14px' }}>
          {description}
        </p>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onCancel} disabled={disabled}>
            {cancelLabel}
          </button>
          <button
            type="button"
            className={`btn ${tone === 'danger' ? 'btn-danger' : 'btn-primary'} btn-sm`}
            onClick={onConfirm}
            disabled={disabled}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function ModulePlaceholderCard({
  gate,
  title,
  plannedUnit,
  dependencies,
  summary,
  capabilities = [],
  actions,
  testId
}) {
  return (
    <div className="mvp-page" data-testid={testId}>
      <PageHeader gate={gate} title={title} subtitle={summary} actions={actions} />

      <div className="card">
        <div className="card-header-row" style={{ marginBottom: '10px' }}>
          <div>
            <span className="mvp-badge mvp-badge-neutral">Not Yet Implemented ({plannedUnit})</span>
            {dependencies && (
              <span className="mvp-muted-note" style={{ marginLeft: '10px' }}>
                Depends on: {dependencies}
              </span>
            )}
          </div>
        </div>
        <p className="mvp-muted-note" style={{ marginBottom: '10px' }}>
          This navigation destination is wired into the shared application shell. Feature logic and persisted records for this gate will be implemented in {plannedUnit} without fake metrics or placeholder records.
        </p>
        {capabilities.length > 0 && (
          <ul className="mvp-task-list">
            {capabilities.map((cap) => (
              <li key={cap} className="mvp-action-row" style={{ justifyContent: 'flex-start' }}>
                <span className="mvp-badge mvp-badge-unclear">Planned</span>
                <span className="mvp-muted-note" style={{ color: 'var(--t1)' }}>{cap}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
