import { buildRolePrepChecklist } from '../../domain/rolePrep';

export default function RolePrepPanel({ job, curriculumLinks = [], onNavigate }) {
  const prep = buildRolePrepChecklist(job, curriculumLinks);

  return (
    <div className="mvp-elig-box" style={{ marginTop: '8px' }} data-testid={`role-prep-${job.canonical_job_id || job.id}`}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
        <strong>
          Prepare for this role: {prep.roleFamily}
        </strong>
        <span className="mvp-badge mvp-badge-neutral">{prep.basisLabel}</span>
      </div>
      <div className="mvp-muted-note" style={{ marginTop: '2px', marginBottom: '6px' }}>
        Evidence: {prep.evidence}
      </div>
      <ul className="mvp-task-list" style={{ marginTop: '4px' }}>
        {prep.items.map((item) => (
          <li key={item.id} className="mvp-action-row" style={{ padding: '6px 8px' }}>
            <div style={{ fontSize: '12px' }}>
              <span>{item.label}</span>
              {item.missingResourceReason && (
                <span
                  className="mvp-badge mvp-badge-warn"
                  style={{ marginLeft: '8px' }}
                  data-testid="missing-resource-badge"
                >
                  Missing external resource
                </span>
              )}
            </div>
            {onNavigate && (
              <button
                type="button"
                className="btn btn-ghost btn-xs"
                onClick={() => onNavigate(item.routeId, { topic: item.topicKey })}
                data-testid={`prep-link-${item.id}`}
              >
                {item.routeId === 'dsa' ? `Open in DSA (${item.topicKey})` : `Open in Learning (${item.topicKey})`}
              </button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
