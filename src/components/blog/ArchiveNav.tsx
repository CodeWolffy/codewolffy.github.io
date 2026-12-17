import { useState, useEffect, useRef, useMemo } from 'react';
import { Calendar, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ArchiveNavMonth {
  month: number;
  label: string;
  count: number;
  id: string;
}

export interface ArchiveNavYear {
  year: number;
  count: number;
  id: string;
  months: ArchiveNavMonth[];
}

interface ArchiveSortEventDetail {
  ascending: boolean;
}

interface ArchiveFilterEventDetail {
  active: boolean;
  totalVisible: number;
  yearCounts: Record<number, number>;
  monthCounts: Record<string, number>;
}

interface ArchiveNavProps {
  years: ArchiveNavYear[];
  totalPosts: number;
  className?: string;
}

export function ArchiveNav({ years, totalPosts, className }: ArchiveNavProps) {
  const [activeId, setActiveId] = useState<string>('');
  const [isAscending, setIsAscending] = useState(false);
  const [filterState, setFilterState] = useState<ArchiveFilterEventDetail | null>(null);

  // 默认仅展开第一个（最新）年份，降低初次加载的占用高度
  const [expandedYears, setExpandedYears] = useState<Record<number, boolean>>(() => {
    const init: Record<number, boolean> = {};
    years.forEach((y, idx) => {
      init[y.year] = idx === 0;
    });
    return init;
  });

  const isUserScrollingRef = useRef(false);
  const scrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (scrollTimerRef.current !== null) clearTimeout(scrollTimerRef.current);
    },
    []
  );

  // 根据正倒序与筛选状态计算展示的年份与月份
  const displayYears = useMemo(() => {
    const ordered = isAscending
      ? [...years].reverse().map((y) => ({
          ...y,
          months: [...y.months].reverse(),
        }))
      : years;

    if (!filterState?.active) {
      return ordered.map((y) => ({
        ...y,
        visibleCount: y.count,
        months: y.months.map((m) => ({ ...m, visibleCount: m.count })),
      }));
    }

    return ordered
      .map((y) => {
        const visibleYearCount = filterState.yearCounts[y.year] ?? 0;
        const visibleMonths = y.months
          .map((m) => ({
            ...m,
            visibleCount: filterState.monthCounts[m.id] ?? 0,
          }))
          .filter((m) => m.visibleCount > 0);
        return {
          ...y,
          visibleCount: visibleYearCount,
          months: visibleMonths,
        };
      })
      .filter((y) => y.visibleCount > 0);
  }, [years, isAscending, filterState]);

  const maxYearCount = useMemo(() => Math.max(...years.map((y) => y.count), 1), [years]);

  // 监听主时间轴的排序变化与筛选变化
  useEffect(() => {
    const handleSortChange = (event: Event) => {
      const detail = (event as CustomEvent<ArchiveSortEventDetail>).detail;
      if (detail && typeof detail.ascending === 'boolean') {
        setIsAscending(detail.ascending);
      }
    };

    const handleFilterChange = (event: Event) => {
      const detail = (event as CustomEvent<ArchiveFilterEventDetail>).detail;
      if (!detail) return;
      setFilterState(detail.active ? detail : null);

      // 筛选激活时，自动展开有匹配结果的年份
      if (detail.active) {
        setExpandedYears((prev) => {
          const next = { ...prev };
          for (const [yearKey, count] of Object.entries(detail.yearCounts)) {
            if (count > 0) next[Number(yearKey)] = true;
          }
          return next;
        });
      }
    };

    window.addEventListener('archive:sort-change', handleSortChange);
    window.addEventListener('archive:filter-change', handleFilterChange);
    return () => {
      window.removeEventListener('archive:sort-change', handleSortChange);
      window.removeEventListener('archive:filter-change', handleFilterChange);
    };
  }, []);

  // 1. 稳定的滚动位置监听 (ScrollSpy + 底部兜底，兼容正倒序、筛选与折叠)
  useEffect(() => {
    let rafId: number | null = null;

    const updateActiveFromScroll = () => {
      rafId = null;
      if (isUserScrollingRef.current) return;

      const visibleTargets: Array<{ id: string; year: number; top: number }> = [];

      for (const y of displayYears) {
        const yearEl = document.getElementById(y.id);
        if (!yearEl || yearEl.classList.contains('hidden')) continue;

        const monthContainer = yearEl.querySelector<HTMLElement>('.archive-month-container');
        const isYearCollapsed = monthContainer?.classList.contains('hidden') ?? false;

        if (isYearCollapsed) {
          visibleTargets.push({
            id: y.id,
            year: y.year,
            top: yearEl.getBoundingClientRect().top,
          });
          continue;
        }

        let hasVisibleMonth = false;
        for (const m of y.months) {
          const monthEl = document.getElementById(m.id);
          if (!monthEl || monthEl.classList.contains('hidden')) continue;
          hasVisibleMonth = true;
          visibleTargets.push({
            id: m.id,
            year: y.year,
            top: monthEl.getBoundingClientRect().top,
          });
        }

        if (!hasVisibleMonth) {
          visibleTargets.push({
            id: y.id,
            year: y.year,
            top: yearEl.getBoundingClientRect().top,
          });
        }
      }

      if (visibleTargets.length === 0) {
        setActiveId('');
        return;
      }

      // 页面滚动到最底部时，兜底高亮最后一个可见目标（解决底部短年份无法触发的盲区）
      const atBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;

      let chosen = visibleTargets[0];
      if (atBottom) {
        chosen = visibleTargets[visibleTargets.length - 1];
      } else {
        const activationOffset = 140;
        for (const target of visibleTargets) {
          if (target.top <= activationOffset) {
            chosen = target;
          } else {
            break;
          }
        }
      }

      setActiveId((prev) => (prev === chosen.id ? prev : chosen.id));
      setExpandedYears((prev) => {
        if (prev[chosen.year]) return prev;
        return { ...prev, [chosen.year]: true };
      });
    };

    const scheduleUpdate = () => {
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateActiveFromScroll);
      }
    };

    updateActiveFromScroll();
    window.addEventListener('scroll', scheduleUpdate, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', scheduleUpdate);
      window.removeEventListener('resize', scheduleUpdate);
    };
  }, [displayYears]);

  // 2. 智能联动：当 activeId 改变时，将导航项滚入右侧侧边栏视口（非点击跳转引起时）
  useEffect(() => {
    if (!activeId) return;

    if (!isUserScrollingRef.current) {
      const activeNavEl = document.getElementById(`nav-item-${activeId}`);
      if (activeNavEl) {
        activeNavEl.scrollIntoView({
          block: 'nearest',
          behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
            ? 'instant'
            : 'smooth',
        });
      }
    }
  }, [activeId]);

  const toggleYear = (year: number) => {
    setExpandedYears((prev) => ({
      ...prev,
      [year]: !prev[year],
    }));
  };

  const scrollToAnchor = (id: string, year: number, e: React.MouseEvent) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();

    isUserScrollingRef.current = true;
    setActiveId(id);
    setExpandedYears((prev) => (prev[year] ? prev : { ...prev, [year]: true }));

    // 通知主页面先展开可能折叠的年份，再滚动至目标锚点
    window.dispatchEvent(new CustomEvent('archive:navigate', { detail: { id, year } }));

    if (scrollTimerRef.current !== null) clearTimeout(scrollTimerRef.current);
    scrollTimerRef.current = setTimeout(() => {
      isUserScrollingRef.current = false;
      scrollTimerRef.current = null;
    }, 650);
  };

  const isYearActive = (yearItem: { id: string; months: Array<{ id: string }> }) => {
    if (activeId === yearItem.id) return true;
    return yearItem.months.some((m) => m.id === activeId);
  };

  const isFiltered = Boolean(filterState?.active);

  return (
    <div className={cn('text-sm', className)}>
      {/* 融合年度分布进度条的时间轴快速导航卡片 */}
      <nav
        aria-label="归档快速目录"
        className="rounded-xl border border-border/60 bg-card p-3.5 shadow-sm"
      >
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-foreground">
            <Calendar className="h-4 w-4 text-primary" />
            <span>时间导航</span>
          </div>
          <span className="font-mono text-xs text-muted-foreground/80">
            {isFiltered
              ? `匹配 ${filterState?.totalVisible ?? 0} / ${totalPosts} 篇`
              : `共 ${totalPosts} 篇`}
          </span>
        </div>

        {displayYears.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted-foreground/75">当前筛选下无匹配月份</p>
        ) : (
          <div className="space-y-1.5">
            {displayYears.map((y) => {
              const yearActive = isYearActive(y);
              const isExpanded = expandedYears[y.year] ?? false;
              const percentage = Math.max(Math.round((y.count / maxYearCount) * 100), 6);

              return (
                <div key={y.year} className="group/nav-year">
                  <div
                    id={`nav-item-${y.id}`}
                    className={cn(
                      'rounded-lg px-2.5 py-1.5 transition-colors',
                      yearActive
                        ? 'bg-primary/10 text-primary font-semibold'
                        : 'text-foreground/80 hover:bg-muted/70 hover:text-foreground'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <a
                        href={`#${y.id}`}
                        data-astro-history="replace"
                        onClick={(e) => scrollToAnchor(y.id, y.year, e)}
                        className="flex min-w-0 flex-1 items-center gap-2"
                      >
                        <span
                          className={cn(
                            'h-1.5 w-1.5 shrink-0 rounded-full transition-all',
                            yearActive
                              ? 'scale-125 bg-primary'
                              : 'bg-muted-foreground/50 group-hover/nav-year:bg-foreground'
                          )}
                        />
                        <span className="font-mono text-xs tracking-tight sm:text-sm">
                          {y.year} 年
                        </span>
                      </a>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="font-mono text-xs text-muted-foreground">
                          {isFiltered ? `${y.visibleCount}/${y.count} 篇` : `${y.count} 篇`}
                        </span>
                        {y.months.length > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleYear(y.year)}
                            aria-expanded={isExpanded}
                            className="rounded p-0.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            aria-label={`${isExpanded ? '折叠' : '展开'} ${y.year} 年月份目录`}
                          >
                            <ChevronDown
                              className={cn(
                                'h-3.5 w-3.5 transition-transform duration-200',
                                isExpanded ? 'rotate-0' : '-rotate-90'
                              )}
                            />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* 融合的年度发文占比细条，替代冗余的独立分布卡片 */}
                    <div
                      className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted/80"
                      aria-hidden="true"
                    >
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-300',
                          yearActive
                            ? 'bg-primary'
                            : 'bg-primary/40 group-hover/nav-year:bg-primary/65'
                        )}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>

                  {/* 月份子列表 */}
                  {isExpanded && y.months.length > 0 && (
                    <div className="ml-4 mt-1 space-y-0.5 border-l border-border/60 pl-2">
                      {y.months.map((m) => {
                        const monthActive = activeId === m.id;
                        return (
                          <a
                            id={`nav-item-${m.id}`}
                            key={m.id}
                            href={`#${m.id}`}
                            data-astro-history="replace"
                            onClick={(e) => scrollToAnchor(m.id, y.year, e)}
                            className={cn(
                              'flex items-center justify-between rounded px-2 py-1 text-xs transition-colors',
                              monthActive
                                ? 'bg-primary/15 font-medium text-primary'
                                : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground'
                            )}
                          >
                            <span>{m.label}</span>
                            <span className="font-mono text-[0.7rem] text-muted-foreground/75">
                              {isFiltered ? `${m.visibleCount}/${m.count}` : m.count}
                            </span>
                          </a>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </nav>
    </div>
  );
}
