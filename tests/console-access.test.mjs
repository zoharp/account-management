// Console screen access (1.19.0) — who opens which screen, and which gate each route keeps.
// Run: npm test   (node:test, no framework; Node 24 imports the .ts file directly)
// Validation: SRS-924.1 / VER-924.1 in traceability-matrix validation/ (module CMP).

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { SCREEN_ACCESS, ACCESS_ORDER, can } = await import('../src/lib/console-access-key.ts');

const ADMIN_ONLY = ['staff', 'credits', 'environment'];
const LIMITED = ['view', 'change', 'create', 'ask_paul'];
const src = (p) => readFileSync(join(root, 'src', p), 'utf8');

test('Staff, Credits and Environment need Admin; every other screen opens at View', () => {
  for (const [screen, need] of Object.entries(SCREEN_ACCESS)) {
    assert.equal(need, ADMIN_ONLY.includes(screen) ? 'admin' : 'view', screen);
  }
  assert.equal(Object.keys(SCREEN_ACCESS).length, 13);
});

test('every limited level sees the same ten screens; Admin sees all thirteen', () => {
  const open = Object.keys(SCREEN_ACCESS).filter((s) => !ADMIN_ONLY.includes(s)).sort();
  for (const level of LIMITED) {
    const sees = Object.keys(SCREEN_ACCESS).filter((s) => can(level, SCREEN_ACCESS[s])).sort();
    assert.deepEqual(sees, open, level);
  }
  assert.equal(Object.keys(SCREEN_ACCESS).filter((s) => can('admin', SCREEN_ACCESS[s])).length, 13);
  for (const s of Object.keys(SCREEN_ACCESS)) assert.equal(can(null, SCREEN_ACCESS[s]), false, `no access → ${s}`);
});

test('levels are nested: View ⊂ Change ⊂ Create ⊂ Ask Paul ⊂ Admin', () => {
  assert.deepEqual([...ACCESS_ORDER], ['view', 'change', 'create', 'ask_paul', 'admin']);
  assert.equal(can('view', 'change'), false);
  assert.equal(can('change', 'view'), true);
  assert.equal(can('ask_paul', 'admin'), false);
});

test('every screen page is guarded by requireConsolePage with its own name', () => {
  for (const screen of Object.keys(SCREEN_ACCESS)) {
    const page = src(`app/${screen}/page.tsx`);
    if (screen === 'accounts') {
      assert.match(page, /getConsoleUser\(\)/, 'accounts page needs a console user');
      continue;
    }
    assert.match(page, new RegExp(`requireConsolePage\\('${screen}'\\)`), screen);
    assert.doesNotMatch(page, /isConsoleAdmin/, `${screen} still has the old admin-only check`);
  }
});

/** The guard each handler calls, in file order: 'view' | 'change' | … | 'ADMIN' (requirePlatformStaff). */
function guards(route) {
  return [...src(`app/api/${route}/route.ts`).matchAll(/await (requireAccess\('(\w+)'\)|requirePlatformStaff\(\))/g)]
    .map((m) => m[2] ?? 'ADMIN');
}

test('opened screens: reads at View, customer-facing writes at Change, deck links at any level', () => {
  const expect = {
    usage: ['view'],
    presentations: ['view'],
    'presentations/links': ['view', 'view'],
    website: ['view'],
    security: ['view'],
    notices: ['view', 'change'],
    'audit-log': ['view'],
    handbook: ['view'],
    iso27001: ['view'],
    'iso27001/[id]': ['change'],
    'iso27001/[id]/notes': ['view'],
    'iso27001/runs': ['view', 'change'],
    'iso27001/runs/[id]': ['view'],
  };
  for (const [route, want] of Object.entries(expect)) assert.deepEqual(guards(route), want, route);
});

test('Staff, Credits, Environment, delete and move stay Orcanos-admin only', () => {
  for (const route of ['staff', 'staff/[id]', 'settings/credits', 'settings/credit-limits',
    'settings/trace-environment/test', 'accounts/delete', 'accounts/move']) {
    const g = guards(route);
    assert.ok(g.length > 0 && g.every((x) => x === 'ADMIN'), `${route}: ${g}`);
  }
  // GET ?summary=1 feeds the sidebar banner for everyone; the full read and the switch are admin.
  const env = src('app/api/settings/trace-environment/route.ts');
  assert.match(env, /summary \? await requireAccess\('view'\) : await requirePlatformStaff\(\)/);
  assert.equal(guards('settings/trace-environment').at(-1), 'ADMIN');
});
