import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isLoginOrBotGatedHost,
  isPrivateOrUnsafeHost,
  validatePublicJobUrl
} from '../../api/fetch-job.js';

function walkCodeFiles(dirPath) {
  const files = [];
  if (!fs.existsSync(dirPath)) return files;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) files.push(...walkCodeFiles(full));
    else if (/\.(js|jsx|mjs)$/.test(entry.name)) files.push(full);
  }
  return files;
}

describe('Unit 12 — Security, SSRF, XSS, and Workflow Least-Privilege Audit', () => {
  it('blocks private/SSRF hosts and login-gated platforms in serverless URL helper', () => {
    for (const host of ['localhost', '127.0.0.1', '10.0.0.5', '169.254.169.254', '172.16.0.1', '192.168.1.10', 'svc.internal']) {
      expect(isPrivateOrUnsafeHost(host), `Expected private host blocked: ${host}`).toBe(true);
    }
    expect(validatePublicJobUrl('http://169.254.169.254/latest/meta-data/').ok).toBe(false);
    expect(validatePublicJobUrl('ftp://example.com/file').ok).toBe(false);

    for (const domain of ['www.linkedin.com', 'naukri.com', 'internshala.com', 'unstop.com', 'glassdoor.co.in']) {
      expect(isLoginOrBotGatedHost(domain), `Expected gated domain blocked: ${domain}`).toBe(true);
    }
    expect(validatePublicJobUrl('https://boards.greenhouse.io/razorpaysoftwareprivatelimited/jobs/1').ok).toBe(true);
  });

  it('contains zero unsafe HTML injection or dynamic eval sinks in src/ or api/', () => {
    const root = process.cwd();
    const files = [...walkCodeFiles(path.join(root, 'src')), ...walkCodeFiles(path.join(root, 'api'))];
    const dangerous = [/dangerouslySetInnerHTML/, /\.innerHTML\s*=/, /\.outerHTML\s*=/, /\beval\s*\(/, /new Function\s*\(/];
    for (const f of files) {
      const content = fs.readFileSync(f, 'utf8');
      for (const re of dangerous) {
        expect(content, `Unsafe sink ${re} found in ${f}`).not.toMatch(re);
      }
    }
  });

  it('keeps scheduled fetch workflow scoped to least-privilege contents: write only', () => {
    const yml = fs.readFileSync(path.join(process.cwd(), '.github/workflows/fetch-jobs.yml'), 'utf8');
    expect(yml).toContain('contents: write');
    expect(yml).not.toMatch(/write-all|issues:\s*write|pull-requests:\s*write|packages:\s*write/);
  });
});
