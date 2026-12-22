import { normalizeIframeUrl } from '@/utils/iframe-url';
import { lockPageScroll } from '@/lib/scroll-lock';
import { containOverlayFocus } from '@/components/ui/overlay-focus';

const CLIPBOARD_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>';

const CHECK_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-green-500"><polyline points="20 6 9 17 4 12"/></svg>';

const IFRAME_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen; presentation';
const IFRAME_SANDBOX = 'allow-same-origin allow-scripts allow-popups allow-presentation';

const isMobileDevice = () =>
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);

const applyIframePermissions = (iframe: Element) => {
  iframe.setAttribute('allow', IFRAME_ALLOW);
  iframe.setAttribute('allowfullscreen', 'true');
  iframe.setAttribute('webkitallowfullscreen', 'true');
  iframe.setAttribute('mozallowfullscreen', 'true');
  iframe.setAttribute('sandbox', IFRAME_SANDBOX);
};

// Only mutate src when normalization actually changes the URL so iframes never reload twice.
const normalizeIframeSrc = (iframe: Element) => {
  const src = iframe.getAttribute('src') || '';
  if (!src) return;
  const normalized = normalizeIframeUrl(src, { isMobile: isMobileDevice() });
  if (normalized && normalized !== src) {
    iframe.setAttribute('src', normalized);
  }
};

const runWhenIdle = (task: () => void) => {
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(task, { timeout: 2000 });
    return;
  }
  globalThis.setTimeout(task, 600);
};

let cleanupLightbox: (() => void) | null = null;
let cleanupReadingProgress: () => void = () => {};

function initCodeCopyButtons() {
  const codeBlocks = document.querySelectorAll<HTMLElement>('.prose pre');

  codeBlocks.forEach((pre) => {
    if (pre.closest('.mermaid-container, .mermaid-modal')) return;
    if (pre.querySelector('.copy-code-btn')) return;

    const button = document.createElement('button');
    button.className =
      'copy-code-btn absolute top-2 right-2 z-10 rounded-md bg-background/80 p-1.5 text-muted-foreground shadow-sm ring-1 ring-border/70 transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
    button.type = 'button';
    button.innerHTML = CLIPBOARD_ICON;
    button.title = '复制代码';
    button.setAttribute('aria-label', '复制代码');

    button.addEventListener('click', async () => {
      const code = pre.querySelector('code');
      const text = code ? code.innerText : pre.innerText;

      try {
        await navigator.clipboard.writeText(text);
        button.innerHTML = CHECK_ICON;
        button.title = '已复制！';
        button.setAttribute('aria-label', '代码已复制');

        window.setTimeout(() => {
          button.innerHTML = CLIPBOARD_ICON;
          button.title = '复制代码';
          button.setAttribute('aria-label', '复制代码');
        }, 2000);
      } catch (err) {
        console.error('复制失败:', err);
      }
    });

    pre.appendChild(button);
  });
}

function bindImageLightbox(targetImage: HTMLImageElement, labelPrefix: string) {
  if (targetImage.dataset.lightboxBound === 'true') return;
  targetImage.dataset.lightboxBound = 'true';

  const openLightbox = () => {
    cleanupLightbox?.();

    const overlay = document.createElement('div');
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute(
      'aria-label',
      targetImage.alt ? `${labelPrefix}：${targetImage.alt}` : labelPrefix
    );
    overlay.tabIndex = -1;
    overlay.className =
      'fixed inset-0 z-[99999] flex items-center justify-center bg-black/90 cursor-zoom-out opacity-0 transition-opacity duration-200';

    const img = document.createElement('img');
    img.src = targetImage.currentSrc || targetImage.src;
    img.alt = targetImage.alt;
    img.className =
      'max-w-[95vw] max-h-[95vh] w-auto h-auto object-contain shadow-2xl scale-95 transition-transform duration-200';

    overlay.appendChild(img);
    document.body.appendChild(overlay);

    const releaseScroll = lockPageScroll();
    const releaseFocus = containOverlayFocus(overlay, overlay);
    overlay.focus();

    let closed = false;
    let removeTimer = 0;

    const finalizeClose = (restoreFocus: boolean) => {
      if (closed) return;
      closed = true;
      window.removeEventListener('wheel', onWheel);
      document.removeEventListener('keydown', onEsc);
      releaseScroll();
      releaseFocus();
      if (cleanupLightbox === immediateDispose) cleanupLightbox = null;

      if (!restoreFocus) {
        window.clearTimeout(removeTimer);
        overlay.remove();
        return;
      }

      overlay.style.opacity = '0';
      img.style.transform = 'scale(0.95)';
      removeTimer = window.setTimeout(() => {
        overlay.remove();
        targetImage.focus();
      }, 200);
    };

    const immediateDispose = () => finalizeClose(false);
    cleanupLightbox = immediateDispose;

    const onWheel = () => finalizeClose(true);
    const onEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        finalizeClose(true);
      }
    };

    window.addEventListener('wheel', onWheel, { passive: true });
    document.addEventListener('keydown', onEsc);
    overlay.addEventListener('click', () => finalizeClose(true));

    window.requestAnimationFrame(() => {
      overlay.style.opacity = '1';
      img.style.transform = 'scale(1)';
    });
  };

  targetImage.addEventListener('click', openLightbox);
  targetImage.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openLightbox();
    }
  });
}

function initCoverLightbox() {
  const coverImage = document.querySelector<HTMLImageElement>('.cover-image');
  if (!coverImage) return;
  bindImageLightbox(coverImage, '文章封面大图');
}

function initProseZoom() {
  const proseImages = document.querySelectorAll<HTMLImageElement>('.prose img');
  proseImages.forEach((image) => {
    if (image.closest('a, .mermaid-container, .mermaid-modal')) return;
    if (!image.hasAttribute('tabindex')) image.tabIndex = 0;
    bindImageLightbox(image, '文章插图大图');
  });
}

function initVideos() {
  const iframes = document.querySelectorAll('.prose iframe');
  iframes.forEach((oldIframe) => {
    const parent = oldIframe.parentElement;
    if (
      parent &&
      (parent.classList.contains('video-container') || parent.classList.contains('video-wrapper'))
    ) {
      if (parent.classList.contains('video-wrapper') && !parent.dataset.videoEnhanced) {
        parent.dataset.videoEnhanced = 'true';
        parent.classList.add('video-container');
        applyIframePermissions(oldIframe);
        normalizeIframeSrc(oldIframe);
      }
      return;
    }

    const newIframe = document.createElement('iframe');
    Array.from(oldIframe.attributes).forEach((attr) => {
      newIframe.setAttribute(attr.name, attr.value);
    });

    normalizeIframeSrc(newIframe);
    applyIframePermissions(newIframe);
    newIframe.setAttribute('playsinline', 'true');
    newIframe.setAttribute('webkit-playsinline', 'true');

    const wrapper = document.createElement('figure');
    wrapper.className = 'my-4';

    const container = document.createElement('div');
    container.className = 'video-container';
    container.dataset.videoEnhanced = 'true';
    container.appendChild(newIframe);
    wrapper.appendChild(container);

    const title = newIframe.getAttribute('title');
    if (title) {
      const caption = document.createElement('figcaption');
      caption.className = 'text-center text-sm text-muted-foreground mt-2';
      caption.textContent = title;
      wrapper.appendChild(caption);
    }

    const currentSrc = newIframe.getAttribute('src') || '';
    if (currentSrc.includes('bilibili.com')) {
      const match = currentSrc.match(/video\/(BV\w+)/) || currentSrc.match(/bvid=(BV\w+)/);
      const bvid = match ? match[1] : null;
      if (bvid) {
        container.style.marginBottom = '0';
        container.style.marginTop = '0';

        const link = document.createElement('a');
        link.href = `https://www.bilibili.com/video/${bvid}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.className =
          'text-xs text-muted-foreground hover:text-primary transition-colors mt-0.5 block text-right lg:hidden';
        link.textContent = '📺 去 Bilibili 观看高清原视频 >';
        wrapper.appendChild(link);
      }
    }

    oldIframe.parentNode?.replaceChild(wrapper, oldIframe);
  });
}

function setupReadingProgress() {
  cleanupReadingProgress();
  const bar = document.getElementById('article-reading-progress-bar');
  const prose = document.querySelector<HTMLElement>('.prose');
  if (!(bar instanceof HTMLElement)) return;

  let rafId = 0;
  let proseTop = 0;
  let proseScrollable = 0;
  let docScrollable = 0;

  const measure = () => {
    docScrollable = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    if (prose) {
      const rect = prose.getBoundingClientRect();
      proseTop = window.scrollY + rect.top;
      proseScrollable = Math.max(0, rect.height - window.innerHeight);
    } else {
      proseTop = 0;
      proseScrollable = 0;
    }
  };

  const updateProgress = () => {
    rafId = 0;
    const ratio =
      prose && proseScrollable > 0
        ? (window.scrollY - proseTop) / proseScrollable
        : docScrollable > 0
          ? window.scrollY / docScrollable
          : 0;
    const clamped = Math.min(1, Math.max(0, ratio));
    bar.style.transform = `scaleX(${clamped})`;
  };

  const scheduleUpdate = () => {
    if (rafId) return;
    rafId = window.requestAnimationFrame(updateProgress);
  };

  const handleResize = () => {
    measure();
    scheduleUpdate();
  };

  measure();
  updateProgress();

  const resizeObserver =
    prose && 'ResizeObserver' in window ? new ResizeObserver(handleResize) : null;
  resizeObserver?.observe(prose as HTMLElement);

  window.addEventListener('scroll', scheduleUpdate, { passive: true });
  window.addEventListener('resize', handleResize);

  cleanupReadingProgress = () => {
    if (rafId) window.cancelAnimationFrame(rafId);
    resizeObserver?.disconnect();
    window.removeEventListener('scroll', scheduleUpdate);
    window.removeEventListener('resize', handleResize);
  };
}

function hydrateCurrentArticlePage() {
  if (!document.getElementById('article-reading-progress-bar')) return;

  setupReadingProgress();
  initCoverLightbox();
  runWhenIdle(() => {
    initCodeCopyButtons();
    initVideos();
    initProseZoom();
  });
}

let installed = false;

export function installArticleEnhancements() {
  hydrateCurrentArticlePage();
  if (installed) return;
  installed = true;

  document.addEventListener('astro:page-load', hydrateCurrentArticlePage);
  document.addEventListener('astro:before-swap', () => {
    cleanupReadingProgress();
    cleanupLightbox?.();
  });
}
