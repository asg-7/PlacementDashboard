import { useEffect, useMemo, useRef, useState } from 'react';
import OutreachView from './OutreachView';
import SlideOverDrawer from '../../components/shared/SlideOverDrawer';
import {
  ACTIVE_PROCESS_STATUSES,
  APPLICATION_STATUSES,
  OUTCOME_TERMINAL_STATUSES,
  PPO_EVIDENCE_OPTIONS,
  SUBMITTED_STATUSES,
  evaluateQualityApplication,
  isSubmittedApplication
} from '../../utils/quality';
import {
  APPLICATIONS_CSV_TEMPLATE,
  buildCsvImportPreview,
  inferColumnMapping,
  isDuplicateApplication,
  parseCsvMatrix,
  serializeApplicationsToCsv
} from '../../utils/csv';
import {
  APPLICATION_PIPELINE_STAGES,
  confirmExternalSubmissionInDraft,
  createReapplicationInDraft,
  findActiveApplicationForJob,
  findMatchingApplications,
  transitionApplicationStatusInDraft,
  upsertAssessmentInDraft,
  upsertInterviewInDraft,
  upsertOfferInDraft
} from '../../domain/applicationPipeline';
import ApplyConfirmationDialog from '../../components/shared/ApplyConfirmationDialog';

const KANBAN_COLUMNS = [
  {
    id: 'saved',
    label: 'Saved',
    statuses: new Set(['Saved', 'Discovered', 'To review', 'Verified', 'Ready to apply', 'Referral Requested'])
  },
  {
    id: 'applied',
    label: 'Applied',
    statuses: new Set(['Applied'])
  },
  {
    id: 'assessment',
    label: 'Assessment',
    statuses: new Set(['Assessment', 'OA Scheduled', 'OA Completed'])
  },
  {
    id: 'interview',
    label: 'Interview',
    statuses: new Set(['Technical interview', 'Technical Interview', 'Managerial Interview', 'HR / final round', 'HR'])
  },
  {
    id: 'offer_terminal',
    label: 'Offer / Terminal',
    statuses: new Set(['Offer', 'Accepted', 'Rejected', 'Withdrawn', 'Closed', 'No response', 'Expired'])
  }
];

export const SPREADSHEET_COLUMNS = [
  { id: 'company', label: 'Company', defaultVisible: true, defaultWidth: 165, sortable: true, filterable: true, editable: 'text', sticky: 'company' },
  { id: 'role', label: 'Role', defaultVisible: true, defaultWidth: 230, sortable: true, filterable: true, editable: 'text' },
  { id: 'status', label: 'Status', defaultVisible: true, defaultWidth: 155, sortable: true, filterable: true, editable: 'status' },
  { id: 'dateApplied', label: 'Applied', defaultVisible: true, defaultWidth: 115, sortable: true, filterable: true, editable: 'date' },
  { id: 'followUpDate', label: 'Follow-up', defaultVisible: true, defaultWidth: 125, sortable: true, filterable: true, editable: 'date' },
  { id: 'salaryRange', label: 'Salary / CTC', defaultWidth: 125, defaultVisible: true, sortable: true, filterable: true, editable: 'text' },
  { id: 'source', label: 'Source', defaultVisible: true, defaultWidth: 130, sortable: true, filterable: true, editable: 'text' },
  { id: 'quality', label: 'Quality', defaultVisible: true, defaultWidth: 85, sortable: true, filterable: true, editable: false },
  { id: 'nextAction', label: 'Next action', defaultVisible: true, defaultWidth: 195, sortable: true, filterable: true, editable: 'text' },
  { id: 'actions', label: 'Actions', defaultVisible: true, defaultWidth: 180, sortable: false, filterable: false, editable: false },
  { id: 'location', label: 'Location', defaultVisible: false, defaultWidth: 130, sortable: true, filterable: true, editable: 'text' },
  { id: 'employmentType', label: 'Type', defaultVisible: false, defaultWidth: 110, sortable: true, filterable: true, editable: false },
  { id: 'internshipPpoStatus', label: 'PPO evidence', defaultVisible: false, defaultWidth: 135, sortable: true, filterable: true, editable: false },
  { id: 'verificationLevel', label: 'Verification', defaultVisible: false, defaultWidth: 135, sortable: true, filterable: true, editable: false },
  { id: 'referralContact', label: 'Referral contact', defaultVisible: false, defaultWidth: 145, sortable: true, filterable: true, editable: 'text' },
  { id: 'resumeVersion', label: 'Resume version', defaultVisible: false, defaultWidth: 145, sortable: true, filterable: true, editable: 'text' },
  { id: 'deadline', label: 'Deadline', defaultVisible: false, defaultWidth: 115, sortable: true, filterable: true, editable: 'date' },
  { id: 'dateSaved', label: 'Date saved', defaultVisible: false, defaultWidth: 115, sortable: true, filterable: true, editable: 'date' },
  { id: 'notes', label: 'Notes', defaultVisible: false, defaultWidth: 220, sortable: true, filterable: true, editable: 'text' }
];

const DEFAULT_VISIBLE_COL_IDS = SPREADSHEET_COLUMNS.filter((c) => c.defaultVisible).map((c) => c.id);
const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatShortSheetDate(raw) {
  const s = String(raw || '').trim();
  if (!s) return '—';
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return s;
  const monIdx = Number(m[2]) - 1;
  const day = m[3];
  if (monIdx < 0 || monIdx > 11) return s;
  return `${day} ${MONTHS_SHORT[monIdx]}`;
}

export default function ApplicationsView({
  state,
  mutateState,
  addToast,
  onExportJson,
  downloadTextFile,
  onNavigate,
  initialTab = 'pipeline'
}) {
  const [activeTab, setActiveTab] = useState(
    initialTab === 'outreach' ? 'outreach' : initialTab === 'offers' ? 'offers' : 'pipeline'
  );
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showArchived, setShowArchived] = useState(false);

  useEffect(() => {
    if (initialTab === 'outreach') setActiveTab('outreach');
    else if (initialTab === 'offers') setActiveTab('offers');
    else if (initialTab === 'pipeline') setActiveTab('pipeline');
  }, [initialTab]);

  // Preserve existing users' saved kanban/list preference; default to Excel-style spreadsheet ('sheet')
  const viewMode = state?.userPreferences?.applicationsViewMode || 'sheet';
  const setViewMode = (mode) => {
    mutateState((draft) => {
      if (!draft.userPreferences) draft.userPreferences = {};
      draft.userPreferences.applicationsViewMode = mode;
    });
  };

  const visibleColIds = useMemo(() => {
    const saved = state?.userPreferences?.applicationsColumns;
    return Array.isArray(saved) && saved.length > 0 ? saved : DEFAULT_VISIBLE_COL_IDS;
  }, [state?.userPreferences?.applicationsColumns]);

  const toggleColumnVisibility = (colId) => {
    mutateState((draft) => {
      if (!draft.userPreferences) draft.userPreferences = {};
      const current =
        Array.isArray(draft.userPreferences.applicationsColumns) &&
        draft.userPreferences.applicationsColumns.length > 0
          ? [...draft.userPreferences.applicationsColumns]
          : [...DEFAULT_VISIBLE_COL_IDS];
      if (current.includes(colId)) {
        if (current.length <= 2) return; // keep at least 2 columns
        draft.userPreferences.applicationsColumns = current.filter((id) => id !== colId);
      } else {
        // Keep canonical column order
        const nextSet = new Set([...current, colId]);
        draft.userPreferences.applicationsColumns = SPREADSHEET_COLUMNS.map((c) => c.id).filter((id) =>
          nextSet.has(id)
        );
      }
    });
  };

  const [editingApp, setEditingApp] = useState(null);
  const [showCsvPanel, setShowCsvPanel] = useState(false);
  const [csvMatrix, setCsvMatrix] = useState([]);
  const [csvMapping, setCsvMapping] = useState({});
  const [pauseDaysInput, setPauseDaysInput] = useState('7');
  const [editingOfferId, setEditingOfferId] = useState(null);
  const [inspectedAppId, setInspectedAppId] = useState(null);
  const [detailTabByApp, setDetailTabByApp] = useState({});
  const [pendingApplyTarget, setPendingApplyTarget] = useState(null);
  const [reapplyConflict, setReapplyConflict] = useState(null);

  // Spreadsheet controls
  const [sortConfig, setSortConfig] = useState({ key: null, direction: null }); // 'asc' | 'desc' | null
  const [showColumnFilters, setShowColumnFilters] = useState(false);
  const [columnFilters, setColumnFilters] = useState({});
  const [columnMenuOpen, setColumnMenuOpen] = useState(false);
  const [columnWidths, setColumnWidths] = useState(() =>
    Object.fromEntries(SPREADSHEET_COLUMNS.map((c) => [c.id, c.defaultWidth]))
  );
  const [selectedIds, setSelectedIds] = useState([]);
  const [bulkStatusTarget, setBulkStatusTarget] = useState('Applied');
  const [editingCell, setEditingCell] = useState(null); // { appId, colId, value }
  const clickTimerRef = useRef(null);
  const colPickerRef = useRef(null);

  useEffect(() => () => {
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
  }, []);

  useEffect(() => {
    if (!columnMenuOpen) return undefined;
    const onPointerDown = (e) => {
      if (colPickerRef.current && !colPickerRef.current.contains(e.target)) {
        setColumnMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setColumnMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [columnMenuOpen]);

  const applications = useMemo(() => state.applications || [], [state.applications]);
  const assessments = useMemo(() => state.assessments || [], [state.assessments]);
  const interviews = useMemo(() => state.interviews || [], [state.interviews]);
  const visibleApps = useMemo(
    () => applications.filter((a) => (showArchived ? true : !a.archived)),
    [applications, showArchived]
  );
  const todayIso = new Date().toISOString().slice(0, 10);

  const submittedCount = visibleApps.filter(isSubmittedApplication).length;
  const assessmentCount = visibleApps.filter((a) =>
    ['Assessment', 'OA Scheduled', 'OA Completed'].includes(a.status)
  ).length;
  const interviewCount = visibleApps.filter((a) =>
    ['Technical interview', 'Technical Interview', 'Managerial Interview', 'HR / final round', 'HR'].includes(
      a.status
    )
  ).length;
  const qualityCount = visibleApps.filter((a) => evaluateQualityApplication(a).isQuality).length;
  const offers = visibleApps.filter((a) => a.status === 'Offer' || a.status === 'Accepted');
  const otherActiveProcesses = visibleApps.filter((a) => ACTIVE_PROCESS_STATUSES.has(a.status));

  const followUpsDue = visibleApps.filter(
    (a) =>
      a.followUpDate &&
      a.followUpDate <= todayIso &&
      !OUTCOME_TERMINAL_STATUSES.has(a.status) &&
      a.status !== 'Offer'
  );
  const followUpDueIds = useMemo(() => new Set(followUpsDue.map((a) => a.id)), [followUpsDue]);

  const stageCounts = useMemo(() => {
    const counts = {};
    for (const s of APPLICATION_PIPELINE_STAGES) counts[s.id] = 0;
    for (const app of visibleApps) {
      if (counts[app.status] !== undefined) counts[app.status] += 1;
      else if (app.status === 'OA Scheduled' || app.status === 'OA Completed') counts.Assessment += 1;
      else if (app.status === 'Technical Interview' || app.status === 'Managerial Interview') {
        counts['Technical interview'] += 1;
      } else if (app.status === 'HR') counts['HR / final round'] += 1;
    }
    return counts;
  }, [visibleApps]);

  const qualityById = useMemo(() => {
    const map = new Map();
    for (const a of visibleApps) {
      map.set(a.id, evaluateQualityApplication(a));
    }
    return map;
  }, [visibleApps]);

  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    const activeColFilters = Object.entries(columnFilters).filter(([, val]) => String(val || '').trim() !== '' && val !== 'all');

    const base = visibleApps.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false;
      if (q) {
        const hay = `${a.company} ${a.role} ${a.location || ''} ${a.source || ''} ${a.nextAction || ''} ${a.referralContact || ''} ${a.notes || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      for (const [colId, rawFilter] of activeColFilters) {
        const f = String(rawFilter).trim().toLowerCase();
        if (colId === 'quality') {
          const isQ = qualityById.get(a.id)?.isQuality ? 'yes' : 'no';
          if (isQ !== f) return false;
        } else if (colId === 'status') {
          if (String(a.status || '').toLowerCase() !== f) return false;
        } else if (colId === 'salaryRange') {
          const salText = String(a.salaryRange || (a.salaryStatus === 'ask_recruiter' ? 'ask recruiter' : 'unknown')).toLowerCase();
          if (!salText.includes(f)) return false;
        } else {
          const cellVal = String(a[colId] || '').toLowerCase();
          if (!cellVal.includes(f)) return false;
        }
      }
      return true;
    });

    if (!sortConfig.key || !sortConfig.direction) return base;
    const dir = sortConfig.direction === 'asc' ? 1 : -1;
    const key = sortConfig.key;
    return [...base].sort((a, b) => {
      if (key === 'quality') {
        const qa = qualityById.get(a.id)?.isQuality ? 1 : 0;
        const qb = qualityById.get(b.id)?.isQuality ? 1 : 0;
        return (qa - qb) * dir;
      }
      const va = String(a[key] || '');
      const vb = String(b[key] || '');
      if (!va && !vb) return 0;
      if (!va) return 1;
      if (!vb) return -1;
      return va.localeCompare(vb, undefined, { numeric: true, sensitivity: 'base' }) * dir;
    });
  }, [visibleApps, search, statusFilter, columnFilters, sortConfig, qualityById]);

  const activeColFilterCount = Object.values(columnFilters).filter((v) => String(v || '').trim() !== '' && v !== 'all').length;

  const toggleSort = (colId) => {
    setSortConfig((prev) => {
      if (prev.key !== colId) return { key: colId, direction: 'asc' };
      if (prev.direction === 'asc') return { key: colId, direction: 'desc' };
      return { key: null, direction: null };
    });
  };

  const startResizeColumn = (colId, e) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startWidth = columnWidths[colId] || 130;

    const onMouseMove = (moveEvt) => {
      const delta = moveEvt.clientX - startX;
      const nextWidth = Math.max(70, Math.min(480, startWidth + delta));
      setColumnWidths((prev) => ({ ...prev, [colId]: nextWidth }));
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const commitInlineCellEdit = () => {
    if (!editingCell) return;
    const { appId, colId, value } = editingCell;
    const trimmed = String(value ?? '').trim();

    mutateState((draft) => {
      const target = draft.applications.find((x) => x.id === appId);
      if (!target) return;
      target[colId] = trimmed;
      if (colId === 'salaryRange') {
        target.salaryStatus = trimmed ? 'disclosed' : 'unknown';
      }
      if (colId === 'dateApplied' && trimmed) {
        target.confirmationStatus = 'user_confirmed';
      }
    });
    setEditingCell(null);
    addToast('Updated cell ✓', 'success');
  };

  const handleRowCellSingleClick = (appId, colId) => {
    if (editingCell) return;
    if (clickTimerRef.current) clearTimeout(clickTimerRef.current);
    clickTimerRef.current = setTimeout(() => {
      clickTimerRef.current = null;
      if (colId === 'followUpDate') {
        // Quick inline date editing on Follow-up cell
        const target = applications.find((a) => a.id === appId);
        setEditingCell({ appId, colId: 'followUpDate', value: target?.followUpDate || '' });
      } else {
        setInspectedAppId(appId);
      }
    }, 180);
  };

  const handleCellDoubleClick = (app, col) => {
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    if (!col.editable || col.editable === 'status') return;
    setEditingCell({
      appId: app.id,
      colId: col.id,
      value: app[col.id] || ''
    });
  };

  const visibleSelectedIds = useMemo(() => {
    const visibleIdSet = new Set(filteredApps.map((a) => a.id));
    return selectedIds.filter((id) => visibleIdSet.has(id));
  }, [selectedIds, filteredApps]);

  const allVisibleSelected =
    filteredApps.length > 0 && visibleSelectedIds.length === filteredApps.length;

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredApps.map((a) => a.id));
    }
  };

  const toggleSelectRow = (appId) => {
    setSelectedIds((prev) =>
      prev.includes(appId) ? prev.filter((id) => id !== appId) : [...prev, appId]
    );
  };

  const handleBulkStatusApply = () => {
    if (visibleSelectedIds.length === 0) return;
    const nowIso = new Date().toISOString();
    const idSet = new Set(visibleSelectedIds);
    mutateState((draft) => {
      for (const app of draft.applications) {
        if (idSet.has(app.id)) {
          transitionApplicationStatusInDraft(draft, app.id, bulkStatusTarget, {
            nowIso,
            note: 'Bulk status update'
          });
        }
      }
    });
    addToast(`Updated ${visibleSelectedIds.length} application(s) to ${bulkStatusTarget} ✓`, 'success');
    setSelectedIds([]);
  };

  const handleBulkArchive = (archivedValue) => {
    if (visibleSelectedIds.length === 0) return;
    const idSet = new Set(visibleSelectedIds);
    mutateState((draft) => {
      for (const app of draft.applications) {
        if (idSet.has(app.id)) app.archived = archivedValue;
      }
    });
    addToast(
      `${archivedValue ? 'Archived' : 'Restored'} ${visibleSelectedIds.length} application(s) ✓`,
      'success'
    );
    setSelectedIds([]);
  };

  const handleExportSelectedCsv = () => {
    const idSet = new Set(visibleSelectedIds);
    const chosen = filteredApps.filter((a) => idSet.has(a.id));
    if (chosen.length === 0) return;
    downloadTextFile(
      `applications-selected-${todayIso}.csv`,
      serializeApplicationsToCsv(chosen),
      'text/csv;charset=utf-8'
    );
    addToast(`Exported ${chosen.length} selected application(s) ✓`, 'success');
  };

  const csvPreview = useMemo(() => {
    if (csvMatrix.length < 2) return null;
    return buildCsvImportPreview(csvMatrix, csvMapping, applications);
  }, [csvMatrix, csvMapping, applications]);

  const handleLoadCsvText = (text) => {
    const matrix = parseCsvMatrix(text);
    setCsvMatrix(matrix);
    if (matrix.length > 0) {
      setCsvMapping(inferColumnMapping(matrix[0]));
    }
  };

  const handleCsvFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => handleLoadCsvText(String(ev.target?.result || ''));
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmCsvImport = () => {
    if (!csvPreview) return;
    const toImport = csvPreview.rows.filter((r) => r.valid && !r.isDuplicate);
    if (toImport.length === 0) {
      addToast('No valid non-duplicate rows to import', 'warning');
      return;
    }

    mutateState((draft) => {
      toImport.forEach((row, idx) => {
        draft.applications.unshift({
          id: `app-csv-${Date.now()}-${idx}`,
          company: row.record.company,
          role: row.record.role,
          jobUrl: row.record.jobUrl,
          location: row.record.location,
          employmentType: 'full_time',
          salaryStatus: 'unknown',
          salaryRange: '',
          eligibilityResult: 'unclear',
          verificationLevel: 'unverified',
          status: row.record.status,
          dateSaved: todayIso,
          dateApplied: row.record.dateApplied,
          deadline: '',
          resumeVersion: '',
          referralContact: '',
          followUpDate: row.record.followUpDate,
          nextAction: '',
          notes: row.record.notes,
          companyResearchNote: '',
          source: row.record.source || 'CSV Import',
          tailoredCoverLetter: false,
          customisedResume: false,
          referralRequested: false,
          archived: false
        });
      });
    });

    addToast(
      `Imported ${toImport.length} applications (skipped ${csvPreview.duplicateCount} duplicates, ${csvPreview.errorCount} invalid)`,
      'success'
    );
    setShowCsvPanel(false);
    setCsvMatrix([]);
  };

  const handleSaveApplication = (e) => {
    e.preventDefault();
    const form = e.target;
    const company = form.company.value.trim();
    const role = form.role.value.trim();
    if (!company || !role) {
      addToast('Company and Role are required', 'warning');
      return;
    }

    const status = form.status.value;
    const rawDateApplied = form.dateApplied.value;
    const dateApplied =
      !rawDateApplied && SUBMITTED_STATUSES.has(status) ? todayIso : rawDateApplied;

    const nextObj = {
      company,
      role,
      jobUrl: form.jobUrl.value.trim(),
      location: form.location.value.trim(),
      employmentType: form.employmentType.value,
      internshipPpoStatus: form.internshipPpoStatus?.value || 'Unverified',
      salaryStatus: form.salaryStatus.value,
      salaryRange: form.salaryRange.value.trim(),
      eligibilityResult: form.eligibilityResult.value,
      verificationLevel: form.verificationLevel.value,
      status,
      dateSaved: form.dateSaved.value || todayIso,
      dateApplied,
      confirmationStatus: dateApplied ? 'user_confirmed' : editingApp.confirmationStatus || 'unconfirmed',
      deadline: form.deadline.value,
      resumeVersion: form.resumeVersion.value.trim(),
      referralContact: form.referralContact.value.trim(),
      followUpDate: form.followUpDate.value,
      nextAction: form.nextAction.value.trim(),
      source: form.source.value.trim(),
      companyResearchNote: form.companyResearchNote.value.trim(),
      notes: form.notes.value.trim(),
      tailoredCoverLetter: form.tailoredCoverLetter.checked,
      customisedResume: form.customisedResume.checked,
      referralRequested: form.referralRequested.checked
    };

    if (!editingApp.id) {
      const activeMatch = findActiveApplicationForJob(applications, nextObj);
      if (activeMatch) {
        setReapplyConflict({
          existing: activeMatch,
          draftPayload: nextObj
        });
        addToast(
          `Active application already exists for ${activeMatch.company} — ${activeMatch.role} (${activeMatch.status}). One active record per requisition is enforced.`,
          'warning'
        );
        return;
      }
      const priorMatches = findMatchingApplications(applications, nextObj);
      if (priorMatches.length > 0 || isDuplicateApplication(nextObj, applications)) {
        addToast(
          'Prior closed/archived attempt found for this role. Preserving prior attempt and recording new entry.',
          'warning'
        );
      }
    }

    const nowIso = new Date().toISOString();
    mutateState((draft) => {
      if (editingApp.id) {
        const target = draft.applications.find((x) => x.id === editingApp.id);
        if (target) {
          const prevStatus = target.status;
          Object.assign(target, nextObj);
          if (prevStatus !== status) {
            transitionApplicationStatusInDraft(draft, target.id, status, {
              nowIso,
              dateApplied,
              note: 'Updated via Edit Application'
            });
          }
        }
      } else {
        const priorMatches = findMatchingApplications(draft.applications, nextObj);
        const latestPrior = priorMatches.length > 0 ? priorMatches[priorMatches.length - 1] : null;
        draft.applications.unshift({
          id: `app-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          archived: false,
          reapplicationOf: latestPrior ? latestPrior.id : null,
          attemptNumber: latestPrior ? (Number(latestPrior.attemptNumber) || 1) + 1 : 1,
          statusHistory: [
            {
              status,
              changedAt: nowIso,
              note: latestPrior
                ? `Reapplication linked to prior attempt ${latestPrior.id}`
                : 'Manual application created'
            }
          ],
          assessmentIds: [],
          interviewIds: [],
          offerId: null,
          ...nextObj
        });
      }
    });

    setReapplyConflict(null);
    setEditingApp(null);
    addToast('Application saved ✓', 'success');
  };

  const handleSaveOfferDetails = (e, appId) => {
    e.preventDefault();
    const form = e.target;
    mutateState((draft) => {
      upsertOfferInDraft(draft, {
        applicationId: appId,
        ctc: form.ctc.value.trim(),
        fixedPay: form.fixedPay.value.trim(),
        variablePay: form.variablePay.value.trim(),
        joiningBonus: form.joiningBonus?.value.trim() || '',
        equity: form.equity?.value.trim() || '',
        location: form.location.value.trim(),
        workMode: form.workMode?.value || 'unknown',
        bondAgreement: form.bondAgreement?.value.trim() || '',
        probation: form.probation?.value.trim() || '',
        writtenOfferStatus: form.writtenOfferStatus?.value || 'Pending',
        joiningDate: form.joiningDate.value,
        responseDeadline: form.responseDeadline.value,
        notes: form.offerNotes?.value.trim() || ''
      });
    });
    setEditingOfferId(null);
    addToast('Offer details saved ✓', 'success');
  };

  const inspectedApp = useMemo(
    () => applications.find((a) => a.id === inspectedAppId) || null,
    [applications, inspectedAppId]
  );

  const activeColumns = useMemo(() => {
    const visibleSet = new Set(visibleColIds);
    return SPREADSHEET_COLUMNS.filter((c) => visibleSet.has(c.id));
  }, [visibleColIds]);

  const renderOffersPanel = () => (
    <div className="card mvp-offer-card" data-testid="offer-workflow-banner">
      <div className="card-header-row">
        <div>
          <h3>Offer-Received Workflow ({offers.length} Offer{offers.length > 1 ? 's' : ''})</h3>
          <p className="mvp-muted-note">
            Other active processes and your study planner remain untouched unless you choose to adjust them.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          <label style={{ fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            Pause new apps for
            <input
              type="number"
              min="1"
              max="90"
              value={pauseDaysInput}
              onChange={(e) => setPauseDaysInput(e.target.value)}
              style={{ width: '60px' }}
            />
            days
          </label>
          <button
            className="btn btn-primary btn-xs"
            onClick={() => {
              const days = Math.max(1, Number(pauseDaysInput) || 7);
              const until = new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
              mutateState((draft) => {
                draft.meta.pauseApplicationsUntil = until;
              });
              addToast(`New applications paused until ${until}`, 'success');
            }}
          >
            Pause New Applications
          </button>
          {state.meta?.pauseApplicationsUntil && (
            <span className="mvp-badge mvp-badge-likely_eligible">
              Paused until {state.meta.pauseApplicationsUntil}
            </span>
          )}
        </div>
      </div>

      <div className="mvp-grid-2" style={{ marginTop: '12px' }}>
        <div>
          <h4>Offer Comparison Details</h4>
          {offers.map((offer) => (
            <div key={offer.id} className="mvp-offer-item">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>{offer.company} — {offer.role}</strong>
                <button
                  className="btn btn-ghost btn-xs"
                  onClick={() => setEditingOfferId(editingOfferId === offer.id ? null : offer.id)}
                >
                  {editingOfferId === offer.id ? 'Close' : 'Record Offer Terms'}
                </button>
              </div>
              {offer.offerDetails ? (
                <div className="mvp-muted-note" style={{ marginTop: '4px' }}>
                  CTC: <strong>{offer.offerDetails.ctc || '—'}</strong> · Fixed: {offer.offerDetails.fixedPay || '—'} ·
                  Variable: {offer.offerDetails.variablePay || '—'} · Joining Bonus: {offer.offerDetails.joiningBonus || '—'} ·
                  Equity: {offer.offerDetails.equity || '—'} · Joining: {offer.offerDetails.joiningDate || '—'} ·
                  Location: {offer.offerDetails.location || '—'} ({offer.offerDetails.workMode || 'unknown'}) ·
                  Bond: {offer.offerDetails.bondAgreement || 'None'} · Probation: {offer.offerDetails.probation || '—'} ·
                  Reply by: {offer.offerDetails.responseDeadline || '—'}
                </div>
              ) : (
                <div className="mvp-muted-note">No compensation/deadline breakdown recorded yet.</div>
              )}

              {editingOfferId === offer.id && (
                <form onSubmit={(e) => handleSaveOfferDetails(e, offer.id)} className="mvp-form-grid" style={{ marginTop: '8px' }}>
                  <input name="fixedPay" placeholder="Fixed base pay (e.g. ₹8.5 LPA)" defaultValue={offer.offerDetails?.fixedPay || ''} />
                  <input name="variablePay" placeholder="Variable pay" defaultValue={offer.offerDetails?.variablePay || ''} />
                  <input name="joiningBonus" placeholder="Joining bonus" defaultValue={offer.offerDetails?.joiningBonus || ''} />
                  <input name="equity" placeholder="Equity / ESOP" defaultValue={offer.offerDetails?.equity || ''} />
                  <input name="ctc" placeholder="Headline CTC (≠ take-home)" defaultValue={offer.offerDetails?.ctc || ''} />
                  <input name="location" placeholder="Location" defaultValue={offer.offerDetails?.location || offer.location || ''} />
                  <select name="workMode" defaultValue={offer.offerDetails?.workMode || 'unknown'}>
                    <option value="unknown">Work mode: unknown</option>
                    <option value="onsite">Onsite</option>
                    <option value="hybrid">Hybrid</option>
                    <option value="remote">Remote</option>
                  </select>
                  <input name="bondAgreement" placeholder="Bond / service agreement" defaultValue={offer.offerDetails?.bondAgreement || ''} />
                  <input name="probation" placeholder="Probation period (e.g. 6 months)" defaultValue={offer.offerDetails?.probation || ''} />
                  <select name="writtenOfferStatus" defaultValue={offer.offerDetails?.writtenOfferStatus || 'Pending'}>
                    <option value="Pending">Written offer: Pending</option>
                    <option value="Verbal">Verbal</option>
                    <option value="Written received">Written received</option>
                    <option value="Accepted">Accepted</option>
                  </select>
                  <input name="joiningDate" type="date" title="Joining date" defaultValue={offer.offerDetails?.joiningDate || ''} />
                  <input name="responseDeadline" type="date" title="Response deadline" defaultValue={offer.offerDetails?.responseDeadline || ''} />
                  <input name="offerNotes" placeholder="Offer notes" defaultValue={offer.offerDetails?.notes || ''} />
                  <button type="submit" className="btn btn-primary btn-xs">Save Terms</button>
                </form>
              )}
            </div>
          ))}
        </div>

        <div>
          <h4>Other Active Processes ({otherActiveProcesses.length})</h4>
          {otherActiveProcesses.length === 0 ? (
            <div className="mvp-muted-note">No other active application processes recorded.</div>
          ) : (
            <ul className="mvp-task-list">
              {otherActiveProcesses.map((proc) => (
                <li key={proc.id} style={{ fontSize: '12px' }}>
                  <strong>{proc.company}</strong> — {proc.role} ({proc.status})
                  {proc.salaryRange ? ` · ${proc.salaryRange}` : ''}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div style={{ marginTop: '12px' }}>
        <div className="mvp-muted-note" style={{ marginBottom: '6px' }}>
          <strong>Offer Comparison Matrix:</strong> Headline CTC is never equal to monthly take-home pay — compare Fixed Base, Variable, Joining Bonus, Equity, Bond, and Probation separately.
        </div>
        <div className="mvp-table-wrap">
          <table className="mvp-table" data-testid="offer-comparison-table">
            <thead>
              <tr>
                <th>Company &amp; Role</th>
                <th>Fixed Base</th>
                <th>Variable</th>
                <th>Joining Bonus</th>
                <th>Equity</th>
                <th>Headline CTC</th>
                <th>Location &amp; Mode</th>
                <th>Bond &amp; Probation</th>
                <th>Deadline</th>
              </tr>
            </thead>
            <tbody>
              {offers.map((offer) => {
                const od = offer.offerDetails || {};
                return (
                  <tr key={`cmp-${offer.id}`}>
                    <td><strong>{offer.company}</strong> — {offer.role}</td>
                    <td>{od.fixedPay || '—'}</td>
                    <td>{od.variablePay || '—'}</td>
                    <td>{od.joiningBonus || '—'}</td>
                    <td>{od.equity || '—'}</td>
                    <td>{od.ctc || offer.salaryRange || '—'}</td>
                    <td>{od.location || offer.location || '—'} ({od.workMode || 'unknown'})</td>
                    <td>{od.bondAgreement || 'None'} / {od.probation || '—'}</td>
                    <td>{od.responseDeadline || '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  const renderSpreadsheetCell = (app, col) => {
    const qEval = qualityById.get(app.id) || evaluateQualityApplication(app);
    const isEditingThis = editingCell?.appId === app.id && editingCell?.colId === col.id;
    const linkedAssessments = assessments.filter((x) => x.applicationId === app.id);
    const linkedInterviews = interviews.filter((x) => x.applicationId === app.id);
    const isTerminal = OUTCOME_TERMINAL_STATUSES.has(app.status);

    if (col.id === 'status') {
      return (
        <select
          className="sheet-cell-select"
          aria-label={`Status for ${app.company} ${app.role}`}
          value={app.status}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const nextStatus = e.target.value;
            const nowIso = new Date().toISOString();
            mutateState((draft) => {
              transitionApplicationStatusInDraft(draft, app.id, nextStatus, {
                nowIso
              });
            });
          }}
        >
          {APPLICATION_STATUSES.map((st) => (
            <option key={st} value={st}>{st}</option>
          ))}
        </select>
      );
    }

    if (col.id === 'actions') {
      return (
        <div className="sheet-row-actions" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => setInspectedAppId(app.id)}
            data-testid={`app-details-btn-${app.id}`}
            title="Open Process, Assessments, Interviews & Stage History"
          >
            Process ({linkedAssessments.length + linkedInterviews.length})
          </button>
          {app.jobUrl && (
            <a
              className="btn btn-ghost btn-xs"
              href={app.jobUrl}
              target="_blank"
              rel="noreferrer"
              onClick={() => setPendingApplyTarget({ application: app })}
              data-testid={`app-apply-link-${app.id}`}
              title="Open Apply URL"
            >
              ↗
            </a>
          )}
          <button
            type="button"
            className="btn btn-ghost btn-xs"
            onClick={() => setEditingApp(app)}
            title="Full Edit"
          >
            Edit
          </button>
          {isTerminal && (
            <button
              type="button"
              className="btn btn-ghost btn-xs"
              data-testid={`reapply-btn-${app.id}`}
              onClick={() => {
                mutateState((draft) => {
                  createReapplicationInDraft(draft, app.id);
                });
                addToast(`Recorded new reapplication attempt for ${app.company} (prior history preserved)`, 'success');
              }}
            >
              Reapply
            </button>
          )}
        </div>
      );
    }

    if (isEditingThis) {
      return (
        <input
          autoFocus
          className="sheet-cell-input"
          type={col.editable === 'date' ? 'date' : 'text'}
          aria-label={`Edit ${col.label} for ${app.company} ${app.role}`}
          value={editingCell.value}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            const val = e.target.value;
            setEditingCell((prev) => (prev ? { ...prev, value: val } : null));
          }}
          onBlur={commitInlineCellEdit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitInlineCellEdit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              setEditingCell(null);
            }
          }}
        />
      );
    }

    if (col.id === 'company') {
      return (
        <span
          className="sheet-cell-text"
          title={`${app.company} — single-click for details, double-click to edit`}
          onClick={() => handleRowCellSingleClick(app.id, 'company')}
          onDoubleClick={() => handleCellDoubleClick(app, col)}
        >
          <strong>{app.company}</strong>
          {app.archived && <span className="mvp-badge mvp-badge-neutral">Arch</span>}
        </span>
      );
    }

    if (col.id === 'role') {
      return (
        <span
          className="sheet-cell-text"
          title={`${app.role} — single-click for details, double-click to edit`}
          onClick={() => handleRowCellSingleClick(app.id, 'role')}
          onDoubleClick={() => handleCellDoubleClick(app, col)}
        >
          <span>{app.role}</span>
          {app.confirmationStatus === 'user_confirmed' && (
            <span className="mvp-badge mvp-badge-likely_eligible">Submitted ✓</span>
          )}
          {app.attemptNumber > 1 && (
            <span className="mvp-badge mvp-badge-neutral">#{app.attemptNumber}</span>
          )}
        </span>
      );
    }

    if (col.id === 'quality') {
      return (
        <span
          className={`mvp-badge ${qEval.isQuality ? 'mvp-badge-likely_eligible' : 'mvp-badge-neutral'}`}
          title={qEval.isQuality ? 'Meets all 5 quality criteria' : `Missing: ${qEval.missing.join(' · ')}`}
          onClick={() => handleRowCellSingleClick(app.id, 'quality')}
          style={{ cursor: 'pointer' }}
        >
          {qEval.isQuality ? 'Yes' : 'No'}
        </span>
      );
    }

    if (col.id === 'dateApplied' || col.id === 'followUpDate' || col.id === 'deadline' || col.id === 'dateSaved') {
      const rawDate = app[col.id] || '';
      const isOverdue = col.id === 'followUpDate' && followUpDueIds.has(app.id);
      return (
        <span
          className="sheet-cell-text"
          title={rawDate ? `${rawDate} (double-click to edit)` : 'Click or double-click to set date'}
          style={isOverdue ? { color: '#fbbf24', fontWeight: 700 } : undefined}
          onClick={() => handleRowCellSingleClick(app.id, col.id)}
          onDoubleClick={() => handleCellDoubleClick(app, col)}
        >
          {formatShortSheetDate(rawDate)}
        </span>
      );
    }

    if (col.id === 'salaryRange') {
      const label = app.salaryRange || (app.salaryStatus === 'ask_recruiter' ? 'Ask recruiter' : 'Unknown');
      return (
        <span
          className="sheet-cell-text"
          title="Double-click to edit salary / CTC"
          onClick={() => handleRowCellSingleClick(app.id, col.id)}
          onDoubleClick={() => handleCellDoubleClick(app, col)}
        >
          {label}
        </span>
      );
    }

    const displayVal = app[col.id] || '—';
    return (
      <span
        className="sheet-cell-text"
        title={col.editable ? `${displayVal} (double-click to edit)` : String(displayVal)}
        onClick={() => handleRowCellSingleClick(app.id, col.id)}
        onDoubleClick={() => handleCellDoubleClick(app, col)}
      >
        {displayVal}
      </span>
    );
  };

  return (
    <div className="mvp-page">
      {/* WORKSPACE TABS: PIPELINE | OFFERS & COMPARISON | OUTREACH & REFERRALS */}
      <div className="card" style={{ padding: '12px 18px' }}>
        <div className="ui-tabs" role="tablist" aria-label="Applications and outreach sections">
          <button
            type="button"
            className={`ui-tab ${activeTab === 'pipeline' ? 'active' : ''}`}
            onClick={() => setActiveTab('pipeline')}
            data-testid="apps-tab-pipeline"
          >
            Pipeline ({visibleApps.length})
          </button>
          <button
            type="button"
            className={`ui-tab ${activeTab === 'offers' ? 'active' : ''}`}
            onClick={() => setActiveTab('offers')}
            data-testid="apps-tab-offers"
          >
            Offers &amp; Comparison ({offers.length})
          </button>
          <button
            type="button"
            className={`ui-tab ${activeTab === 'outreach' ? 'active' : ''}`}
            onClick={() => setActiveTab('outreach')}
            data-testid="apps-tab-outreach"
          >
            Outreach &amp; Referrals ({(state.outreach || []).length})
          </button>
        </div>
      </div>

      {activeTab === 'outreach' && (
        <OutreachView
          state={state}
          mutateState={mutateState}
          addToast={addToast}
          downloadTextFile={downloadTextFile}
          onNavigate={onNavigate}
        />
      )}

      {activeTab === 'offers' &&
        (offers.length === 0 ? (
          <div className="card mvp-empty">
            No applications in Offer or Accepted status yet. Transition an application to <strong>Offer</strong> in Pipeline to compare fixed pay, variable pay, equity, and deadlines here.
          </div>
        ) : (
          renderOffersPanel()
        ))}

      {activeTab === 'pipeline' && (
        <>
          {/* §16 Offer-Received Workflow */}
          {offers.length > 0 && renderOffersPanel()}

          {/* HEADER & ACTIONS */}
          <div className="card">
            <div className="card-header-row">
              <div>
                <h2>Applications Tracker</h2>
                <p className="mvp-muted-note">
                  <strong>{visibleApps.length}</strong> records · Applied: <strong>{submittedCount}</strong> ·{' '}
                  Assessments: <strong>{assessmentCount}</strong> · Interviews: <strong>{interviewCount}</strong> ·{' '}
                  Offers: <strong>{offers.length}</strong> · Quality:{' '}
                  <strong data-testid="quality-app-count">{qualityCount}</strong> · Follow-ups due:{' '}
                  <strong>{followUpsDue.length}</strong>
                </p>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <div className="mvp-pill-row" role="group" aria-label="Pipeline display mode">
                  <button
                    type="button"
                    className={`btn btn-xs ${viewMode === 'sheet' ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setViewMode('sheet')}
                    data-testid="apps-view-sheet"
                  >
                    Spreadsheet
                  </button>
                  <button
                    type="button"
                    className={`btn btn-xs ${viewMode === 'kanban' ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setViewMode('kanban')}
                    data-testid="apps-view-kanban"
                  >
                    Kanban
                  </button>
                  <button
                    type="button"
                    className={`btn btn-xs ${viewMode === 'list' ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setViewMode('list')}
                    data-testid="apps-view-list"
                  >
                    List
                  </button>
                </div>
                <button className="btn btn-primary btn-sm" onClick={() => setEditingApp({})}>
                  + Add Application
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => setShowCsvPanel(!showCsvPanel)}>
                  {showCsvPanel ? 'Close CSV Import' : 'Import CSV'}
                </button>
                {onNavigate && (
                  <button type="button" className="btn btn-ghost btn-xs" onClick={() => onNavigate('settings')}>
                    LinkedIn Sync →
                  </button>
                )}
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    downloadTextFile(
                      `applications-${todayIso}.csv`,
                      serializeApplicationsToCsv(visibleApps),
                      'text/csv;charset=utf-8'
                    )
                  }
                >
                  Export CSV
                </button>
                <button className="btn btn-ghost btn-sm" onClick={onExportJson}>
                  Export JSON
                </button>
              </div>
            </div>

            <div className="mvp-filters-row" style={{ marginTop: '12px' }}>
              <input
                type="search"
                placeholder="Search company, role, source, notes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                data-testid="apps-search-input"
              />
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="all">All Statuses</option>
                {APPLICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>{st}</option>
                ))}
              </select>
              <label className="mvp-check-row">
                <input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} />
                <span>Show archived</span>
              </label>

              {viewMode === 'sheet' && (
                <>
                  <button
                    type="button"
                    className={`btn btn-xs ${showColumnFilters ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setShowColumnFilters((p) => !p)}
                    data-testid="toggle-col-filters-btn"
                  >
                    Column Filters{activeColFilterCount > 0 ? ` (${activeColFilterCount})` : ''}
                  </button>
                  {activeColFilterCount > 0 && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => setColumnFilters({})}
                      data-testid="clear-col-filters-btn"
                    >
                      Clear column filters
                    </button>
                  )}
                  <div className="sheet-col-picker-wrap" ref={colPickerRef}>
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => setColumnMenuOpen((p) => !p)}
                      aria-expanded={columnMenuOpen}
                      data-testid="column-visibility-btn"
                    >
                      Columns ({activeColumns.length}/{SPREADSHEET_COLUMNS.length}) ▾
                    </button>
                    {columnMenuOpen && (
                      <div className="sheet-col-picker-popover" data-testid="column-visibility-menu">
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <strong style={{ fontSize: '12px' }}>Visible Columns</strong>
                          <button
                            type="button"
                            className="btn btn-ghost btn-xs"
                            onClick={() => setColumnMenuOpen(false)}
                          >
                            Done
                          </button>
                        </div>
                        {SPREADSHEET_COLUMNS.map((col) => (
                          <label key={col.id} className="mvp-check-row" style={{ fontSize: '12px' }}>
                            <input
                              type="checkbox"
                              checked={visibleColIds.includes(col.id)}
                              onChange={() => toggleColumnVisibility(col.id)}
                            />
                            <span>{col.label}</span>
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* PRD §6.1 Pipeline Stage Summary Strip */}
            <div className="mvp-pill-row" style={{ marginTop: '10px' }} data-testid="pipeline-stage-bar">
              {APPLICATION_PIPELINE_STAGES.map((stage) => {
                const count = stageCounts[stage.id] || 0;
                const active = statusFilter === stage.id;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    className={`btn btn-xs ${active ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setStatusFilter(active ? 'all' : stage.id)}
                  >
                    {stage.label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* DUPLICATE ACTIVE REQUISITION GUARD */}
          {reapplyConflict && (
            <div className="mvp-banner mvp-banner-warn" data-testid="duplicate-active-banner">
              <div>
                <strong>One active record per requisition enforced:</strong>{' '}
                You already have an active record for{' '}
                <strong>{reapplyConflict.existing.company} — {reapplyConflict.existing.role}</strong> ({reapplyConflict.existing.status}).
                Edit the existing application or archive/close it before starting a reapplication.
              </div>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-xs"
                  onClick={() => {
                    setEditingApp(reapplyConflict.existing);
                    setReapplyConflict(null);
                  }}
                >
                  Edit Existing Record
                </button>
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => setReapplyConflict(null)}>
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* FOLLOW-UP REMINDERS */}
          {followUpsDue.length > 0 && (
            <div className="mvp-banner mvp-banner-info">
              <div>
                <strong>Follow-ups due ({followUpsDue.length}):</strong>{' '}
                {followUpsDue.map((f) => `${f.company} (${f.followUpDate})`).join(', ')}
              </div>
            </div>
          )}

          {/* CSV IMPORT PANEL */}
          {showCsvPanel && (
            <div className="card" data-testid="csv-import-panel">
              <div className="card-header-row">
                <h3>Import Applications from CSV</h3>
                <button
                  className="btn btn-ghost btn-xs"
                  onClick={() =>
                    downloadTextFile('applications-template.csv', APPLICATIONS_CSV_TEMPLATE, 'text/csv;charset=utf-8')
                  }
                >
                  Download CSV Template
                </button>
              </div>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginTop: '10px', alignItems: 'center' }}>
                <input type="file" accept=".csv,text/csv" onChange={handleCsvFileUpload} data-testid="csv-file-input" />
                <span className="mvp-muted-note">Or paste CSV below:</span>
              </div>
              <textarea
                rows={4}
                placeholder="Paste CSV rows with headers..."
                style={{ width: '100%', marginTop: '8px' }}
                onChange={(e) => handleLoadCsvText(e.target.value)}
              />

              {csvMatrix.length > 0 && (
                <div style={{ marginTop: '12px' }}>
                  <h4>Column Mapping</h4>
                  <div className="mvp-form-grid">
                    {['company', 'role', 'jobUrl', 'location', 'dateApplied', 'status', 'source', 'followUpDate', 'notes'].map((field) => (
                      <label key={field} className="mvp-field">
                        <span>{field}</span>
                        <select
                          value={csvMapping[field] ?? ''}
                          onChange={(e) =>
                            setCsvMapping((prev) => ({
                              ...prev,
                              [field]: e.target.value === '' ? undefined : Number(e.target.value)
                            }))
                          }
                        >
                          <option value="">-- unmapped --</option>
                          {csvMatrix[0].map((header, idx) => (
                            <option key={idx} value={idx}>{header}</option>
                          ))}
                        </select>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {csvPreview && (
                <div style={{ marginTop: '12px' }}>
                  <div className="mvp-muted-note">
                    Preview: <strong>{csvPreview.rows.length}</strong> rows · Valid: <strong>{csvPreview.validCount}</strong> ·
                    Errors: <strong>{csvPreview.errorCount}</strong> · Duplicates (skipped, never overwritten):{' '}
                    <strong>{csvPreview.duplicateCount}</strong>
                  </div>
                  <div className="mvp-table-wrap" style={{ marginTop: '8px' }}>
                    <table className="mvp-table">
                      <thead>
                        <tr>
                          <th>Row</th>
                          <th>Company</th>
                          <th>Role</th>
                          <th>Status</th>
                          <th>Applied Date</th>
                          <th>Validation</th>
                        </tr>
                      </thead>
                      <tbody>
                        {csvPreview.rows.map((r) => (
                          <tr key={r.rowNumber}>
                            <td>{r.rowNumber}</td>
                            <td>{r.record.company}</td>
                            <td>{r.record.role}</td>
                            <td>{r.record.status}</td>
                            <td>{r.record.dateApplied || '—'}</td>
                            <td>
                              {!r.valid ? (
                                <span className="mvp-badge mvp-badge-likely_ineligible">{r.errors.join('; ')}</span>
                              ) : r.isDuplicate ? (
                                <span className="mvp-badge mvp-badge-warn">Duplicate (will skip)</span>
                              ) : (
                                <span className="mvp-badge mvp-badge-likely_eligible">Ready</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <button
                    className="btn btn-primary btn-sm"
                    style={{ marginTop: '10px' }}
                    onClick={handleConfirmCsvImport}
                  >
                    Import Valid Non-Duplicate Rows
                  </button>
                </div>
              )}
            </div>
          )}

          {/* ADD / EDIT FORM */}
          {editingApp && (
            <form onSubmit={handleSaveApplication} className="card" data-testid="application-form">
              <h3>{editingApp.id ? 'Edit Application' : 'Add Application'}</h3>
              <div className="mvp-form-grid">
                <label className="mvp-field">
                  <span>Company *</span>
                  <input name="company" defaultValue={editingApp.company || ''} required />
                </label>
                <label className="mvp-field">
                  <span>Role *</span>
                  <input name="role" defaultValue={editingApp.role || ''} required />
                </label>
                <label className="mvp-field">
                  <span>Job URL</span>
                  <input name="jobUrl" defaultValue={editingApp.jobUrl || ''} />
                </label>
                <label className="mvp-field">
                  <span>Location</span>
                  <input name="location" defaultValue={editingApp.location || ''} />
                </label>
                <label className="mvp-field">
                  <span>Employment Type</span>
                  <select name="employmentType" defaultValue={editingApp.employmentType || 'full_time'}>
                    <option value="full_time">Full-time</option>
                    <option value="internship">Internship</option>
                    <option value="apprenticeship">Apprenticeship</option>
                    <option value="contract">Contract</option>
                    <option value="other">Other</option>
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Internship / PPO Evidence</span>
                  <select name="internshipPpoStatus" defaultValue={editingApp.internshipPpoStatus || 'Unverified'}>
                    {PPO_EVIDENCE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Status</span>
                  <select name="status" defaultValue={editingApp.status || 'Saved'}>
                    {APPLICATION_STATUSES.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Verification Level</span>
                  <select name="verificationLevel" defaultValue={editingApp.verificationLevel || 'unverified'}>
                    <option value="unverified">unverified</option>
                    <option value="link_checked">link_checked</option>
                    <option value="manually_confirmed">manually_confirmed</option>
                    <option value="auto_verified">auto_verified</option>
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Eligibility Result</span>
                  <select name="eligibilityResult" defaultValue={editingApp.eligibilityResult || 'unclear'}>
                    <option value="likely_eligible">likely_eligible</option>
                    <option value="unclear">unclear</option>
                    <option value="likely_ineligible">likely_ineligible</option>
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Salary Status</span>
                  <select name="salaryStatus" defaultValue={editingApp.salaryStatus || 'unknown'}>
                    <option value="unknown">unknown</option>
                    <option value="disclosed">disclosed</option>
                    <option value="ask_recruiter">ask_recruiter</option>
                  </select>
                </label>
                <label className="mvp-field">
                  <span>Salary Range (if disclosed)</span>
                  <input name="salaryRange" defaultValue={editingApp.salaryRange || ''} />
                </label>
                <label className="mvp-field">
                  <span>Date Saved</span>
                  <input name="dateSaved" type="date" defaultValue={editingApp.dateSaved || todayIso} />
                </label>
                <label className="mvp-field">
                  <span>Date Applied</span>
                  <input name="dateApplied" type="date" defaultValue={editingApp.dateApplied || ''} />
                </label>
                <label className="mvp-field">
                  <span>Deadline</span>
                  <input name="deadline" type="date" defaultValue={editingApp.deadline || ''} />
                </label>
                <label className="mvp-field">
                  <span>Follow-up Date</span>
                  <input name="followUpDate" type="date" defaultValue={editingApp.followUpDate || ''} />
                </label>
                <label className="mvp-field">
                  <span>Resume Version (for Quality count)</span>
                  <input name="resumeVersion" defaultValue={editingApp.resumeVersion || ''} placeholder="e.g. Data_Analyst_v3.pdf" />
                </label>
                <label className="mvp-field">
                  <span>Referral / Contact</span>
                  <input name="referralContact" defaultValue={editingApp.referralContact || ''} />
                </label>
                <label className="mvp-field">
                  <span>Source</span>
                  <input name="source" defaultValue={editingApp.source || ''} placeholder="Official portal / LinkedIn" />
                </label>
                <label className="mvp-field">
                  <span>Next Action</span>
                  <input name="nextAction" defaultValue={editingApp.nextAction || ''} />
                </label>
              </div>

              <div className="mvp-pill-row" style={{ marginTop: '10px' }}>
                <label className="mvp-check-row">
                  <input name="customisedResume" type="checkbox" defaultChecked={Boolean(editingApp.customisedResume)} />
                  <span>Customised resume</span>
                </label>
                <label className="mvp-check-row">
                  <input name="tailoredCoverLetter" type="checkbox" defaultChecked={Boolean(editingApp.tailoredCoverLetter)} />
                  <span>Tailored cover letter</span>
                </label>
                <label className="mvp-check-row">
                  <input name="referralRequested" type="checkbox" defaultChecked={Boolean(editingApp.referralRequested)} />
                  <span>Referral requested</span>
                </label>
              </div>

              <label className="mvp-field" style={{ marginTop: '8px' }}>
                <span>Company Research Note (required for Quality Application)</span>
                <textarea name="companyResearchNote" rows={2} defaultValue={editingApp.companyResearchNote || ''} placeholder="One meaningful line on product, team, or interview focus..." />
              </label>
              <label className="mvp-field" style={{ marginTop: '8px' }}>
                <span>Notes</span>
                <textarea name="notes" rows={2} defaultValue={editingApp.notes || ''} />
              </label>

              <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                <button type="submit" className="btn btn-primary btn-sm">Save Application</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditingApp(null)}>Cancel</button>
              </div>
            </form>
          )}

          {/* BULK ACTION BAR (SPREADSHEET SELECTION) */}
          {viewMode === 'sheet' && visibleSelectedIds.length > 0 && (
            <div className="sheet-bulk-bar" data-testid="sheet-bulk-actions">
              <div style={{ fontSize: '12.5px' }}>
                <strong>{visibleSelectedIds.length}</strong> row(s) selected
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <select
                  aria-label="Bulk status target"
                  value={bulkStatusTarget}
                  onChange={(e) => setBulkStatusTarget(e.target.value)}
                  style={{ padding: '4px 8px', fontSize: '12px' }}
                >
                  {APPLICATION_STATUSES.map((st) => (
                    <option key={st} value={st}>{st}</option>
                  ))}
                </select>
                <button
                  type="button"
                  className="btn btn-primary btn-xs"
                  onClick={handleBulkStatusApply}
                  data-testid="bulk-apply-status-btn"
                >
                  Apply Status
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={() => handleBulkArchive(true)}
                  data-testid="bulk-archive-btn"
                >
                  Archive Selected
                </button>
                {showArchived && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-xs"
                    onClick={() => handleBulkArchive(false)}
                  >
                    Restore Selected
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-xs"
                  onClick={handleExportSelectedCsv}
                  data-testid="bulk-export-btn"
                >
                  Export Selected
                </button>
                <button type="button" className="btn btn-ghost btn-xs" onClick={() => setSelectedIds([])}>
                  Clear Selection
                </button>
              </div>
            </div>
          )}

          {/* PIPELINE: SPREADSHEET (DEFAULT) | KANBAN | LIST */}
          {visibleApps.length === 0 || (filteredApps.length === 0 && viewMode !== 'sheet') ? (
            <div className="card mvp-empty">
              No applications match your filter. Save a job from <strong>Jobs</strong>, click <strong>+ Add Application</strong>, or <strong>Import CSV</strong>.
            </div>
          ) : (() => {
            if (viewMode === 'sheet') {
              return (
                <div className="sheet-table-wrap" data-testid="applications-spreadsheet">
                  <table className="sheet-table" aria-label="Applications spreadsheet">
                    <thead>
                      <tr>
                        <th className="sheet-sticky-check" style={{ width: '38px' }}>
                          <input
                            type="checkbox"
                            aria-label="Select all applications"
                            checked={allVisibleSelected}
                            onChange={toggleSelectAll}
                          />
                        </th>
                        {activeColumns.map((col) => {
                          const isSorted = sortConfig.key === col.id;
                          const sortArrow = isSorted ? (sortConfig.direction === 'asc' ? ' ▲' : ' ▼') : '';
                          const isCompany = col.id === 'company';
                          return (
                            <th
                              key={col.id}
                              className={isCompany ? 'sheet-sticky-company' : undefined}
                              style={{ width: `${columnWidths[col.id] || col.defaultWidth}px` }}
                            >
                              <div className="sheet-th-inner">
                                {col.sortable ? (
                                  <button
                                    type="button"
                                    className="sheet-sort-btn"
                                    onClick={() => toggleSort(col.id)}
                                    data-testid={`sheet-sort-${col.id}`}
                                  >
                                    <span>{col.label}{sortArrow}</span>
                                  </button>
                                ) : (
                                  <span>{col.label}</span>
                                )}
                                <span
                                  className="sheet-col-resizer"
                                  role="separator"
                                  aria-orientation="vertical"
                                  aria-label={`Resize ${col.label} column`}
                                  onMouseDown={(e) => startResizeColumn(col.id, e)}
                                />
                              </div>
                            </th>
                          );
                        })}
                      </tr>
                      {showColumnFilters && (
                        <tr className="sheet-filter-row" data-testid="sheet-filter-row">
                          <th className="sheet-sticky-check" />
                          {activeColumns.map((col) => {
                            const isCompany = col.id === 'company';
                            return (
                              <th key={`flt-${col.id}`} className={isCompany ? 'sheet-sticky-company' : undefined}>
                                {!col.filterable ? null : col.id === 'status' ? (
                                  <select
                                    className="sheet-filter-input"
                                    aria-label="Column filter Status"
                                    value={columnFilters.status || 'all'}
                                    onChange={(e) => setColumnFilters((p) => ({ ...p, status: e.target.value }))}
                                  >
                                    <option value="all">All</option>
                                    {APPLICATION_STATUSES.map((st) => (
                                      <option key={st} value={st}>{st}</option>
                                    ))}
                                  </select>
                                ) : col.id === 'quality' ? (
                                  <select
                                    className="sheet-filter-input"
                                    aria-label="Column filter Quality"
                                    value={columnFilters.quality || 'all'}
                                    onChange={(e) => setColumnFilters((p) => ({ ...p, quality: e.target.value }))}
                                  >
                                    <option value="all">All</option>
                                    <option value="yes">Yes</option>
                                    <option value="no">No</option>
                                  </select>
                                ) : (
                                  <input
                                    type="search"
                                    className="sheet-filter-input"
                                    aria-label={`Column filter ${col.label}`}
                                    placeholder={`Filter ${col.label.toLowerCase()}...`}
                                    value={columnFilters[col.id] || ''}
                                    onChange={(e) =>
                                      setColumnFilters((p) => ({ ...p, [col.id]: e.target.value }))
                                    }
                                  />
                                )}
                              </th>
                            );
                          })}
                        </tr>
                      )}
                    </thead>
                    <tbody>
                      {filteredApps.length === 0 ? (
                        <tr>
                          <td colSpan={activeColumns.length + 1} className="mvp-muted-note" style={{ padding: '16px', textAlign: 'center' }}>
                            No applications match your active filters.
                          </td>
                        </tr>
                      ) : filteredApps.map((app) => {
                        const isSelected = visibleSelectedIds.includes(app.id);
                        const isOverdue = followUpDueIds.has(app.id);
                        return (
                          <tr
                            key={app.id}
                            className={`mvp-app-row sheet-row ${isSelected ? 'sheet-row-selected' : ''} ${isOverdue ? 'sheet-row-overdue' : ''}`}
                            data-testid={`app-item-${app.id}`}
                          >
                            <td className="sheet-sticky-check">
                              <input
                                type="checkbox"
                                aria-label={`Select ${app.company} ${app.role}`}
                                checked={isSelected}
                                onChange={() => toggleSelectRow(app.id)}
                              />
                            </td>
                            {activeColumns.map((col) => (
                              <td
                                key={`${app.id}-${col.id}`}
                                className={col.id === 'company' ? 'sheet-sticky-company' : undefined}
                              >
                                {renderSpreadsheetCell(app, col)}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            }

            const renderAppCard = (app, isKanban = false) => {
              const qEval = qualityById.get(app.id) || evaluateQualityApplication(app);
              const dup = isDuplicateApplication(
                app,
                applications.filter(
                  (other) => other.id !== app.id && !other.reapplicationOf && app.reapplicationOf !== other.id
                )
              );
              const linkedAssessments = assessments.filter((x) => x.applicationId === app.id);
              const linkedInterviews = interviews.filter((x) => x.applicationId === app.id);
              const isTerminal = OUTCOME_TERMINAL_STATUSES.has(app.status);

              return (
                <div key={app.id} className="card mvp-app-row" data-testid={`app-item-${app.id}`}>
                  <div className={isKanban ? 'mvp-stack' : 'mvp-job-top'} style={isKanban ? { gap: '8px' } : undefined}>
                    <div style={{ minWidth: 0 }}>
                      <div className="mvp-job-title-row">
                        <strong>{app.company}</strong>
                        <span>{isKanban ? app.role : `— ${app.role}`}</span>
                        {app.attemptNumber > 1 && (
                          <span className="mvp-badge mvp-badge-neutral">Attempt #{app.attemptNumber}</span>
                        )}
                        {app.confirmationStatus === 'user_confirmed' && (
                          <span className="mvp-badge mvp-badge-likely_eligible">Submitted ✓</span>
                        )}
                        {qEval.isQuality ? (
                          <span className="mvp-badge mvp-badge-likely_eligible">Quality ✓</span>
                        ) : (
                          <span className="mvp-badge mvp-badge-neutral" title={qEval.missing.join(' | ')}>
                            Not Quality ({qEval.missing.length})
                          </span>
                        )}
                        {app.employmentType === 'internship' && (
                          <span className="mvp-badge mvp-badge-neutral">
                            PPO: {app.internshipPpoStatus || 'Unverified'}
                          </span>
                        )}
                        {dup && <span className="mvp-badge mvp-badge-warn">Duplicate match</span>}
                        {app.archived && <span className="mvp-badge mvp-badge-neutral">Archived</span>}
                      </div>
                      <div className="mvp-muted-note" style={{ fontSize: '12px', marginTop: '4px' }}>
                        Applied: {app.dateApplied || 'Not yet'} · Follow-up: {app.followUpDate || '—'} · Source: {app.source || '—'}
                        {!isKanban && ` · Verification: ${app.verificationLevel || 'unverified'}`}
                        {app.referralContact ? ` · Contact: ${app.referralContact}` : ''}
                      </div>
                      {app.nextAction && (
                        <div className="mvp-muted-note" style={{ fontSize: '12px' }}>
                          Next: <strong>{app.nextAction}</strong>
                        </div>
                      )}
                      {!isKanban && !qEval.isQuality && (
                        <div className="mvp-muted-note">Quality criteria missing: {qEval.missing[0]}</div>
                      )}
                    </div>

                    <div className="mvp-job-actions" style={isKanban ? { justifyContent: 'flex-start' } : undefined}>
                      {app.jobUrl && (
                        <a
                          className="btn btn-ghost btn-xs"
                          href={app.jobUrl}
                          target="_blank"
                          rel="noreferrer"
                          onClick={() => setPendingApplyTarget({ application: app })}
                          data-testid={`app-apply-link-${app.id}`}
                        >
                          Apply Link ↗
                        </a>
                      )}
                      <select
                        aria-label={`Status for ${app.company} ${app.role}`}
                        value={app.status}
                        style={isKanban ? { maxWidth: '100%' } : undefined}
                        onChange={(e) => {
                          const nextStatus = e.target.value;
                          const nowIso = new Date().toISOString();
                          mutateState((draft) => {
                            transitionApplicationStatusInDraft(draft, app.id, nextStatus, { nowIso });
                          });
                        }}
                      >
                        {APPLICATION_STATUSES.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => setInspectedAppId(app.id)}
                        data-testid={`app-details-btn-${app.id}`}
                      >
                        Process ({linkedAssessments.length} OA · {linkedInterviews.length} Int)
                      </button>
                      {isTerminal && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-xs"
                          data-testid={`reapply-btn-${app.id}`}
                          onClick={() => {
                            mutateState((draft) => {
                              createReapplicationInDraft(draft, app.id);
                            });
                            addToast(`Recorded new reapplication attempt for ${app.company} (prior history preserved)`, 'success');
                          }}
                        >
                          Reapply
                        </button>
                      )}
                      <button className="btn btn-ghost btn-xs" onClick={() => setEditingApp(app)}>
                        Edit
                      </button>
                      <button
                        className="btn btn-ghost btn-xs"
                        onClick={() =>
                          mutateState((draft) => {
                            const target = draft.applications.find((x) => x.id === app.id);
                            if (target) target.archived = !target.archived;
                          })
                        }
                      >
                        {app.archived ? 'Restore' : 'Archive'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            };

            if (viewMode === 'kanban' && statusFilter === 'all') {
              return (
                <div className="kanban-board" data-testid="applications-kanban-board">
                  {KANBAN_COLUMNS.map((col) => {
                    const colApps = filteredApps.filter((a) => col.statuses.has(a.status));
                    return (
                      <div key={col.id} className="kanban-col" data-testid={`kanban-col-${col.id}`}>
                        <div className="kanban-col-head">
                          <span>{col.label}</span>
                          <span className="mvp-badge mvp-badge-neutral">{colApps.length}</span>
                        </div>
                        {colApps.length === 0 ? (
                          <div className="mvp-muted-note" style={{ fontSize: '11.5px', padding: '6px 2px' }}>
                            No roles in {col.label}.
                          </div>
                        ) : (
                          colApps.map((a) => renderAppCard(a, true))
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            }

            return (
              <div className="mvp-stack" data-testid="applications-list-view">
                {filteredApps.map((a) => renderAppCard(a, false))}
              </div>
            );
          })()}
        </>
      )}

      {/* RIGHT-SIDE ROW DETAILS & PROCESS DRAWER */}
      <SlideOverDrawer
        open={Boolean(inspectedApp)}
        onClose={() => setInspectedAppId(null)}
        title={inspectedApp ? `${inspectedApp.company} — ${inspectedApp.role}` : 'Application Details'}
        subtitle={
          inspectedApp
            ? `${inspectedApp.status} · Applied: ${inspectedApp.dateApplied || 'Not yet'} · Follow-up: ${inspectedApp.followUpDate || '—'}`
            : ''
        }
        width="540px"
        testId="app-details-drawer"
      >
        {inspectedApp &&
          (() => {
            const qEval = qualityById.get(inspectedApp.id) || evaluateQualityApplication(inspectedApp);
            const linkedAssessments = assessments.filter((x) => x.applicationId === inspectedApp.id);
            const linkedInterviews = interviews.filter((x) => x.applicationId === inspectedApp.id);
            const detailTab = detailTabByApp[inspectedApp.id] || 'assessments';
            const isTerminal = OUTCOME_TERMINAL_STATUSES.has(inspectedApp.status);

            return (
              <div className="mvp-stack" data-testid={`app-process-panel-${inspectedApp.id}`}>
                <div className="mvp-elig-box">
                  <div className="mvp-job-title-row">
                    <span className={`mvp-badge ${qEval.isQuality ? 'mvp-badge-likely_eligible' : 'mvp-badge-neutral'}`}>
                      {qEval.isQuality ? 'Quality ✓' : `Not Quality (${qEval.missing.length} missing)`}
                    </span>
                    {inspectedApp.confirmationStatus === 'user_confirmed' && (
                      <span className="mvp-badge mvp-badge-likely_eligible">Submitted ✓</span>
                    )}
                    {inspectedApp.employmentType === 'internship' && (
                      <span className="mvp-badge mvp-badge-neutral">
                        PPO: {inspectedApp.internshipPpoStatus || 'Unverified'}
                      </span>
                    )}
                  </div>
                  <div className="mvp-muted-note" style={{ marginTop: '6px' }}>
                    Location: <strong>{inspectedApp.location || '—'}</strong> · Source:{' '}
                    <strong>{inspectedApp.source || '—'}</strong> · Salary:{' '}
                    <strong>{inspectedApp.salaryRange || 'Unknown'}</strong>
                  </div>
                  {!qEval.isQuality && (
                    <div className="mvp-muted-note" style={{ marginTop: '4px' }}>
                      Missing for Quality: {qEval.missing.join(' · ')}
                    </div>
                  )}
                  <div className="mvp-pill-row" style={{ marginTop: '8px' }}>
                    {inspectedApp.jobUrl && (
                      <a
                        className="btn btn-ghost btn-xs"
                        href={inspectedApp.jobUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => setPendingApplyTarget({ application: inspectedApp })}
                      >
                        Apply Link ↗
                      </a>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() => {
                        setEditingApp(inspectedApp);
                        setInspectedAppId(null);
                      }}
                    >
                      Edit Full Record
                    </button>
                    {isTerminal && (
                      <button
                        type="button"
                        className="btn btn-ghost btn-xs"
                        onClick={() => {
                          mutateState((draft) => {
                            createReapplicationInDraft(draft, inspectedApp.id);
                          });
                          addToast(`Recorded new reapplication attempt for ${inspectedApp.company} (prior history preserved)`, 'success');
                        }}
                      >
                        Reapply
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost btn-xs"
                      onClick={() =>
                        mutateState((draft) => {
                          const target = draft.applications.find((x) => x.id === inspectedApp.id);
                          if (target) target.archived = !target.archived;
                        })
                      }
                    >
                      {inspectedApp.archived ? 'Restore' : 'Archive'}
                    </button>
                  </div>
                </div>

                <div className="mvp-pill-row">
                  <button
                    type="button"
                    className={`btn btn-xs ${detailTab === 'assessments' ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setDetailTabByApp((p) => ({ ...p, [inspectedApp.id]: 'assessments' }))}
                  >
                    Assessments ({linkedAssessments.length})
                  </button>
                  <button
                    type="button"
                    className={`btn btn-xs ${detailTab === 'interviews' ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setDetailTabByApp((p) => ({ ...p, [inspectedApp.id]: 'interviews' }))}
                  >
                    Interviews ({linkedInterviews.length})
                  </button>
                  <button
                    type="button"
                    className={`btn btn-xs ${detailTab === 'history' ? 'btn-primary' : 'btn-ghost'}`}
                    onClick={() => setDetailTabByApp((p) => ({ ...p, [inspectedApp.id]: 'history' }))}
                  >
                    Stage History ({(inspectedApp.statusHistory || []).length})
                  </button>
                </div>

                {detailTab === 'assessments' && (
                  <div>
                    <form
                      className="mvp-form-grid"
                      data-testid={`assessment-form-${inspectedApp.id}`}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = e.target;
                        mutateState((draft) => {
                          upsertAssessmentInDraft(draft, {
                            applicationId: inspectedApp.id,
                            type: f.type.value.trim() || 'Online Assessment',
                            platform: f.platform.value.trim(),
                            dueDate: f.dueDate.value,
                            status: f.asmtStatus.value,
                            topics: f.topics.value,
                            nextAction: f.nextAction.value.trim()
                          });
                        });
                        f.reset();
                        addToast('Assessment saved ✓', 'success');
                      }}
                    >
                      <input name="type" placeholder="Type (e.g. OA / Take-home)" defaultValue="Online Assessment" />
                      <input name="platform" placeholder="Platform (HackerRank, Codility...)" />
                      <input name="dueDate" type="date" title="Due date" />
                      <select name="asmtStatus" defaultValue="Scheduled">
                        <option value="Scheduled">Scheduled</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Submitted">Submitted</option>
                        <option value="Cleared">Cleared</option>
                        <option value="Not Cleared">Not Cleared</option>
                      </select>
                      <input name="topics" placeholder="Topics (comma-separated: SQL, Arrays)" />
                      <input name="nextAction" placeholder="Next action" />
                      <button type="submit" className="btn btn-primary btn-xs">+ Log Assessment</button>
                    </form>
                    {linkedAssessments.length > 0 && (
                      <ul className="mvp-task-list" style={{ marginTop: '8px' }}>
                        {linkedAssessments.map((asmt) => (
                          <li key={asmt.id} style={{ fontSize: '12px' }}>
                            <strong>{asmt.type}</strong> ({asmt.platform || 'Platform —'}) · Due: {asmt.dueDate || '—'} ·{' '}
                            Status: <strong>{asmt.status}</strong>
                            {asmt.topics?.length ? ` · Topics: ${asmt.topics.join(', ')}` : ''}
                            {asmt.nextAction ? ` · Next: ${asmt.nextAction}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {detailTab === 'interviews' && (
                  <div>
                    <form
                      className="mvp-form-grid"
                      data-testid={`interview-form-${inspectedApp.id}`}
                      onSubmit={(e) => {
                        e.preventDefault();
                        const f = e.target;
                        mutateState((draft) => {
                          upsertInterviewInDraft(draft, {
                            applicationId: inspectedApp.id,
                            round: f.round.value.trim() || 'Technical Round 1',
                            scheduledAt: f.scheduledAt.value,
                            topics: f.topics.value,
                            outcome: f.outcome.value,
                            selfAssessment: f.selfAssessment.value.trim(),
                            feedback: f.feedback.value.trim(),
                            nextAction: f.nextAction.value.trim()
                          });
                        });
                        f.reset();
                        addToast('Interview logged ✓', 'success');
                      }}
                    >
                      <input name="round" placeholder="Round (e.g. Technical Round 1)" defaultValue="Technical Round 1" />
                      <input name="scheduledAt" type="date" title="Interview date" />
                      <input name="topics" placeholder="Topics tested (comma-separated)" />
                      <select name="outcome" defaultValue="Pending">
                        <option value="Pending">Outcome: Pending</option>
                        <option value="Advanced">Advanced</option>
                        <option value="Offer">Offer</option>
                        <option value="Rejected">Rejected</option>
                      </select>
                      <input name="selfAssessment" placeholder="Self-assessment (what went well / gaps)" />
                      <input name="feedback" placeholder="Feedback received" />
                      <input name="nextAction" placeholder="Next action / prep follow-up" />
                      <button type="submit" className="btn btn-primary btn-xs">+ Log Interview</button>
                    </form>
                    {linkedInterviews.length > 0 && (
                      <ul className="mvp-task-list" style={{ marginTop: '8px' }}>
                        {linkedInterviews.map((intv) => (
                          <li key={intv.id} style={{ fontSize: '12px' }}>
                            <strong>{intv.round}</strong> · Date: {intv.scheduledAt || '—'} · Outcome: <strong>{intv.outcome}</strong>
                            {intv.topics?.length ? ` · Topics: ${intv.topics.join(', ')}` : ''}
                            {intv.selfAssessment ? ` · Self: ${intv.selfAssessment}` : ''}
                            {intv.feedback ? ` · Feedback: ${intv.feedback}` : ''}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {detailTab === 'history' && (
                  <div>
                    {Array.isArray(inspectedApp.statusHistory) && inspectedApp.statusHistory.length > 0 ? (
                      <ul className="mvp-task-list">
                        {inspectedApp.statusHistory.map((h, idx) => (
                          <li key={`${inspectedApp.id}-h-${idx}`} style={{ fontSize: '12px' }}>
                            <strong>{h.status}</strong> · {String(h.changedAt || '').slice(0, 10)}
                            {h.note ? ` — ${h.note}` : ''}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="mvp-muted-note">No prior stage transitions logged yet.</div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
      </SlideOverDrawer>

      <ApplyConfirmationDialog
        target={pendingApplyTarget}
        onCancel={() => setPendingApplyTarget(null)}
        onConfirm={(payload) => {
          mutateState((draft) => {
            confirmExternalSubmissionInDraft(draft, {
              applicationId: payload.application?.id,
              resumeVersion: payload.resumeVersion,
              referralContact: payload.referralContact,
              notes: payload.notes
            });
          });
          setPendingApplyTarget(null);
          addToast(`Confirmed submission for ${payload.application?.company || 'application'} ✓`, 'success');
        }}
      />
    </div>
  );
}
