import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { getCollection } from 'astro:content';
import type { MusicTrack } from '@/components/music/FloatingMusicPlayer';

const PUBLIC_MUSIC_DIR = path.resolve(process.cwd(), 'public/music');

const splitUrl = (value: string) => {
  const match = value.match(/^([^?#]*)(.*)$/);
  return {
    pathname: match?.[1] ?? value,
    suffix: match?.[2] ?? '',
  };
};

const encodePathname = (pathname: string) =>
  pathname
    .split('/')
    .map((segment) => {
      if (!segment) return segment;

      try {
        return encodeURIComponent(decodeURIComponent(segment));
      } catch {
        return encodeURIComponent(segment);
      }
    })
    .join('/');

const isMp3Url = (value: string) => /\.mp3(?:$|[?#])/i.test(value);

const toMusicUrl = (value: string) => {
  const trimmed = value.trim().replace(/\\/g, '/');
  if (!trimmed || !isMp3Url(trimmed)) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;

  const publicPath = trimmed.replace(/^\/?public\//, '');
  const absolutePath = publicPath.startsWith('/') ? publicPath : `/${publicPath}`;
  const { pathname, suffix } = splitUrl(absolutePath);

  return `${encodePathname(pathname)}${suffix}`;
};

async function collectPublicMp3Paths(directory: string, relativeBase = ''): Promise<string[]> {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    const files: string[] = [];

    for (const entry of entries) {
      const nextRelative = relativeBase ? `${relativeBase}/${entry.name}` : entry.name;
      const fullPath = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await collectPublicMp3Paths(fullPath, nextRelative)));
      } else if (entry.isFile() && /\.mp3$/i.test(entry.name)) {
        files.push(`/music/${nextRelative}`);
      }
    }

    return files;
  } catch {
    return [];
  }
}

const uniqueTracks = (files: string[]): MusicTrack[] => {
  const tracks = new Map<string, MusicTrack>();

  files.forEach((file) => {
    const audio = toMusicUrl(file);
    if (!audio) return;
    tracks.set(audio, { audio });
  });

  return Array.from(tracks.values());
};

export const getMusicTracks = async (): Promise<MusicTrack[]> => {
  const [musicEntries, rawDiscovered] = await Promise.all([
    getCollection('music'),
    collectPublicMp3Paths(PUBLIC_MUSIC_DIR),
  ]);

  const configuredFiles = musicEntries.flatMap((entry) => entry.data.files);

  const discoveredFiles = rawDiscovered
    .map((filePath) => toMusicUrl(filePath))
    .filter((file): file is string => Boolean(file))
    .sort((a, b) => a.localeCompare(b, 'zh-CN'));

  return uniqueTracks([...configuredFiles, ...discoveredFiles]);
};
