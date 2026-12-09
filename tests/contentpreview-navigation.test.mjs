import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync('apps/contentpreview/components/ysabel-workspace.tsx', 'utf8');
const styles = readFileSync('apps/contentpreview/styles.css', 'utf8');

test('navigation removes comparison and standalone publication calendar without removing Notes or Occasions', () => {
  const nav = source.slice(source.indexOf('  const navItems:'), source.indexOf('  const moreItems'));
  for (const section of ['feed', 'media', 'occasions', 'notes', 'captions', 'archive']) assert.ok(nav.includes(`value: '${section}'`));
  for (const section of ['calendar', 'versions']) {
    assert.ok(!nav.includes(`value: '${section}'`));
    assert.ok(!source.includes(`section === '${section}'`));
  }
  assert.ok(!source.includes('Publication rhythm'));
  assert.ok(!source.includes('concept-compare'));
  assert.ok(source.includes('notes-calendar-grid'));
  assert.ok(source.includes('notes-history'));
  assert.ok(source.includes('const updateNote ='));
  assert.ok(source.includes('<OccasionsCalendar />'));
});

test('mobile puts labeled primary destinations below the workspace and keeps viewer access limited', () => {
  const nav = source.slice(source.indexOf('export function WorkspaceNavigation('), source.indexOf('const AssetVisual'));
  for (const label of ['Grid', 'Stories', 'Library', 'Notes', 'Captions']) assert.ok(nav.includes(`mobileLabel: '${label}'`));
  assert.match(nav, /filter\(item => canOpenSection\(role, item\.value\)\)/);
  assert.match(source, /section === 'feed' \|\| section === 'review' \|\| \(role === 'ereza' \? section === 'ereza' : section === 'stories'\)/);
  assert.match(nav, /!viewer && <div className="rail-more"/);
  assert.match(nav, /DropdownMenuContent side="top"/);
  assert.match(nav, /preloadSection\(value\);\s*onNavigate\(value\)/);
  assert.match(styles, /\.workspace \{ grid-row: 2;/);
  assert.match(styles, /\.rail \{\s+grid-row: 3;/);
  assert.match(styles, /64px \+ env\(safe-area-inset-bottom\)/);
});
