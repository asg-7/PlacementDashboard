import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export default function ApplyConfirmationDialog({ target, onConfirm, onCancel }) {
  const [resumeVersion, setResumeVersion] = useState(
    () => target?.application?.resumeVersion || ''
  );
  const [referralContact, setReferralContact] = useState(
    () => target?.application?.referralContact || ''
  );
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!target) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && onCancel) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, onCancel]);

  if (!target) return null;

  const company = target.job?.company || target.application?.company || 'Company';
  const role = target.job?.title || target.application?.role || 'Role';
  const currentStatus =
    target.application?.status || target.job?.applicationStatus || 'Not applied';

  const handleSubmit = (e) => {
    e.preventDefault();
    onConfirm({
      ...target,
      resumeVersion: resumeVersion.trim(),
      referralContact: referralContact.trim(),
      notes: notes.trim()
    });
  };

  const modal = (
    <div className="mvp-modal-backdrop" role="presentation">
      <div
        className="card mvp-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="apply-confirm-title"
        data-testid="apply-confirmation-dialog"
      >
        <div className="card-header-row">
          <div>
            <div className="mvp-eyebrow">SUBMISSION INTEGRITY CHECK</div>
            <h3 id="apply-confirm-title" style={{ margin: '2px 0 4px' }}>
              Did you submit this application?
            </h3>
          </div>
          <span className="mvp-badge mvp-badge-neutral">{currentStatus}</span>
        </div>

        <p className="mvp-muted-note" style={{ marginTop: '4px' }}>
          Opening an external apply URL never auto-marks a job as Applied. Confirm only after submitting{' '}
          <strong>{role}</strong> at <strong>{company}</strong>.
        </p>

        <form onSubmit={handleSubmit} className="mvp-form-stack" style={{ marginTop: '10px' }}>
          <label className="mvp-field">
            <span>Resume version used (optional)</span>
            <input
              type="text"
              autoFocus
              value={resumeVersion}
              onChange={(e) => setResumeVersion(e.target.value)}
              placeholder="e.g. Resume_DataEng_v4.pdf"
              data-testid="apply-confirm-resume"
            />
          </label>
          <label className="mvp-field">
            <span>Referral contact (optional)</span>
            <input
              type="text"
              value={referralContact}
              onChange={(e) => setReferralContact(e.target.value)}
              placeholder="Name / KIIT alumni reference"
            />
          </label>
          <label className="mvp-field">
            <span>Submission notes (optional)</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Portal confirmation ID, portal remarks..."
            />
          </label>

          <div className="mvp-action-row" style={{ marginTop: '12px' }}>
            <button
              type="submit"
              className="btn btn-primary btn-sm"
              data-testid="confirm-applied-yes"
            >
              Yes, Mark as Applied
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onCancel}
              data-testid="confirm-applied-no"
            >
              No, Keep Current Status
            </button>
          </div>
        </form>
      </div>
    </div>
  );

  return typeof document !== 'undefined' ? createPortal(modal, document.body) : modal;
}
