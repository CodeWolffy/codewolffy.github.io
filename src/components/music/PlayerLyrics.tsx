import { getActiveLyricIndex } from './player-utils';

export interface SyncedLyricLine {
  time: number;
  text: string;
}

interface PlayerLyricsProps {
  syncedLyrics: SyncedLyricLine[];
  plainLyrics?: string;
  progress: number;
  onSeek: (time: number) => void;
}

export function PlayerLyrics({ syncedLyrics, plainLyrics, progress, onSeek }: PlayerLyricsProps) {
  const hasLyrics = syncedLyrics.length > 0 || Boolean(plainLyrics);
  if (!hasLyrics) return null;

  const activeLyricIndex =
    syncedLyrics.length > 0 ? getActiveLyricIndex(syncedLyrics, progress) : -1;
  const activeLyric = activeLyricIndex >= 0 ? syncedLyrics[activeLyricIndex] : undefined;
  const previousLyric = activeLyricIndex > 0 ? syncedLyrics[activeLyricIndex - 1] : undefined;
  const nextLyric = activeLyricIndex >= 0 ? syncedLyrics[activeLyricIndex + 1] : syncedLyrics[0];

  return (
    <div className="mt-3 rounded-xl border border-border/60 bg-background/60 px-3 py-2 text-center">
      {syncedLyrics.length > 0 ? (
        <div className="space-y-1" aria-live="polite">
          {previousLyric ? (
            <button
              type="button"
              onClick={() => onSeek(previousLyric.time)}
              className="line-clamp-1 min-h-5 w-full cursor-pointer text-center text-xs leading-relaxed text-muted-foreground transition-colors hover:text-foreground"
              title={`跳转到：${previousLyric.text}`}
            >
              {previousLyric.text}
            </button>
          ) : (
            <p className="line-clamp-1 min-h-5 text-xs leading-relaxed text-muted-foreground select-none">
              &nbsp;
            </p>
          )}
          <p className="line-clamp-1 min-h-6 text-sm font-medium leading-relaxed text-foreground">
            {activeLyric?.text || '♪ 前奏中 ♪'}
          </p>
          {nextLyric ? (
            <button
              type="button"
              onClick={() => onSeek(nextLyric.time)}
              className="line-clamp-1 min-h-5 w-full cursor-pointer text-center text-xs leading-relaxed text-muted-foreground transition-colors hover:text-foreground"
              title={`跳转到：${nextLyric.text}`}
            >
              {nextLyric.text}
            </button>
          ) : (
            <p className="line-clamp-1 min-h-5 text-xs leading-relaxed text-muted-foreground select-none">
              &nbsp;
            </p>
          )}
        </div>
      ) : (
        <p className="line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-muted-foreground">
          {plainLyrics}
        </p>
      )}
    </div>
  );
}
