import { useState, useEffect, useRef, useSyncExternalStore, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import {
  Moon,
  Sun,
  Menu,
  X,
  Home,
  Archive,
  BookOpen,
  Tags,
  FolderGit2,
  Users,
  User,
} from 'lucide-react';
import { Search } from '@/components/blog/Search';
import { lockPageScroll } from '@/lib/scroll-lock';
import { containOverlayFocus } from '@/components/ui/overlay-focus';
import { isNavItemActive } from '@/components/layout/navigation-state';

const getNavIcon = (href: string) => {
  const cleanHref = href.replace(/\/$/, '') || '/';
  switch (cleanHref) {
    case '/':
      return <Home className="h-4 w-4 shrink-0" />;
    case '/archives':
      return <Archive className="h-4 w-4 shrink-0" />;
    case '/series':
      return <BookOpen className="h-4 w-4 shrink-0" />;
    case '/categories':
    case '/tags':
      return <Tags className="h-4 w-4 shrink-0" />;
    case '/projects':
      return <FolderGit2 className="h-4 w-4 shrink-0" />;
    case '/friends':
      return <Users className="h-4 w-4 shrink-0" />;
    case '/about':
      return <User className="h-4 w-4 shrink-0" />;
    default:
      return null;
  }
};

function subscribePathname(callback: () => void) {
  if (typeof document === 'undefined' || typeof window === 'undefined') return () => {};
  document.addEventListener('astro:page-load', callback);
  document.addEventListener('astro:after-swap', callback);
  window.addEventListener('popstate', callback);
  return () => {
    document.removeEventListener('astro:page-load', callback);
    document.removeEventListener('astro:after-swap', callback);
    window.removeEventListener('popstate', callback);
  };
}

function getRouteSnapshot() {
  if (typeof window === 'undefined') return '';
  const activeNav = document.getElementById('main-content')?.dataset.activeNav || '';
  return `${window.location.pathname}\0${activeNav}`;
}

interface HeaderProps {
  name: string;
  navigation: Array<{ label: string; href: string }>;
  githubUrl: string;
  initialPathname?: string;
  initialActiveNavHref?: string;
}

export function Header({
  name,
  navigation,
  githubUrl,
  initialPathname = '',
  initialActiveNavHref = '',
}: HeaderProps) {
  const [activePanel, setActivePanel] = useState<'menu' | 'search' | null>(null);
  const isMenuOpen = activePanel === 'menu';
  const setSearchExpanded = useCallback((expanded: boolean) => {
    setActivePanel((current) => (expanded ? 'search' : current === 'search' ? null : current));
  }, []);
  const getServerRouteSnapshot = useCallback(
    () => `${initialPathname}\0${initialActiveNavHref}`,
    [initialPathname, initialActiveNavHref]
  );
  const routeSnapshot = useSyncExternalStore(
    subscribePathname,
    getRouteSnapshot,
    getServerRouteSnapshot
  );
  const [pathname = '', activeNavHref = ''] = routeSnapshot.split('\0');
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const mobileNavRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closePanels = () => {
      setActivePanel(null);
    };
    document.addEventListener('astro:before-swap', closePanels);
    return () => document.removeEventListener('astro:before-swap', closePanels);
  }, []);

  useEffect(() => {
    if (!isMenuOpen) return;

    const releaseScroll = lockPageScroll();

    const handleTouchMove = (event: TouchEvent) => {
      if (mobileNavRef.current && mobileNavRef.current.contains(event.target as Node)) {
        const el = mobileNavRef.current;
        if (el.scrollHeight <= el.clientHeight) {
          if (event.cancelable) event.preventDefault();
        }
        return;
      }
      if (event.cancelable) event.preventDefault();
    };

    const firstLink = mobileNavRef.current?.querySelector<HTMLAnchorElement>('a');
    const releaseFocus = mobileNavRef.current
      ? containOverlayFocus(
          mobileNavRef.current,
          firstLink ?? null,
          menuButtonRef.current ? [menuButtonRef.current] : []
        )
      : () => {};
    const focusFrame = requestAnimationFrame(() => firstLink?.focus({ preventScroll: true }));

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setActivePanel(null);
      requestAnimationFrame(() => menuButtonRef.current?.focus({ preventScroll: true }));
    };

    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setActivePanel(null);
      }
    };

    const release = () => {
      releaseScroll();
      releaseFocus();
      cancelAnimationFrame(focusFrame);
      document.removeEventListener('touchmove', handleTouchMove);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleResize);
    };
    document.addEventListener('touchmove', handleTouchMove, { passive: false });
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleResize);
    document.addEventListener('astro:before-swap', release);

    return () => {
      release();
      document.removeEventListener('astro:before-swap', release);
    };
  }, [isMenuOpen]);

  const isCurrentPage = (href: string) => isNavItemActive(pathname, href, activeNavHref);

  const toggleTheme = () => {
    const isDark = document.documentElement.classList.toggle('dark');
    try {
      localStorage.setItem('theme', isDark ? 'dark' : 'light');
    } catch {
      // The current page can still switch themes when storage is unavailable.
    }
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b bg-background">
      <div className="relative z-50 w-full bg-background">
        <div className="site-header-shell">
          <div className="flex h-11 w-full items-center justify-between md:h-12 md:justify-start">
            {/* Left Side: Desktop Nav + Mobile Menu + Mobile Logo */}
            <div className="flex h-full items-center gap-1 md:mr-4">
              {/* Desktop: Logo + Nav */}
              <div className="hidden h-full lg:flex lg:items-center shrink-0">
                <a className="mr-5 flex items-center space-x-2 font-bold text-2xl" href="/">
                  <span className="hidden font-bold sm:inline-block">{name}</span>
                </a>
                <nav
                  className="flex h-full items-center space-x-4 xl:space-x-5 text-base font-medium"
                  aria-label="主导航"
                >
                  {navigation.map((item) => {
                    const active = isCurrentPage(item.href);
                    return (
                      <a
                        key={item.href}
                        className={`relative inline-flex h-full items-center px-0.5 rounded-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 ${
                          active ? 'text-foreground' : 'text-foreground/60 hover:text-foreground/85'
                        }`}
                        href={item.href}
                        aria-current={active ? 'page' : undefined}
                      >
                        <span>{item.label}</span>
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-primary transition-all duration-200 ${
                            active ? 'opacity-100 scale-x-100' : 'opacity-0 scale-x-50'
                          }`}
                        />
                      </a>
                    );
                  })}
                </nav>
              </div>

              {/* Mobile: Menu Button */}
              <div className="lg:hidden shrink-0">
                <Button
                  ref={menuButtonRef}
                  variant="ghost"
                  size="icon"
                  className="h-11 w-11"
                  onClick={() => setActivePanel((current) => (current === 'menu' ? null : 'menu'))}
                  aria-expanded={isMenuOpen}
                  aria-controls="mobile-nav"
                  aria-label={isMenuOpen ? '关闭菜单' : '打开菜单'}
                >
                  {isMenuOpen ? (
                    <X className="h-[26px] w-[26px]" />
                  ) : (
                    <Menu className="h-[26px] w-[26px]" />
                  )}
                </Button>
              </div>

              {/* Mobile: Logo */}
              <div className="lg:hidden font-bold text-lg shrink-0">
                <a href="/">{name}</a>
              </div>
            </div>

            {/* Right Side: Search + Github + Theme */}
            <div className="flex min-w-0 flex-1 items-center justify-end gap-1 md:justify-end">
              {/* Search */}
              <div className="flex min-w-0 flex-1 justify-end md:mx-4">
                <ErrorBoundary
                  fallback={<div className="h-9 w-[8.5rem] max-[374px]:w-9 md:w-full" />}
                >
                  <Search
                    isExpanded={activePanel === 'search'}
                    onExpandedChange={setSearchExpanded}
                  />
                </ErrorBoundary>
              </div>

              {/* Right Actions - 固定宽度 */}
              <div className="flex items-center shrink-0 space-x-1">
                <a
                  href={githubUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-md hover:bg-accent hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                >
                  <div className="inline-flex items-center justify-center">
                    <svg
                      xmlns="http://www.w3.org/2000/svg"
                      width="26"
                      height="26"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                    >
                      <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
                    </svg>
                    <span className="sr-only">GitHub</span>
                  </div>
                </a>
                <Button
                  variant="ghost"
                  size="icon"
                  className="relative h-11 w-11"
                  onClick={toggleTheme}
                >
                  <Sun className="h-[26px] w-[26px] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0" />
                  <Moon className="absolute h-[26px] w-[26px] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100" />
                  <span className="sr-only">Toggle theme</span>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Mobile Nav Overlay + Floating Popover Card */}
      {isMenuOpen && (
        <>
          {/* Backdrop */}
          <div
            data-overlay-backdrop="true"
            className="fixed inset-0 z-40 bg-black/25 backdrop-blur-[2px] touch-none lg:hidden animate-in fade-in-0 duration-200"
            onClick={() => setActivePanel(null)}
            aria-hidden="true"
          />

          {/* Floating Popover Card */}
          <div
            ref={mobileNavRef}
            id="mobile-nav"
            className="absolute top-[calc(100%+0.5rem)] left-3 sm:left-4 z-50 w-[9.25rem] sm:w-[9.75rem] max-h-[calc(100dvh-4rem-env(safe-area-inset-bottom))] overflow-y-auto overscroll-contain touch-pan-y rounded-2xl border border-border/70 bg-card/95 p-1 shadow-2xl shadow-black/15 backdrop-blur-md lg:hidden animate-in fade-in-0 zoom-in-95 slide-in-from-top-2 duration-150"
          >
            <nav className="flex flex-col space-y-0.5" aria-label="移动端导航">
              {navigation.map((item) => {
                const active = isCurrentPage(item.href);
                const icon = getNavIcon(item.href);
                return (
                  <a
                    key={item.href}
                    className={`flex min-h-11 items-center gap-2 py-2 px-2.5 text-sm font-medium rounded-xl whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-accent text-accent-foreground font-semibold'
                        : 'text-foreground/80 hover:bg-accent/60 hover:text-foreground active:bg-accent/80'
                    }`}
                    href={item.href}
                    onClick={() => setActivePanel(null)}
                    aria-current={active ? 'page' : undefined}
                  >
                    {icon && (
                      <span className={active ? 'text-accent-foreground' : 'text-foreground/60'}>
                        {icon}
                      </span>
                    )}
                    <span>{item.label}</span>
                  </a>
                );
              })}
            </nav>
          </div>
        </>
      )}
    </header>
  );
}
