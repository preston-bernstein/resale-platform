import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { formatDoctorReport, runDoctorChecks } from './doctor.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(
  __dirname,
  __dirname.includes(`${path.sep}dist${path.sep}`) ? '../../../..' : '../../..',
);

function commandExists(cmd: string): boolean {
  try {
    execFileSync('which', [cmd], { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

const ciMode = process.argv.includes('--ci');
const results = await runDoctorChecks({ repoRoot, ciMode, hasCommand: commandExists });
process.stdout.write(formatDoctorReport(results));
if (results.some((r) => r.status === 'fail')) {
  process.exitCode = 1;
}
