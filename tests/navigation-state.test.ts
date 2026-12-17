import assert from 'node:assert/strict';
import test from 'node:test';

import { isNavItemActive, normalizePathname } from '../src/components/layout/navigation-state';

test('normalizePathname strips trailing slashes while preserving root', () => {
  assert.equal(normalizePathname('/'), '/');
  assert.equal(normalizePathname(''), '/');
  assert.equal(normalizePathname('/series/'), '/series');
  assert.equal(normalizePathname('/series///'), '/series');
});

test('isNavItemActive handles empty, root, exact, nested, and taxonomy routes', () => {
  assert.equal(isNavItemActive('', '/'), false);
  assert.equal(isNavItemActive('/', '/'), true);
  assert.equal(isNavItemActive('/series/', '/'), false);

  assert.equal(isNavItemActive('/series/', '/series/'), true);
  assert.equal(isNavItemActive('/series/java-core/', '/series/'), true);
  assert.equal(isNavItemActive('/series-extra/', '/series/'), false);

  assert.equal(isNavItemActive('/categories/', '/categories/'), true);
  assert.equal(isNavItemActive('/categories/java/', '/categories/'), true);
  assert.equal(isNavItemActive('/tags/', '/categories/'), true);
  assert.equal(isNavItemActive('/tags/jvm/', '/categories/'), true);
  assert.equal(isNavItemActive('/tags-extra/', '/categories/'), false);

  assert.equal(isNavItemActive('/blog/01-why-redis-is-fast/', '/series/'), false);
  assert.equal(isNavItemActive('/blog/01-why-redis-is-fast/', '/'), false);
  assert.equal(isNavItemActive('/blog/01-why-redis-is-fast/', '/series/', '/series/'), true);
  assert.equal(isNavItemActive('/blog/01-why-redis-is-fast/', '/archives/', '/series/'), false);
  assert.equal(isNavItemActive('/blog/standalone-post/', '/archives/', '/archives/'), true);
});
