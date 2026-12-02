import { describe, expect, it } from 'vitest';
import {
  buildCsvImportPreview,
  inferColumnMapping,
  parseCsvMatrix,
  serializeApplicationsToCsv,
  serializeOutreachToCsv
} from '../../src/utils/csv';
import { evaluateQualityApplication, isSubmittedApplication } from '../../src/utils/quality';

describe('CSV import validation, duplicate detection & export (§5)', () => {
  it('parses quoted CSV fields and infers common headers', () => {
    const csv = [
      'Company,Role,Job URL,Location,Application Date,Status,Source,Follow-up Date,Notes',
      '"Acme, Inc.",Data Analyst,https://acme.test/jobs/1,Bengaluru,2026-12-01,Applied,LinkedIn,2026-12-08,"Tailored, v1"'
    ].join('\n');

    const matrix = parseCsvMatrix(csv);
    expect(matrix).toHaveLength(2);
    expect(matrix[1][0]).toBe('Acme, Inc.');

    const mapping = inferColumnMapping(matrix[0]);
    const preview = buildCsvImportPreview(matrix, mapping, []);
    expect(preview.validCount).toBe(1);
    expect(preview.errorCount).toBe(0);
    expect(preview.duplicateCount).toBe(0);
    expect(preview.rows[0].record.company).toBe('Acme, Inc.');
  });

  it('flags invalid dates, invalid statuses, and duplicate records without overwriting', () => {
    const csv = [
      'Company,Role,Job URL,Location,Application Date,Status,Source,Follow-up Date,Notes',
      'Sample Co,Backend Dev,https://sample.test/1,Pune,2026-13-40,BogusStage,Portal,,bad date and status',
      'Existing Co,Data Engineer,https://existing.test/9,Remote,2026-12-01,Applied,Portal,,duplicate url'
    ].join('\n');

    const existing = [
      { company: 'Existing Co', role: 'Data Engineer', jobUrl: 'https://existing.test/9/' }
    ];
    const matrix = parseCsvMatrix(csv);
    const preview = buildCsvImportPreview(matrix, inferColumnMapping(matrix[0]), existing);

    expect(preview.errorCount).toBe(1);
    expect(preview.rows[0].errors.length).toBeGreaterThanOrEqual(2);
    expect(preview.duplicateCount).toBe(1);
    expect(preview.rows[1].isDuplicate).toBe(true);
  });

  it('serializes applications and outreach contacts to CSV', () => {
    const appCsv = serializeApplicationsToCsv([
      { company: 'TestCo', role: 'Analyst', status: 'Applied', notes: 'Line 1' }
    ]);
    expect(appCsv).toContain('Company,Role,Job URL');
    expect(appCsv).toContain('TestCo,Analyst');

    const outCsv = serializeOutreachToCsv([
      { name: 'Riya', company: 'TestCo', contactType: 'KIIT alumni', stage: 'Connected' }
    ]);
    expect(outCsv).toContain('Name,Company,Role');
    expect(outCsv).toContain('Riya,TestCo');
  });
});

describe('Quality-application definition (§17)', () => {
  const validApp = {
    status: 'Applied',
    verificationLevel: 'manually_confirmed',
    resumeVersion: 'DA_v2.pdf',
    customisedResume: true,
    tailoredCoverLetter: false,
    referralRequested: false,
    companyResearchNote: 'Reviewed Q3 data platform architecture blog.'
  };

  it('counts an application as quality only when all 5 criteria pass', () => {
    expect(evaluateQualityApplication(validApp).isQuality).toBe(true);
  });

  it('rejects Saved jobs from both submitted and quality counts', () => {
    const saved = { ...validApp, status: 'Saved' };
    expect(isSubmittedApplication(saved)).toBe(false);
    expect(evaluateQualityApplication(saved).isQuality).toBe(false);
  });

  it('rejects unverified jobs or missing research note / resume version', () => {
    expect(evaluateQualityApplication({ ...validApp, verificationLevel: 'unverified' }).isQuality).toBe(false);
    expect(evaluateQualityApplication({ ...validApp, resumeVersion: '' }).isQuality).toBe(false);
    expect(evaluateQualityApplication({ ...validApp, companyResearchNote: '' }).isQuality).toBe(false);
    expect(
      evaluateQualityApplication({
        ...validApp,
        customisedResume: false,
        tailoredCoverLetter: false,
        referralRequested: false
      }).isQuality
    ).toBe(false);
  });
});
