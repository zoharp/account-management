// Presentations "From" column (1.21.0) — country codes from trace deck views shown as names.
// Run: npm test
import test from 'node:test';
import assert from 'node:assert/strict';

const { countryNames } = await import('../src/lib/country.ts');

test('list of codes → sorted names, duplicates dropped', () => {
  assert.equal(countryNames(['US', 'DE', 'de']), 'Germany, United States');
});

test('comma string (deck by_viewer) works the same', () => {
  assert.equal(countryNames('IL,DE'), 'Germany, Israel');
});

test('nothing / junk → empty, so the UI shows —', () => {
  assert.equal(countryNames(undefined), '');
  assert.equal(countryNames(null), '');
  assert.equal(countryNames([]), '');
  assert.equal(countryNames(['', '(unknown)', 'XYZ']), '');
});
