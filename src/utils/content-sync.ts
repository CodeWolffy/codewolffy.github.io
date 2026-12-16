import fs from 'fs/promises';
import path from 'path';
import { parse as parseYaml } from 'yaml';

export interface SyncContentOptions {
  check?: boolean;
  strict?: boolean;
}

interface ExtractedTaxonomies {
  tags: Set<string>;
  categories: Set<string>;
}

interface DefinitionIndex {
  exactNames: Set<string>;
  lowerMap: Map<string, { file: string; name: string }>;
}

const DEFINITION_FILENAME_SAFE_PATTERN = /[\\/:*?"<>|]/g;
const MARKDOWN_FILE_PATTERN = /\.mdx?$/i;

function logScopedError(scope: string, message: string): void {
  console.error(`[${scope}] ${message}`);
}

function normalizeDefinitionName(name: string): string {
  return name.replace(DEFINITION_FILENAME_SAFE_PATTERN, '_');
}

function normalizeReferenceValue(value: unknown): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();

  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('value' in obj) return normalizeReferenceValue(obj.value);
    if ('id' in obj) return normalizeReferenceValue(obj.id);
    if ('name' in obj) return normalizeReferenceValue(obj.name);
  }

  return '';
}

function collectReferenceValues(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map(normalizeReferenceValue).filter(Boolean);
  }

  const normalized = normalizeReferenceValue(value);
  return normalized ? [normalized] : [];
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function safeDefinitionFilename(name: string): string {
  return `${normalizeDefinitionName(name)}.json`;
}

function parseFrontmatter(content: string, filePath = ''): Record<string, unknown> {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  if (!match) return {};

  try {
    const parsed = parseYaml(match[1]);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch (error) {
    const source = filePath ? ` in ${filePath}` : '';
    throw new Error(`Failed to parse frontmatter${source}: ${formatError(error)}`, {
      cause: error,
    });
  }
}

function extractTagsAndCategories(
  content: string,
  filePath = '',
  reportError: (message: string) => void = (message) => logScopedError('ContentSync', message)
): ExtractedTaxonomies {
  const tags = new Set<string>();
  const categories = new Set<string>();

  try {
    const data = parseFrontmatter(content, filePath);

    collectReferenceValues(data.tags).forEach((tag) => tags.add(tag));
    collectReferenceValues(data.category).forEach((category) => categories.add(category));
  } catch (error) {
    reportError(formatError(error));
  }

  return { tags, categories };
}

async function collectMarkdownFiles(
  dir: string,
  reportError: (message: string) => void
): Promise<string[]> {
  try {
    const dirents = await fs.readdir(dir, { withFileTypes: true });
    const files: string[] = [];

    for (const dirent of dirents) {
      const fullPath = path.join(dir, dirent.name);
      if (dirent.isDirectory()) {
        files.push(...(await collectMarkdownFiles(fullPath, reportError)));
      } else if (dirent.isFile() && MARKDOWN_FILE_PATTERN.test(dirent.name)) {
        files.push(fullPath);
      }
    }

    return files;
  } catch (error) {
    reportError(`Error reading directory ${dir}: ${formatError(error)}`);
    return [];
  }
}

async function loadDefinitionIndex(
  dir: string,
  strict: boolean,
  reportError: (message: string) => void
): Promise<DefinitionIndex> {
  const exactNames = new Set<string>();
  const lowerMap = new Map<string, { file: string; name: string }>();

  let files: string[];
  try {
    files = (await fs.readdir(dir)).filter((file) => file.endsWith('.json'));
  } catch (error) {
    const message = `Error reading definition directory ${dir}: ${formatError(error)}`;
    if (strict) reportError(message);
    else logScopedError('ContentSync', message);
    return { exactNames, lowerMap };
  }

  await Promise.all(
    files.map(async (file) => {
      const filePath = path.join(dir, file);
      try {
        const content = JSON.parse(await fs.readFile(filePath, 'utf-8')) as { name?: string };
        if (typeof content.name !== 'string' || !content.name.trim()) return;
        exactNames.add(content.name);
        const lower = content.name.toLowerCase();
        if (!lowerMap.has(lower)) {
          lowerMap.set(lower, { file, name: content.name });
        }
      } catch (error) {
        const message = `Error reading definition file ${filePath}: ${formatError(error)}`;
        if (strict) reportError(message);
        else logScopedError('ContentSync', message);
      }
    })
  );

  return { exactNames, lowerMap };
}

export async function syncContent(
  rootDir: string,
  options: SyncContentOptions = {}
): Promise<void> {
  const checkOnly = options.check === true;
  const strict = options.strict === true || checkOnly;
  const errors: string[] = [];
  const BLOG_DIR = path.resolve(rootDir, 'src/content/blog');
  const TAGS_DIR = path.resolve(rootDir, 'src/content/tags');
  const CATEGORIES_DIR = path.resolve(rootDir, 'src/content/categories');

  // Ensure directories exist
  if (!checkOnly) {
    await fs.mkdir(TAGS_DIR, { recursive: true });
    await fs.mkdir(CATEGORIES_DIR, { recursive: true });
  }

  const reportError = (message: string) => {
    errors.push(message);
    logScopedError('ContentSync', message);
  };

  console.log('[AutoSync] Scanning content...');

  const blogFiles = await collectMarkdownFiles(BLOG_DIR, reportError);
  const allTags = new Set<string>();
  const allCategories = new Set<string>();

  // 并发读取和处理所有 Markdown/MDX 文章文件
  await Promise.all(
    blogFiles.map(async (file) => {
      try {
        const content = await fs.readFile(file, 'utf-8');
        const { tags, categories } = extractTagsAndCategories(content, file, reportError);
        tags.forEach((t) => allTags.add(t));
        categories.forEach((c) => allCategories.add(c));
      } catch (e) {
        reportError(`Error reading blog file ${file}: ${formatError(e)}`);
      }
    })
  );

  // 一次性索引现有定义文件，避免 O(T * F) 重复磁盘读取
  const [tagIndex, categoryIndex] = await Promise.all([
    loadDefinitionIndex(TAGS_DIR, strict, reportError),
    loadDefinitionIndex(CATEGORIES_DIR, strict, reportError),
  ]);

  let changes = 0;

  const syncDefinitions = async (
    kind: 'tag' | 'category',
    dir: string,
    values: Set<string>,
    index: DefinitionIndex
  ) => {
    for (const value of values) {
      if (index.exactNames.has(value)) continue;

      const caseMatch = index.lowerMap.get(value.toLowerCase());
      if (caseMatch) {
        const message = `[AutoSync] Casing mismatch detected: "${value}" in posts does not match existing ${kind} definition "${caseMatch.name}" (${caseMatch.file}). Skipping creation to avoid duplicates.`;
        if (checkOnly) {
          reportError(message);
        } else {
          console.warn(message);
        }
        continue;
      }

      const safeFilename = safeDefinitionFilename(value);
      const targetPath = path.join(dir, safeFilename);

      if (checkOnly) {
        reportError(`Missing ${kind} definition: ${value} (${path.relative(rootDir, targetPath)})`);
        continue;
      }

      console.log(`[AutoSync] Creating missing ${kind}: ${value}`);
      await fs.writeFile(targetPath, JSON.stringify({ name: value }, null, 2));
      index.exactNames.add(value);
      index.lowerMap.set(value.toLowerCase(), { file: safeFilename, name: value });
      changes++;
    }
  };

  await syncDefinitions('tag', TAGS_DIR, allTags, tagIndex);
  await syncDefinitions('category', CATEGORIES_DIR, allCategories, categoryIndex);

  if (errors.length > 0 && strict) {
    throw new Error(`[ContentSync] Found ${errors.length} content consistency issue(s).`);
  }

  if (changes > 0) {
    console.log(`[AutoSync] Complete. Created ${changes} new definitions.`);
  }
}

export async function pruneContent(rootDir: string, dryRun = false): Promise<void> {
  const BLOG_DIR = path.resolve(rootDir, 'src/content/blog');
  const TAGS_DIR = path.resolve(rootDir, 'src/content/tags');
  const CATEGORIES_DIR = path.resolve(rootDir, 'src/content/categories');

  const reportError = (message: string) => logScopedError('ContentCleanup', message);

  async function getJsonFiles(dir: string): Promise<string[]> {
    try {
      try {
        await fs.access(dir);
      } catch {
        return [];
      }
      const dirents = await fs.readdir(dir, { withFileTypes: true });
      return dirents
        .filter((dirent) => dirent.isFile() && dirent.name.endsWith('.json'))
        .map((dirent) => dirent.name);
    } catch (e) {
      reportError(`Error reading definition directory ${dir}: ${formatError(e)}`);
      return [];
    }
  }

  console.log('[ContentCleanup] Scanning usage...');

  const blogFiles = await collectMarkdownFiles(BLOG_DIR, reportError);
  const usedTags = new Set<string>();
  const usedCategories = new Set<string>();

  await Promise.all(
    blogFiles.map(async (file) => {
      try {
        const content = await fs.readFile(file, 'utf-8');
        const { tags, categories } = extractTagsAndCategories(content, file, reportError);
        tags.forEach((t) => usedTags.add(t));
        categories.forEach((c) => usedCategories.add(c));
      } catch (e) {
        reportError(`Error reading blog file ${file}: ${formatError(e)}`);
      }
    })
  );

  // Create lowercase sets for case-insensitive comparison
  const usedTagsLower = new Set([...usedTags].map((t) => t.toLowerCase()));
  const usedCategoriesLower = new Set([...usedCategories].map((c) => c.toLowerCase()));

  const pruneDir = async (
    kind: 'tag' | 'category',
    dir: string,
    usedExact: Set<string>,
    usedLower: Set<string>
  ) => {
    const definedFiles = await getJsonFiles(dir);
    for (const file of definedFiles) {
      try {
        const filePath = path.join(dir, file);
        const content = JSON.parse(await fs.readFile(filePath, 'utf-8')) as { name?: string };
        const name = content.name;

        if (!name) continue;

        const isUsed = usedExact.has(name) || usedLower.has(name.toLowerCase());
        if (!isUsed) {
          if (dryRun) {
            console.log(`[DryRun] Would delete unused ${kind}: ${name} (${file})`);
          } else {
            console.log(`[ContentCleanup] Deleting unused ${kind}: ${name} (${file})`);
            await fs.unlink(filePath);
          }
        }
      } catch (e) {
        reportError(`Error processing ${kind} file ${file}: ${formatError(e)}`);
      }
    }
  };

  await pruneDir('tag', TAGS_DIR, usedTags, usedTagsLower);
  await pruneDir('category', CATEGORIES_DIR, usedCategories, usedCategoriesLower);

  console.log('[ContentCleanup] Cleanup complete.');
}
