import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  checkEnvFile,
  checkMasterKey,
  type DoctorCheckResult,
  type DoctorStatus,
} from './doctorEnvChecks.js';
import { checkNtfyEnv } from './doctorNtfyCheck.js';

export type { DoctorCheckResult };

export interface DoctorOptions {
  repoRoot: string;
  ciMode?: boolean;
  nodeVersion?: string;
  hasCommand?: (cmd: string) => boolean;
}

const CLI_TOOLS = [
  ['docker', 'docker', 'Install Docker Desktop / Docker Engine for Compose deployment'],
  ['gitleaks', 'gitleaks', 'Install locally for pre-commit secret scans: brew install gitleaks'],
  ['vale', 'vale', 'Install Vale for prose bloat linting: brew install vale'],
  ['lychee', 'lychee', 'Install Lychee for link checking: brew install lychee'],
] as const;

/**
 * Runs deterministic developer & homelab operator preflight checks with actionable remediation steps.
 */
export async function runDoctorChecks(options: DoctorOptions): Promise<DoctorCheckResult[]> {
  const hasCommand = options.hasCommand ?? (() => false);
  const checks: DoctorCheckResult[] = [
    await checkNodeVersion(options.repoRoot, options.nodeVersion ?? process.version),
    existsSync(path.join(options.repoRoot, 'node_modules'))
      ? { name: 'dependencies', status: 'pass', detail: 'node_modules installed' }
      : {
          name: 'dependencies',
          status: 'fail',
          detail: 'node_modules missing',
          fix: 'Run: npm ci',
        },
    checkGitHooks(options.repoRoot),
    ...CLI_TOOLS.map(([name, cmd, hint]) => checkCliTool(name, cmd, hint, hasCommand)),
  ];

  if (!options.ciMode) {
    checks.push(
      await checkEnvFile(options.repoRoot),
      await checkMasterKey(options.repoRoot),
      await checkNtfyEnv(options.repoRoot),
    );
  }
  return checks;
}

const STATUS_BADGE: Readonly<Record<DoctorStatus, string>> = {
  pass: 'PASS',
  warn: 'WARN',
  fail: 'FAIL',
};

export function formatDoctorReport(results: readonly DoctorCheckResult[]): string {
  const lines = ['Resale Platform — Environment Doctor', ''];
  for (const r of results) {
    lines.push(`[${STATUS_BADGE[r.status]}] ${r.name}: ${r.detail}`);
    if (r.fix) lines.push(`       Fix: ${r.fix}`);
  }
  const fails = results.filter((r) => r.status === 'fail').length;
  const warns = results.filter((r) => r.status === 'warn').length;
  lines.push('', `Summary: ${results.length} checks (${fails} failed, ${warns} warnings)`);
  return `${lines.join('\n')}\n`;
}

function parseMajorVersion(raw: string): number {
  return Number(raw.trim().replace(/^v/i, '').split('.')[0]);
}

function failNodeVersion(detail: string, fix: string): DoctorCheckResult {
  return { name: 'node-version', status: 'fail', detail, fix };
}

async function checkNodeVersion(
  repoRoot: string,
  currentVersion: string,
): Promise<DoctorCheckResult> {
  let rawRequired: string;
  try {
    rawRequired = await readFile(path.join(repoRoot, '.node-version'), 'utf8');
  } catch {
    return failNodeVersion(
      '.node-version file missing or unreadable',
      'Restore .node-version at repository root (e.g. 24)',
    );
  }
  const requiredMajor = parseMajorVersion(rawRequired);
  const actualMajor = parseMajorVersion(currentVersion);
  if (!Number.isFinite(requiredMajor) || requiredMajor <= 0) {
    return failNodeVersion(
      `.node-version contains invalid major version: "${rawRequired.trim()}"`,
      'Set .node-version to a valid major version number (e.g. 24)',
    );
  }
  if (Number.isFinite(actualMajor) && actualMajor >= requiredMajor) {
    return {
      name: 'node-version',
      status: 'pass',
      detail: `Node ${currentVersion} (>= ${requiredMajor})`,
    };
  }
  return failNodeVersion(
    `Node ${currentVersion} is below required major ${requiredMajor}`,
    `Install Node ${requiredMajor}+ (e.g. fnm use ${requiredMajor} or nvm use ${requiredMajor})`,
  );
}

function usesGithooksFolder(repoRoot: string): boolean {
  const result = spawnSync('git', ['config', '--get', 'core.hooksPath'], {
    cwd: repoRoot,
    encoding: 'utf8',
  });
  const configured = String(result.stdout).trim() === '.githooks';
  return configured && existsSync(path.join(repoRoot, '.githooks', 'pre-commit'));
}

function checkGitHooks(repoRoot: string): DoctorCheckResult {
  const hookPath = path.join(repoRoot, '.git', 'hooks', 'pre-commit');
  if (existsSync(hookPath) || usesGithooksFolder(repoRoot)) {
    return { name: 'lefthook', status: 'pass', detail: 'Git pre-commit hook installed' };
  }
  return {
    name: 'lefthook',
    status: 'warn',
    detail: 'Git hooks not installed',
    fix: 'Run: bash scripts/installHooks.sh',
  };
}

function checkCliTool(
  name: string,
  cmd: string,
  installHint: string,
  hasCommand: (cmd: string) => boolean,
): DoctorCheckResult {
  return hasCommand(cmd)
    ? { name, status: 'pass', detail: `${cmd} found in PATH` }
    : { name, status: 'warn', detail: `${cmd} not found in PATH`, fix: installHint };
}
