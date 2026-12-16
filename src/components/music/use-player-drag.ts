import { useCallback, useLayoutEffect, useRef, type PointerEvent, type RefObject } from 'react';
import {
  PLAYER_DRAG_THRESHOLD,
  applyPlayerAnchorStyle,
  capturePointer,
  clampPlayerAnchor,
  clampPlayerPosition,
  clearPlayerAnchorStyle,
  getPlayerAnchorFromPosition,
  isSameAnchor,
  persistPlayerAnchor,
  resetPlayerDragStyle,
  type PlayerDragState,
  type PlayerTransitionAnchor,
} from './player-utils';

interface UsePlayerDragOptions {
  playerRef: RefObject<HTMLDivElement | null>;
  playerSurfaceRef: RefObject<HTMLDivElement | null>;
  capsuleRef: RefObject<HTMLButtonElement | null>;
  isCollapsed: boolean;
  isMobile: boolean;
  playerAnchor: PlayerTransitionAnchor | null;
  setPlayerAnchor: React.Dispatch<React.SetStateAction<PlayerTransitionAnchor | null>>;
}

export function usePlayerDrag({
  playerRef,
  playerSurfaceRef,
  capsuleRef,
  isCollapsed,
  isMobile,
  playerAnchor,
  setPlayerAnchor,
}: UsePlayerDragOptions) {
  const dragStateRef = useRef<PlayerDragState | null>(null);
  const suppressPlayerClickRef = useRef(false);

  const commitPlayerAnchor = useCallback(
    (nextAnchor: PlayerTransitionAnchor, player = playerRef.current) => {
      if (player && (isCollapsed || !isMobile)) applyPlayerAnchorStyle(player, nextAnchor);
      persistPlayerAnchor(nextAnchor);

      setPlayerAnchor((anchor) =>
        anchor && isSameAnchor(anchor, nextAnchor) ? anchor : nextAnchor
      );
    },
    [isCollapsed, isMobile, playerRef, setPlayerAnchor]
  );

  useLayoutEffect(() => {
    const player = playerRef.current;
    const surface = playerSurfaceRef.current;
    if (!player || !surface) return;

    const positionPlayer = () => {
      if (isMobile && !isCollapsed) {
        clearPlayerAnchorStyle(player);
        return;
      }
      const { width, height } = surface.getBoundingClientRect();
      const preferredAnchor: PlayerTransitionAnchor = playerAnchor ?? {
        horizontal: { edge: 'right', offset: window.innerWidth >= 768 ? 24 : 16 },
        vertical: { edge: 'bottom', offset: 96 },
      };
      // Clamp both the default and dragged positions, without overwriting the user's saved anchor.
      applyPlayerAnchorStyle(player, clampPlayerAnchor(preferredAnchor, width, height));
    };

    positionPlayer();
    const observer = new ResizeObserver(positionPlayer);
    observer.observe(surface);
    window.addEventListener('resize', positionPlayer);
    window.visualViewport?.addEventListener('resize', positionPlayer);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', positionPlayer);
      window.visualViewport?.removeEventListener('resize', positionPlayer);
    };
  }, [isMobile, isCollapsed, playerAnchor, playerRef, playerSurfaceRef]);

  const handlePlayerPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    const player = playerSurfaceRef.current;
    if (!player || !isCollapsed || !event.isPrimary || event.button !== 0) return;

    capturePointer(capsuleRef.current ?? event.currentTarget, event.pointerId);

    const { width, height, left, top } = player.getBoundingClientRect();

    dragStateRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      originX: left,
      originY: top,
      width,
      height,
      visualX: left,
      visualY: top,
      frameId: null,
      moved: false,
    };
  };

  const handlePlayerPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const dragState = dragStateRef.current;
    const player = playerSurfaceRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId || !player) return;

    const deltaX = event.clientX - dragState.startX;
    const deltaY = event.clientY - dragState.startY;
    const moved = dragState.moved || Math.hypot(deltaX, deltaY) > PLAYER_DRAG_THRESHOLD;

    if (!moved) return;

    if (!dragState.moved) capturePointer(event.currentTarget, event.pointerId);

    dragState.moved = true;
    suppressPlayerClickRef.current = true;
    event.preventDefault();

    const nextPosition = clampPlayerPosition(
      {
        x: dragState.originX + deltaX,
        y: dragState.originY + deltaY,
      },
      dragState.width,
      dragState.height
    );

    dragState.visualX = nextPosition.x;
    dragState.visualY = nextPosition.y;

    if (dragState.frameId !== null) return;

    player.dataset.dragging = 'true';
    player.style.willChange = 'transform';
    dragState.frameId = window.requestAnimationFrame(() => {
      dragState.frameId = null;
      player.style.transform = `translate3d(${dragState.visualX - dragState.originX}px, ${
        dragState.visualY - dragState.originY
      }px, 0)`;
    });
  };

  const handlePlayerPointerEnd = (event: PointerEvent<HTMLDivElement>) => {
    const dragState = dragStateRef.current;
    const surface = playerSurfaceRef.current;
    const player = playerRef.current;
    if (!dragState || dragState.pointerId !== event.pointerId || !surface || !player) return;

    dragStateRef.current = null;
    if (dragState.frameId !== null) {
      window.cancelAnimationFrame(dragState.frameId);
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (capsuleRef.current?.hasPointerCapture(event.pointerId)) {
      capsuleRef.current.releasePointerCapture(event.pointerId);
    }

    if (dragState.moved) {
      const nextPosition = clampPlayerPosition(
        { x: dragState.visualX, y: dragState.visualY },
        dragState.width,
        dragState.height
      );
      const nextAnchor = getPlayerAnchorFromPosition(
        nextPosition,
        dragState.width,
        dragState.height
      );
      resetPlayerDragStyle(surface);
      commitPlayerAnchor(nextAnchor, player);

      window.setTimeout(() => {
        suppressPlayerClickRef.current = false;
      }, 0);
      return;
    }

    resetPlayerDragStyle(surface);
  };

  const consumeSuppressedClick = () => {
    if (!suppressPlayerClickRef.current) return false;
    suppressPlayerClickRef.current = false;
    return true;
  };

  return {
    handlePlayerPointerDown,
    handlePlayerPointerMove,
    handlePlayerPointerEnd,
    consumeSuppressedClick,
  };
}
