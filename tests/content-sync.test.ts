import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pruneContent, syncContent } from '../src/utils/content-sync';

test('syncContent indexes once, skips casing duplicates, and scans both .md and .mdx files', async () => {
  const root = await mkdtemp(join(tmpdir(), 'blog-sync-test-'));
  try {
    await mkdir(join(root, 'src/content/blog/nested'), { recursive: true });
    await mkdir(join(root, 'src/content/tags'), { recursive: true });
    await mkdir(join(root, 'src/content/categories'), { recursive: true });

    await writeFile(
      join(root, 'src/content/tags/Java.json'),
      JSON.stringify({ name: 'Java' }, null, 2)
    );
    await writeFile(
      join(root, 'src/content/blog/post-a.mdx'),
      '---\ntitle: A\ncategory: Backend\ntags:\n  - java\n  - Redis\n---\nBody\n'
    );
    await writeFile(
      join(root, 'src/content/blog/nested/post-b.md'),
      '---\ntitle: B\ncategory: Backend\ntags:\n  - MySQL\n---\nBody\n'
    );

    await syncContent(root);

    const tagFiles = (await readdir(join(root, 'src/content/tags'))).sort();
    assert.deepEqual(tagFiles, ['Java.json', 'MySQL.json', 'Redis.json']);
    const existingJava = JSON.parse(
      await readFile(join(root, 'src/content/tags/Java.json'), 'utf8')
    );
    assert.equal(
      existingJava.name,
      'Java',
      'casing mismatch must not overwrite existing definition'
    );

    const categoryFiles = await readdir(join(root, 'src/content/categories'));
    assert.deepEqual(categoryFiles, ['Backend.json']);

    // check mode should flag casing mismatch
    await assert.rejects(() => syncContent(root, { check: true }), /consistency issue/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('pruneContent removes unused definitions while keeping definitions used by .md posts', async () => {
  const root = await mkdtemp(join(tmpdir(), 'blog-prune-test-'));
  try {
    await mkdir(join(root, 'src/content/blog'), { recursive: true });
    await mkdir(join(root, 'src/content/tags'), { recursive: true });
    await mkdir(join(root, 'src/content/categories'), { recursive: true });

    await writeFile(
      join(root, 'src/content/blog/post.md'),
      '---\ntags: [Keep]\ncategory: Cat\n---\n'
    );
    await writeFile(join(root, 'src/content/tags/Keep.json'), JSON.stringify({ name: 'Keep' }));
    await writeFile(join(root, 'src/content/tags/Stale.json'), JSON.stringify({ name: 'Stale' }));
    await writeFile(join(root, 'src/content/categories/Cat.json'), JSON.stringify({ name: 'Cat' }));
    await writeFile(join(root, 'src/content/categories/Old.json'), JSON.stringify({ name: 'Old' }));

    await pruneContent(root, false);

    assert.deepEqual(await readdir(join(root, 'src/content/tags')), ['Keep.json']);
    assert.deepEqual(await readdir(join(root, 'src/content/categories')), ['Cat.json']);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
