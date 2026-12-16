import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { RecordCover } from './RecordCover';

export interface PlaylistItemView {
  audio: string;
  title: string;
  artist: string;
  album?: string;
  coverUrl?: string;
}

interface PlayerPlaylistProps {
  items: PlaylistItemView[];
  currentIndex: number;
  isPlaying: boolean;
  onSelectTrack: (index: number) => void;
}

export function PlayerPlaylist({
  items,
  currentIndex,
  isPlaying,
  onSelectTrack,
}: PlayerPlaylistProps) {
  const activeTrackItemRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    activeTrackItemRef.current?.scrollIntoView({
      block: 'nearest',
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ? 'instant'
        : 'smooth',
    });
  }, [currentIndex]);

  return (
    <div className="mt-3 rounded-xl border border-border/60 bg-background/60 p-2">
      <div className="mb-2 flex items-center justify-between px-1 text-[11px] text-muted-foreground">
        <span>播放列表</span>
        <span>{items.length} 首</span>
      </div>
      <div className="space-y-1" data-player-interactive="true">
        {items.map((track, index) => {
          const isCurrentTrack = index === currentIndex;

          return (
            <button
              key={track.audio}
              ref={isCurrentTrack ? activeTrackItemRef : undefined}
              type="button"
              onClick={() => onSelectTrack(index)}
              className={cn(
                'flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left transition-colors hover:bg-accent',
                isCurrentTrack && 'bg-primary/10 text-foreground ring-1 ring-primary/20'
              )}
              aria-current={isCurrentTrack ? 'true' : undefined}
            >
              <RecordCover
                coverUrl={track.coverUrl}
                title={track.title}
                isPlaying={isCurrentTrack && isPlaying}
                className="h-8 w-8 shrink-0 rounded-md ring-1 ring-border/50"
                iconClassName="h-4 w-4"
                centerClassName="h-1.5 w-1.5"
              />
              <div className="min-w-0 flex-1">
                <div className="truncate text-xs font-medium text-foreground">{track.title}</div>
                <div className="truncate text-[11px] text-muted-foreground">
                  {track.artist}
                  {track.album ? ` · ${track.album}` : ''}
                </div>
              </div>
              {isCurrentTrack && (
                <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-[10px] text-primary-foreground">
                  当前
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
