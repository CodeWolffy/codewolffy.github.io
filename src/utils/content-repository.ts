import { getCollection, type CollectionEntry } from 'astro:content';
import type { MusicTrack } from '@/components/music/FloatingMusicPlayer';
import { getMusicTracks } from './music-tracks';
import {
  createSeriesSummaries,
  createTaxonomyNameMap,
  getPostSeriesMap,
  getPublicBlogPostsSorted,
  type BlogPost,
  type SeriesEntry,
  type SeriesSummary,
} from './posts';
import { getSiteSettings, type SiteSettings } from './site-settings';

export interface SiteContentSnapshot {
  settings: SiteSettings;
  posts: BlogPost[];
  categories: CollectionEntry<'categories'>[];
  tags: CollectionEntry<'tags'>[];
  series: SeriesEntry[];
  categoryMap: Map<string, string>;
  tagMap: Map<string, string>;
  seriesByPostId: Map<string, SeriesEntry>;
  seriesSummaries: SeriesSummary[];
  footerSeries: SeriesSummary[];
  musicTracks: MusicTrack[];
}

let cachedSnapshotPromise: Promise<SiteContentSnapshot> | null = null;

async function buildSiteContentSnapshot(): Promise<SiteContentSnapshot> {
  const [settings, posts, categories, tags, series, musicTracks] = await Promise.all([
    getSiteSettings(),
    getPublicBlogPostsSorted(),
    getCollection('categories'),
    getCollection('tags'),
    getCollection('series'),
    getMusicTracks(),
  ]);

  const categoryMap = createTaxonomyNameMap(categories);
  const tagMap = createTaxonomyNameMap(tags);
  const seriesByPostId = getPostSeriesMap(series);
  const seriesSummaries = createSeriesSummaries(series, posts);
  const footerSeries = seriesSummaries.filter((summary) => summary.postCount > 0).slice(0, 4);

  return {
    settings,
    posts,
    categories,
    tags,
    series,
    categoryMap,
    tagMap,
    seriesByPostId,
    seriesSummaries,
    footerSeries,
    musicTracks,
  };
}

/**
 * 构建期单次拉取并复用站点共享集合与索引，避免 300+ 静态页逐页重查；
 * 本地开发模式每次直查，保证内容热更新即时生效。
 */
export function getSiteContentSnapshot(): Promise<SiteContentSnapshot> {
  if (import.meta.env.DEV) {
    return buildSiteContentSnapshot();
  }

  cachedSnapshotPromise ??= buildSiteContentSnapshot();
  return cachedSnapshotPromise;
}
