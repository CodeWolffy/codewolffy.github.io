import { useState, useRef, useEffect, useCallback, useTransition } from 'react';
import {
  Download,
  FileText,
  FileCode,
  Printer,
  ChevronDown,
  Package,
  XCircle,
  CheckCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  EXPORT_HTML_STYLES,
  IMAGE_FETCH_CONCURRENCY,
  createMermaidExportMarkup,
  downloadBlob,
  escapeHtml,
  fetchImageBlob,
  findMarkdownImages,
  fixIframesOutsideCodeBlocks,
  formatExportDate,
  getFileName,
  mapWithConcurrency,
  replaceMarkdownImageSources,
  resolveImageUrl,
  restoreMermaidBlocks,
  urlToBase64,
} from './export-utils';

interface ExportButtonProps {
  title: string;
  rawUrl?: string;
  content?: string;
  frontmatter: {
    title: string;
    description?: string;
    pubDate?: Date | string;
    updatedDate?: Date | string;
    category?: string;
    tags?: string[];
    coverImage?: string;
    heroImage?: string;
    draft?: boolean;
    [key: string]: unknown;
  };
  className?: string;
}

type ExportFormat = 'markdown' | 'html' | 'pdf' | 'zip';
type ToastType = 'error' | 'success';

export function ExportButton({
  title,
  rawUrl,
  content,
  frontmatter,
  className,
}: ExportButtonProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [toast, setToast] = useState<{ message: string; type: ToastType } | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rawContentCacheRef = useRef<string | null>(content ?? null);

  const showToast = useCallback((message: string, type: ToastType = 'error') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3000);
  }, []);

  useEffect(() => {
    rawContentCacheRef.current = content ?? null;
  }, [content, rawUrl]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const loadMarkdownSource = useCallback(async () => {
    if (rawContentCacheRef.current !== null) return rawContentCacheRef.current;
    if (!rawUrl) return '';

    const response = await fetch(rawUrl);
    if (!response.ok) {
      throw new Error(`无法加载文章原文（HTTP ${response.status}）`);
    }
    const text = await response.text();
    rawContentCacheRef.current = text;
    return text;
  }, [rawUrl]);

  const generateFrontmatter = useCallback(
    async (customCoverImage?: string) => {
      const { stringify: stringifyYaml } = await import('yaml');
      const originalCover = frontmatter.coverImage || frontmatter.heroImage;
      const exportFrontmatter: Record<string, unknown> = {
        title: frontmatter.title,
      };

      const pubDate = formatExportDate(frontmatter.pubDate);
      const updatedDate = formatExportDate(frontmatter.updatedDate);

      if (frontmatter.description) exportFrontmatter.description = frontmatter.description;
      if (pubDate) exportFrontmatter.pubDate = pubDate;
      if (updatedDate) exportFrontmatter.updatedDate = updatedDate;
      if (customCoverImage) exportFrontmatter.coverImage = customCoverImage;
      else if (originalCover && !originalCover.trim().startsWith('data:'))
        exportFrontmatter.coverImage = originalCover;
      if (frontmatter.draft !== undefined) exportFrontmatter.draft = frontmatter.draft;
      if (frontmatter.category) exportFrontmatter.category = frontmatter.category;
      if (frontmatter.tags?.length) exportFrontmatter.tags = frontmatter.tags;

      return `---\n${stringifyYaml(exportFrontmatter, { lineWidth: 0 }).trimEnd()}\n---`;
    },
    [frontmatter]
  );

  const generateMarkdownHeader = useCallback(
    (coverImageSrc?: string, isBase64Mode = false) => {
      const parts = [`# ${title}`];

      const metaParts: string[] = [];
      if (frontmatter.pubDate) {
        const pubDate = new Date(frontmatter.pubDate);
        if (!Number.isNaN(pubDate.valueOf())) {
          metaParts.push(`发布于 ${pubDate.toLocaleDateString('zh-CN')}`);
        }
      }
      if (frontmatter.category) metaParts.push(`分类: ${frontmatter.category}`);
      if (frontmatter.tags?.length) metaParts.push(`标签: ${frontmatter.tags.join(', ')}`);
      if (metaParts.length > 0) parts.push(`> ${metaParts.join(' | ')}`);

      if (coverImageSrc) {
        if (isBase64Mode) {
          parts.push(`![封面图](${coverImageSrc})`);
        } else {
          parts.push(
            `<img src="${escapeHtml(coverImageSrc)}" alt="${escapeHtml(title)}" style="width: 100%; max-height: 400px; object-fit: cover; border-radius: 8px; margin-bottom: 20px;" />`
          );
        }
      }

      return parts.join('\n\n');
    },
    [frontmatter, title]
  );

  const exportMarkdown = async () => {
    const sourceContent = await loadMarkdownSource();
    const coverImage = frontmatter.coverImage || frontmatter.heroImage;
    let base64Cover = '';
    if (coverImage) {
      const coverUrl = resolveImageUrl(coverImage);
      base64Cover = await urlToBase64(coverUrl, true);
    }

    let processedContent = fixIframesOutsideCodeBlocks(restoreMermaidBlocks(sourceContent));
    const imageMatches = findMarkdownImages(processedContent);
    const processedImages = await mapWithConcurrency(
      imageMatches,
      IMAGE_FETCH_CONCURRENCY,
      async (item) => {
        const fullSrc = resolveImageUrl(item.src);
        const base64 = await urlToBase64(fullSrc, true);
        return { ...item, newSrc: base64 };
      }
    );

    processedContent = replaceMarkdownImageSources(processedContent, processedImages);

    const frontmatterStr = await generateFrontmatter();
    const headerStr = generateMarkdownHeader(base64Cover || undefined, true);
    const fullContent = `${frontmatterStr}\n\n${headerStr}\n\n${processedContent}`;

    const blob = new Blob([fullContent], { type: 'text/markdown;charset=utf-8' });
    downloadBlob(blob, getFileName(title, 'md'));
  };

  const exportHtml = async () => {
    const proseElement = document.querySelector('.prose');
    if (!proseElement) {
      throw new Error('无法获取文章内容');
    }

    const clone = proseElement.cloneNode(true) as HTMLElement;
    const images = Array.from(clone.querySelectorAll('img'));

    await mapWithConcurrency(images, IMAGE_FETCH_CONCURRENCY, async (img) => {
      const src = img.getAttribute('src');
      if (!src) return;

      const fullSrc = resolveImageUrl(src);
      const base64 = await urlToBase64(fullSrc, true);
      img.src = base64;
      img.removeAttribute('srcset');
      img
        .closest('picture')
        ?.querySelectorAll('source')
        .forEach((source) => source.remove());
    });

    const links = clone.querySelectorAll('a');
    links.forEach((link) => {
      const href = link.getAttribute('href');
      if (href && !href.startsWith('http') && !href.startsWith('#')) {
        try {
          link.href = new URL(href, window.location.href).href;
        } catch {
          /* ignore */
        }
      }
    });

    clone.querySelectorAll('.mermaid-modal').forEach((el) => el.remove());
    let sourceFallbacks = 0;
    clone.querySelectorAll('.mermaid-container').forEach((container) => {
      const chart = container.querySelector('.mermaid');
      const svg = chart?.querySelector('svg')?.outerHTML;
      if (!svg) sourceFallbacks++;
      container.innerHTML = createMermaidExportMarkup(svg, chart?.getAttribute('data-chart') || '');
      container.removeAttribute('style');
    });
    clone.querySelectorAll('.copy-code-btn').forEach((button) => button.remove());

    const coverImage = frontmatter.coverImage || frontmatter.heroImage;
    let coverImageBase64 = '';
    if (coverImage) {
      const coverUrl = resolveImageUrl(coverImage);
      coverImageBase64 = await urlToBase64(coverUrl, true);
    }
    const escapedTitle = escapeHtml(title);

    const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapedTitle}</title>
    <style>${EXPORT_HTML_STYLES}</style>
</head>
<body>
    <h1>${escapedTitle}</h1>
    <div class="meta">
        ${frontmatter.pubDate ? `<span>发布于 ${new Date(frontmatter.pubDate).toLocaleDateString('zh-CN')}</span>` : ''}
    </div>
    ${coverImageBase64 ? `<img src="${coverImageBase64}" class="cover-img" alt="${escapedTitle}" />` : ''}
    <article>
        ${clone.innerHTML}
    </article>
</body>
</html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    downloadBlob(blob, getFileName(title, 'html'));
    return sourceFallbacks;
  };

  const exportZip = useCallback(async () => {
    const [{ downloadZip }, sourceContent] = await Promise.all([
      import('client-zip'),
      loadMarkdownSource(),
    ]);
    const zipEntries: Array<{ name: string; input: Blob | string }> = [];

    let processedContent = fixIframesOutsideCodeBlocks(restoreMermaidBlocks(sourceContent));
    const imageMatches = findMarkdownImages(processedContent);
    const timestamp = Date.now();

    const zipImages = await mapWithConcurrency(
      imageMatches,
      IMAGE_FETCH_CONCURRENCY,
      async (item, index) => {
        const fullSrc = resolveImageUrl(item.src);
        const blob = await fetchImageBlob(fullSrc);
        const ext = blob.type.split('/')[1].replace('svg+xml', 'svg').replace('jpeg', 'jpg');
        const fileName = `img-${index}-${timestamp}.${ext}`;
        zipEntries.push({ name: `assets/${fileName}`, input: blob });
        return { ...item, newSrc: `assets/${fileName}` };
      }
    );

    processedContent = replaceMarkdownImageSources(processedContent, zipImages);

    let coverImageName = '';
    const coverImage = frontmatter.coverImage || frontmatter.heroImage;
    if (coverImage) {
      const fullSrc = resolveImageUrl(coverImage);
      const blob = await fetchImageBlob(fullSrc);
      const ext = blob.type.split('/')[1].replace('svg+xml', 'svg').replace('jpeg', 'jpg');
      coverImageName = `cover-${timestamp}.${ext}`;
      zipEntries.push({ name: `assets/${coverImageName}`, input: blob });
    }

    const frontmatterStr = coverImageName
      ? await generateFrontmatter(`assets/${coverImageName}`)
      : await generateFrontmatter();
    const headerStr = generateMarkdownHeader(
      coverImageName ? `assets/${coverImageName}` : undefined,
      false
    );
    const fullContent = `${frontmatterStr}\n\n${headerStr}\n\n${processedContent}`;

    zipEntries.push({ name: 'index.md', input: fullContent });

    const contentBlob = await downloadZip(zipEntries).blob();
    downloadBlob(contentBlob, getFileName(title, 'zip'));
  }, [frontmatter, generateFrontmatter, generateMarkdownHeader, loadMarkdownSource, title]);

  const handleExport = (format: ExportFormat) => {
    if (isPending) return;
    setIsOpen(false);
    startTransition(async () => {
      try {
        switch (format) {
          case 'markdown':
            await exportMarkdown();
            showToast('Markdown 导出成功', 'success');
            break;
          case 'zip':
            await exportZip();
            showToast('压缩包导出成功', 'success');
            break;
          case 'html': {
            const sourceFallbacks = await exportHtml();
            showToast(
              sourceFallbacks
                ? `HTML 已导出，${sourceFallbacks} 个未就绪图表保留为源码`
                : 'HTML 导出成功',
              'success'
            );
            break;
          }
          case 'pdf':
            window.print();
            break;
        }
      } catch (error) {
        console.error('Export failed:', error);
        showToast(error instanceof Error ? error.message : '导出过程中发生错误');
      }
    });
  };

  const formatOptions = [
    {
      value: 'markdown' as ExportFormat,
      label: 'Markdown',
      icon: FileText,
      desc: '内嵌图片 (单文件)',
    },
    {
      value: 'zip' as ExportFormat,
      label: 'Markdown 压缩包',
      icon: Package,
      desc: '分离素材 (完美版)',
    },
    { value: 'html' as ExportFormat, label: 'HTML', icon: FileCode, desc: '离线网页 (单文件)' },
    { value: 'pdf' as ExportFormat, label: 'PDF', icon: Printer, desc: '打印预览' },
  ];

  return (
    <div className={`relative inline-block ${className || ''}`} ref={dropdownRef}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-2 w-full justify-center"
        onClick={() => setIsOpen((prev) => !prev)}
        disabled={isPending}
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        <Download className="h-4 w-4" />
        {isPending ? '处理中...' : '导出'}
        <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </Button>

      {isOpen && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 w-44 sm:w-56 rounded-lg border border-border bg-background shadow-lg z-50"
        >
          {formatOptions.map((option) => (
            <button
              key={option.value}
              type="button"
              role="menuitem"
              className="flex w-full items-center gap-2 sm:gap-3 px-3 sm:px-4 py-2.5 sm:py-3 text-left text-sm hover:bg-secondary transition-colors first:rounded-t-lg last:rounded-b-lg"
              onClick={() => handleExport(option.value)}
              disabled={isPending}
            >
              <option.icon className="h-4 w-4 flex-shrink-0 text-muted-foreground" />
              <div className="min-w-0">
                <div className="font-medium truncate">{option.label}</div>
                <div className="text-xs text-muted-foreground truncate">{option.desc}</div>
              </div>
            </button>
          ))}
        </div>
      )}

      {toast && (
        <div
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[100] flex items-center gap-2 rounded-lg px-4 py-2.5 shadow-lg text-sm font-medium animate-toast-in ${
            toast.type === 'error'
              ? 'bg-destructive text-destructive-foreground'
              : 'bg-primary text-primary-foreground'
          }`}
          role="status"
        >
          {toast.type === 'error' ? (
            <XCircle className="h-4 w-4" />
          ) : (
            <CheckCircle className="h-4 w-4" />
          )}
          {toast.message}
        </div>
      )}
    </div>
  );
}
