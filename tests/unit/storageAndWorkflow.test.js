import { describe, expect, it } from 'vitest';
import {
  LEGACY_BACKUP_KEY,
  MAX_UNSAVED_JD_BYTES,
  STORAGE_KEY_2027,
  createInitialState,
  daysUntilTarget,
  loadState2027,
  migrateLegacyExportInto2027,
  prepareJobDescriptionForStorage,
  pruneOrphanedUnsavedDescriptions,
  readJobDescription,
  saveLegacyBackupNamespace,
  saveState2027,
  shouldShowExportReminder,
  shouldShowWelcomeBack
} from '../../src/utils/storage';
import { generateHackathonsIcs } from '../../src/utils/ics';

describe('LocalStorage safety, compression, migration & reminders (§15, §3)', () => {
  it('truncates unsaved JDs above 15 KB and compresses/decompresses cleanly', () => {
    const longJd = 'A'.repeat(MAX_UNSAVED_JD_BYTES + 2000);
    const unsaved = prepareJobDescriptionForStorage(longJd, false);
    expect(unsaved.truncated).toBe(true);
    expect(unsaved.byteLength).toBe(MAX_UNSAVED_JD_BYTES);

    const restored = readJobDescription({ jobDescriptionCompressed: unsaved.compressed });
    expect(restored.length).toBe(MAX_UNSAVED_JD_BYTES);

    const saved = prepareJobDescriptionForStorage(longJd, true);
    expect(saved.truncated).toBe(false);
    expect(saved.byteLength).toBe(longJd.length);
  });

  it('prunes orphaned unsaved JDs older than 30 days without touching applied jobs', () => {
    const oldIso = new Date(Date.now() - 40 * 86400000).toISOString();
    const state = createInitialState();
    state.jobs = [
      {
        id: 'j-unsaved-old',
        company: 'OldCo',
        title: 'Analyst',
        applicationStatus: 'Discovered',
        lastChecked: oldIso,
        jobDescriptionCompressed: prepareJobDescriptionForStorage('Old JD', false).compressed
      },
      {
        id: 'j-applied-old',
        company: 'AppliedCo',
        title: 'ML Eng',
        applicationStatus: 'Applied',
        lastChecked: oldIso,
        jobDescriptionCompressed: prepareJobDescriptionForStorage('Applied JD', true).compressed
      }
    ];
    state.applications = [{ id: 'app-1', jobId: 'j-applied-old', status: 'Applied' }];

    const { state: pruned, prunedCount } = pruneOrphanedUnsavedDescriptions(state);
    expect(prunedCount).toBe(1);
    expect(readJobDescription(pruned.jobs[0])).toBe('');
    expect(readJobDescription(pruned.jobs[1])).toBe('Applied JD');
  });

  it('handles QuotaExceededError gracefully when saving state', () => {
    const throwingStorage = {
      setItem: () => {
        const err = new Error('QuotaExceededError');
        err.name = 'QuotaExceededError';
        throw err;
      }
    };
    const res = saveState2027(createInitialState(), throwingStorage);
    expect(res.ok).toBe(false);
    expect(res.quotaExceeded).toBe(true);
    expect(res.error).toContain('quota exceeded');
  });

  it('preserves legacy keys in legacy_backup and migrates legacy exports explicitly', () => {
    const mem = new Map();
    const mockStorage = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      get length() {
        return mem.size;
      },
      key: (i) => Array.from(mem.keys())[i] ?? null
    };

    mockStorage.setItem(
      'placementOS.v2',
      JSON.stringify({
        companies: [{ id: 'c1', companyName: 'TestCorp', role: 'Analyst', status: 'applied', notes: 'portal' }],
        referralOutreach: [{ id: 'r1', contactName: 'Alex', companyName: 'TestCorp', referred: true }],
        dsaProblems: [{ id: 'd1', problem: 'Two Sum', platform: 'LeetCode', status: 'solved' }]
      })
    );

    const backup = saveLegacyBackupNamespace(mockStorage);
    expect(mockStorage.getItem(LEGACY_BACKUP_KEY)).toBeTruthy();
    expect(mockStorage.getItem('placementOS.v2')).toBeTruthy();

    const migrated = migrateLegacyExportInto2027(backup, createInitialState());
    expect(migrated.applications).toHaveLength(1);
    expect(migrated.applications[0].company).toBe('TestCorp');
    expect(migrated.outreach).toHaveLength(1);
    expect(migrated.preparation.dsaLogs).toHaveLength(1);

    saveState2027(migrated, mockStorage);
    const reloaded = loadState2027(mockStorage);
    expect(reloaded.applications[0].company).toBe('TestCorp');
    expect(mockStorage.getItem(STORAGE_KEY_2027)).toBeTruthy();
  });

  it('evaluates >48h welcome-back, >48h or 10+ mutations export reminder, and dynamic countdown', () => {
    const now = new Date('2026-12-10T10:00:00Z');
    expect(shouldShowWelcomeBack('2026-12-07T00:00:00Z', now)).toBe(true);
    expect(shouldShowWelcomeBack('2026-12-09T12:00:00Z', now)).toBe(false);

    expect(shouldShowExportReminder({ lastExportAt: null }, now)).toBe(true);
    // 58h since last export (>48h threshold) -> true
    expect(shouldShowExportReminder({ lastExportAt: '2026-12-08T00:00:00Z', mutationsSinceLastExport: 0 }, now)).toBe(true);
    // 34h since last export (<48h) and <10 mutations -> false
    expect(shouldShowExportReminder({ lastExportAt: '2026-12-09T00:00:00Z', mutationsSinceLastExport: 3 }, now)).toBe(false);
    // 34h since last export (<48h) but 10 mutations -> true
    expect(shouldShowExportReminder({ lastExportAt: '2026-12-09T00:00:00Z', mutationsSinceLastExport: 10 }, now)).toBe(true);

    expect(daysUntilTarget('2027-02-01', new Date('2027-01-31T12:00:00'))).toBe(1);
  });

  it('generates valid .ics calendar output only for verified events with deadlines', () => {
    const ics = generateHackathonsIcs([
      {
        id: 'ev1',
        name: 'Verified Challenge',
        official_url: 'https://example.org/hack',
        eligibility: '2027 batch',
        registration_deadline: '2027-01-10',
        status: 'open',
        last_verified: '2026-12-03'
      },
      {
        id: 'ev2',
        name: 'Unverified Challenge',
        registration_deadline: '2027-01-15',
        status: 'unknown',
        last_verified: null
      }
    ]);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('SUMMARY:Verified Challenge — Registration Deadline');
    expect(ics).toContain('DTSTART;VALUE=DATE:20270110');
    expect(ics).not.toContain('Unverified Challenge');
  });
});
