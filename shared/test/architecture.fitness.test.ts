import { existsSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { CHANNEL_CATALOG } from '#product/channelCatalog.js';
import { createTestDb } from './pgTestDb.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');

const BANNED_FILENAMES = new Set([
  'utils.ts',
  'util.ts',
  'helpers.ts',
  'helper.ts',
  'misc.ts',
  'common.ts',
  'shared.ts',
]);
const CAMEL_CASE_TS_RE = /^[a-z][a-zA-Z0-9]*(\.test)?\.ts$/;
const MIGRATION_SQL_RE = /^[0-9]{5}_[a-z0-9_]+\.sql$/;
const RAW_SQL_DML_RE =
  /\b(SELECT\s+(?!1\b)[\s\S]{1,80}\bFROM\b|INSERT\s+INTO\b|UPDATE\s+[a-z_]+\.[a-z_]+\s+SET\b|DELETE\s+FROM\b)/i;

async function walkFiles(dir: string, exts: readonly string[]): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir, { withFileTypes: true });
  const out: string[] = [];
  for (const entry of entries) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name.startsWith('.')) {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walkFiles(full, exts)));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      out.push(full);
    }
  }
  return out;
}

describe('Architecture, Security, Naming, Env & Docs Fitness Functions', () => {
  it('Law 1 (PostgreSQL Security): enforces FORCE RLS, owner, security_invoker views, and least-privilege grants across all migrations', async () => {
    const ctx = await createTestDb();
    try {
      // Every table in domain schemas MUST have RLS + FORCE RLS + owner resale_migrator
      const tables = await ctx.pool.query<{
        schemaname: string;
        tablename: string;
        tableowner: string;
        relrowsecurity: boolean;
        relforcerowsecurity: boolean;
      }>(`
        SELECT t.schemaname, t.tablename, t.tableowner, c.relrowsecurity, c.relforcerowsecurity
        FROM pg_tables t
        JOIN pg_namespace n ON n.nspname = t.schemaname
        JOIN pg_class c ON c.relnamespace = n.oid AND c.relname = t.tablename
        WHERE t.schemaname IN ('inventory', 'listings', 'negotiation', 'channels')
        ORDER BY t.schemaname, t.tablename
      `);
      expect(tables.rows.length).toBeGreaterThan(15);
      for (const row of tables.rows) {
        expect(row.tableowner, `${row.schemaname}.${row.tablename} owner`).toBe('resale_migrator');
        expect(row.relrowsecurity, `${row.schemaname}.${row.tablename} ENABLE RLS`).toBe(true);
        expect(row.relforcerowsecurity, `${row.schemaname}.${row.tablename} FORCE RLS`).toBe(true);
      }

      // Every view MUST have WITH (security_invoker = true)
      const views = await ctx.pool.query<{
        nspname: string;
        relname: string;
        reloptions: string[] | null;
      }>(`
        SELECT n.nspname, c.relname, c.reloptions
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE c.relkind = 'v'
          AND n.nspname IN ('core', 'inventory', 'listings', 'negotiation', 'channels')
      `);
      expect(views.rows.length).toBeGreaterThan(0);
      for (const view of views.rows) {
        expect(view.reloptions ?? [], `${view.nspname}.${view.relname} security_invoker`).toContain(
          'security_invoker=true',
        );
      }

      // Least-privilege grants: NocoDB cannot DELETE items; webhook_ingestor cannot SELECT credentials/inbound_webhooks
      const forbiddenGrants = await ctx.pool.query<{
        grantee: string;
        table_schema: string;
        table_name: string;
        privilege_type: string;
      }>(`
        SELECT grantee, table_schema, table_name, privilege_type
        FROM information_schema.role_table_grants
        WHERE (grantee = 'nocodb_tenant_group' AND table_schema = 'inventory' AND table_name = 'items' AND privilege_type = 'DELETE')
           OR (grantee = 'webhook_ingestor' AND table_schema = 'channels' AND table_name = 'credentials')
           OR (grantee = 'webhook_ingestor' AND table_schema = 'channels' AND table_name = 'inbound_webhooks' AND privilege_type IN ('SELECT', 'UPDATE', 'DELETE'))
      `);
      expect(forbiddenGrants.rows).toEqual([]);

      // Schema <-> Kysely core.tenants contract check (display_name NOT NULL, updated_at present)
      const tenantCols = await ctx.pool.query<{ column_name: string; is_nullable: string }>(`
        SELECT column_name, is_nullable
        FROM information_schema.columns
        WHERE table_schema = 'core' AND table_name = 'tenants'
      `);
      const byCol = new Map(tenantCols.rows.map((r) => [r.column_name, r.is_nullable]));
      expect(byCol.get('display_name')).toBe('NO');
      expect(byCol.get('updated_at')).toBe('NO');

      // SQL core.channels <-> TypeScript CHANNEL_CATALOG parity check
      const dbChannels = await ctx.pool.query<{
        id: string;
        tier: number;
        default_mode: string;
        binding_mode: string;
      }>(`SELECT id, tier, default_mode, binding_mode FROM core.channels ORDER BY id`);
      const catalogEntries = Object.values(CHANNEL_CATALOG).sort((a, b) =>
        a.channel.localeCompare(b.channel),
      );
      expect(dbChannels.rows).toEqual(
        catalogEntries.map((c) => ({
          id: c.channel,
          tier: c.tier,
          default_mode: c.defaultMode,
          binding_mode: c.bindingMode,
        })),
      );
    } finally {
      await ctx.pool.close();
    }
  });

  it('Law 2 (Vertical-Slice Structure & Naming): enforces domain layout, camelCase filenames, zero dumping-ground names, and unique migration prefixes', async () => {
    const domainsDir = path.join(REPO_ROOT, 'domains');
    const domains = (await readdir(domainsDir, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name);
    expect(domains.length).toBeGreaterThanOrEqual(4);

    for (const domain of domains) {
      const base = path.join(domainsDir, domain);
      for (const req of ['SPEC.md', 'features', 'migrations', 'src/index.ts', 'test']) {
        expect(existsSync(path.join(base, req)), `domains/${domain}/${req} must exist`).toBe(true);
      }
    }

    const srcRoots = [
      path.join(REPO_ROOT, 'shared/src'),
      ...domains.map((d) => path.join(domainsDir, d, 'src')),
      path.join(REPO_ROOT, 'apps'),
    ];
    for (const root of srcRoots) {
      const tsFiles = await walkFiles(root, ['.ts']);
      for (const file of tsFiles) {
        if (file.endsWith('.integration.test.ts')) continue;
        const baseName = path.basename(file);
        const rel = path.relative(REPO_ROOT, file);
        expect(BANNED_FILENAMES.has(baseName.toLowerCase()), `Banned filename: ${rel}`).toBe(false);
        expect(CAMEL_CASE_TS_RE.test(baseName), `Non-camelCase source filename: ${rel}`).toBe(true);
      }
    }

    const sqlFiles = [
      ...(await walkFiles(path.join(REPO_ROOT, 'shared/migrations'), ['.sql'])),
      ...(await walkFiles(domainsDir, ['.sql'])),
    ];
    const prefixes = new Set<string>();
    for (const file of sqlFiles) {
      const baseName = path.basename(file);
      expect(MIGRATION_SQL_RE.test(baseName), `Invalid migration filename: ${baseName}`).toBe(true);
      const prefix = baseName.slice(0, 5);
      expect(prefixes.has(prefix), `Duplicate migration sequence prefix ${prefix}`).toBe(false);
      prefixes.add(prefix);
    }
  });

  it('Law 3 (Prickles A5 Thin Handlers): forbids raw SQL DML inside apps/*/src/**', async () => {
    const appFiles = (await walkFiles(path.join(REPO_ROOT, 'apps'), ['.ts'])).filter(
      (f) => f.includes(`${path.sep}src${path.sep}`) && !f.endsWith('.test.ts'),
    );
    expect(appFiles.length).toBeGreaterThan(0);
    for (const file of appFiles) {
      const content = await readFile(file, 'utf8');
      const rel = path.relative(REPO_ROOT, file);
      expect(RAW_SQL_DML_RE.test(content), `Raw SQL DML found in app shell ${rel}`).toBe(false);
    }
  });

  it('Law 4 (Env & Compose Parity): every required variable in docker-compose.yml exists in .env.example', async () => {
    const compose = await readFile(path.join(REPO_ROOT, 'docker-compose.yml'), 'utf8');
    const envExample = await readFile(path.join(REPO_ROOT, '.env.example'), 'utf8');
    const definedKeys = new Set(
      envExample
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((line) => line.length > 0 && !line.startsWith('#'))
        .map((line) => line.split('=')[0]?.trim() ?? ''),
    );
    const requiredVars = new Set<string>();
    for (const match of compose.matchAll(/\$\{([A-Z0-9_]+):\?/g)) {
      if (match[1]) requiredVars.add(match[1]);
    }
    expect(requiredVars.size).toBeGreaterThan(0);
    for (const key of requiredVars) {
      expect(definedKeys.has(key), `Missing ${key} in .env.example`).toBe(true);
    }
  });

  it('Law 5 (Doc Link & Command Freshness): every relative Markdown link resolves and every documented npm script exists', async () => {
    const rootDocs = [
      'README.md',
      'ARCHITECTURE.md',
      'CONTRIBUTING.md',
      'AGENTS.md',
      'SECURITY.md',
    ].map((f) => path.join(REPO_ROOT, f));
    const mdFiles = [
      ...rootDocs,
      ...(await walkFiles(path.join(REPO_ROOT, 'docs'), ['.md'])),
      ...(await walkFiles(path.join(REPO_ROOT, 'domains'), ['.md'])),
    ].filter((f) => existsSync(f));

    expect(mdFiles.length).toBeGreaterThan(10);
    expect(await collectBrokenDocLinks(mdFiles)).toEqual([]);

    const pkg = JSON.parse(await readFile(path.join(REPO_ROOT, 'package.json'), 'utf8')) as {
      scripts?: Record<string, string>;
    };
    const validScripts = new Set(Object.keys(pkg.scripts ?? {}));
    const missingScripts = await collectMissingNpmScripts(rootDocs, validScripts);
    expect(missingScripts).toEqual([]);
  });

  it('Law 6 (Functional Core / Imperative Shell): every domain src/ contains only canonical layers (core, repo, services, optional adapters/legacy) plus index.ts and types.ts', async () => {
    const allowedDirs = new Set(['core', 'repo', 'services', 'adapters', 'legacy']);
    const allowedRootFiles = new Set(['index.ts', 'types.ts']);
    const domainsDir = path.join(REPO_ROOT, 'domains');
    const domains = (await readdir(domainsDir, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name);

    for (const domain of domains) {
      const srcDir = path.join(domainsDir, domain, 'src');
      const entries = await readdir(srcDir, { withFileTypes: true });
      const dirNames = new Set(entries.filter((e) => e.isDirectory()).map((e) => e.name));
      for (const required of ['core', 'repo', 'services']) {
        expect(dirNames.has(required), `domains/${domain}/src/${required}/ must exist`).toBe(true);
      }
      for (const entry of entries) {
        if (entry.isDirectory()) {
          expect(
            allowedDirs.has(entry.name),
            `Unexpected layer folder domains/${domain}/src/${entry.name}/`,
          ).toBe(true);
        } else {
          expect(
            allowedRootFiles.has(entry.name),
            `Flat source file domains/${domain}/src/${entry.name} must live in core/, repo/, adapters/, or services/`,
          ).toBe(true);
        }
      }
    }
  });

  it('Law 7 (Anti-Bloat Docs Budget): caps all root hand-written docs individually & in aggregate and requires @generated markers', async () => {
    const caps: ReadonlyArray<readonly [string, number]> = [
      ['README.md', 120],
      ['AGENTS.md', 150],
      ['ARCHITECTURE.md', 100],
      ['CONTRIBUTING.md', 80],
      ['SECURITY.md', 40],
    ];
    let totalRootLines = 0;
    for (const [file, maxLines] of caps) {
      const count = (await readFile(path.join(REPO_ROOT, file), 'utf8')).split('\n').length;
      totalRootLines += count;
      expect(count, `${file} exceeds anti-bloat cap (${maxLines} lines)`).toBeLessThanOrEqual(
        maxLines,
      );
    }
    expect(
      totalRootLines,
      'Total root hand-written docs exceed aggregate budget (400 lines)',
    ).toBeLessThanOrEqual(400);

    const archDiagram = await readFile(
      path.join(REPO_ROOT, 'docs/architecture/dependency-graph.md'),
      'utf8',
    );
    expect(archDiagram.startsWith('<!-- @generated')).toBe(true);
    expect(existsSync(path.join(REPO_ROOT, 'docs/api/README.md'))).toBe(true);
  });
});

function isRelativeDocTarget(target: string): boolean {
  if (!target || target.startsWith('#')) return false;
  return !/^(https?:|mailto:)/i.test(target);
}

async function collectMissingNpmScripts(
  mdFiles: readonly string[],
  validScripts: ReadonlySet<string>,
): Promise<string[]> {
  const missing: string[] = [];
  for (const mdFile of mdFiles) {
    const content = await readFile(mdFile, 'utf8');
    for (const match of content.matchAll(/\bnpm run ([a-z0-9:_-]+)\b/g)) {
      const script = match[1];
      if (script && !validScripts.has(script)) {
        missing.push(`${path.relative(REPO_ROOT, mdFile)} -> npm run ${script}`);
      }
    }
  }
  return missing;
}

async function collectBrokenDocLinks(mdFiles: readonly string[]): Promise<string[]> {
  const broken: string[] = [];
  for (const mdFile of mdFiles) {
    const withoutCode = (await readFile(mdFile, 'utf8')).replaceAll(/```[\s\S]*?```/g, '');
    for (const match of withoutCode.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      const target = match[1]?.trim() ?? '';
      if (!isRelativeDocTarget(target)) continue;
      const cleanPath = target.split('#')[0] ?? '';
      if (!cleanPath) continue;
      const resolved = path.resolve(path.dirname(mdFile), cleanPath);
      if (!(await stat(resolved).catch(() => null))) {
        broken.push(`${path.relative(REPO_ROOT, mdFile)} -> ${target}`);
      }
    }
  }
  return broken;
}
