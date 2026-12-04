import LZString from 'lz-string';

export const MAX_UNSAVED_JD_BYTES = 15 * 1024;

export function prepareJobDescriptionForStorage(rawText, isSavedOrApplied) {
  const text = String(rawText || '');
  if (!text) return { compressed: '', truncated: false, byteLength: 0 };

  let working = text;
  let truncated = false;

  if (!isSavedOrApplied && working.length > MAX_UNSAVED_JD_BYTES) {
    working = working.slice(0, MAX_UNSAVED_JD_BYTES);
    truncated = true;
  }

  return {
    compressed: LZString.compressToUTF16(working),
    truncated,
    byteLength: working.length
  };
}

export function readJobDescription(job) {
  if (!job) return '';
  if (job.jobDescriptionCompressed) {
    const decompressed = LZString.decompressFromUTF16(job.jobDescriptionCompressed);
    if (decompressed !== null && decompressed !== undefined) return decompressed;
  }
  return job.jobDescription || '';
}
