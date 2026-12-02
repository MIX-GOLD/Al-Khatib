export interface CanvasTransformState {
  x: number;
  y: number;
  zoom: number;
}

export interface ViewportContentBounds {
  viewportWidth: number;
  viewportHeight: number;
  contentWidth: number;
  contentHeight: number;
}

export const MIN_ZOOM = 0.04;
export const MAX_ZOOM = 2.8;

export function clampZoom(zoom: number, minZoom = MIN_ZOOM): number {
  const effectiveMin = Math.min(Math.max(minZoom, MIN_ZOOM), MAX_ZOOM);
  return Math.min(Math.max(zoom, effectiveMin), MAX_ZOOM);
}

/**
 * Minimum zoom required so the poster covers 100% of the viewport width and height,
 * preventing shrinking smaller than the frame or revealing empty space outside the border.
 */
export function getCoverMinZoom(bounds: ViewportContentBounds): number {
  if (
    bounds.viewportWidth <= 0 ||
    bounds.viewportHeight <= 0 ||
    bounds.contentWidth <= 0 ||
    bounds.contentHeight <= 0
  ) {
    return MIN_ZOOM;
  }
  const coverZoom = Math.max(
    bounds.viewportWidth / bounds.contentWidth,
    bounds.viewportHeight / bounds.contentHeight
  );
  return Math.min(Math.max(coverZoom, MIN_ZOOM), MAX_ZOOM);
}

/**
 * Clamps zoom >= coverMinZoom and constrains pan (x, y) so the poster edges
 * never pull inside the viewport edges.
 */
export function clampTransformToBounds(
  state: CanvasTransformState,
  bounds?: ViewportContentBounds
): CanvasTransformState {
  if (!bounds || bounds.viewportWidth <= 0 || bounds.viewportHeight <= 0) {
    return {
      x: state.x,
      y: state.y,
      zoom: clampZoom(state.zoom),
    };
  }

  const minZoom = getCoverMinZoom(bounds);
  const zoom = clampZoom(state.zoom, minZoom);
  const scaledW = bounds.contentWidth * zoom;
  const scaledH = bounds.contentHeight * zoom;

  const x =
    scaledW <= bounds.viewportWidth
      ? (bounds.viewportWidth - scaledW) / 2
      : Math.min(Math.max(state.x, bounds.viewportWidth - scaledW), 0);

  const y =
    scaledH <= bounds.viewportHeight
      ? (bounds.viewportHeight - scaledH) / 2
      : Math.min(Math.max(state.y, bounds.viewportHeight - scaledH), 0);

  return { x, y, zoom };
}

/**
 * Computes a new pan + zoom state such that the point under (focalX, focalY)
 * in viewport coordinates remains fixed on screen during zooming, while respecting
 * frame boundary constraints when bounds are provided.
 */
export function zoomAroundPoint(
  current: CanvasTransformState,
  nextZoomRaw: number,
  focalX: number,
  focalY: number,
  bounds?: ViewportContentBounds
): CanvasTransformState {
  const minZoom = bounds ? getCoverMinZoom(bounds) : MIN_ZOOM;
  const nextZoom = clampZoom(nextZoomRaw, minZoom);
  if (nextZoom === current.zoom) {
    return clampTransformToBounds(current, bounds);
  }

  const scaleRatio = nextZoom / current.zoom;
  const nextX = focalX - (focalX - current.x) * scaleRatio;
  const nextY = focalY - (focalY - current.y) * scaleRatio;

  return clampTransformToBounds(
    {
      x: nextX,
      y: nextY,
      zoom: nextZoom,
    },
    bounds
  );
}

export interface Point2D {
  x: number;
  y: number;
}

/**
 * Estimate drag velocity in pixels per 60 Hz frame, smoothing pointer noise
 * while keeping the inertial glide consistent across input event rates.
 */
export function estimatePanVelocity(
  previousVelocity: Point2D,
  delta: Point2D,
  elapsedMs: number,
  smoothing = 0.4
): Point2D {
  if (!Number.isFinite(elapsedMs) || elapsedMs <= 0 || elapsedMs > 120) {
    return { x: 0, y: 0 };
  }

  const blend = Math.min(Math.max(smoothing, 0), 1);
  const frameScale = 1000 / (60 * elapsedMs);
  const maxFrameVelocity = 36;
  const sampleX = Math.min(Math.max(delta.x * frameScale, -maxFrameVelocity), maxFrameVelocity);
  const sampleY = Math.min(Math.max(delta.y * frameScale, -maxFrameVelocity), maxFrameVelocity);

  return {
    x: previousVelocity.x * (1 - blend) + sampleX * blend,
    y: previousVelocity.y * (1 - blend) + sampleY * blend,
  };
}

export function getDistance(p1: Point2D, p2: Point2D): number {
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  return Math.hypot(dx, dy);
}

export function getMidpoint(p1: Point2D, p2: Point2D): Point2D {
  return {
    x: (p1.x + p2.x) / 2,
    y: (p1.y + p2.y) / 2,
  };
}

/**
 * Applies a two-finger pinch gesture step (scaling + midpoint pan) smoothly.
 */
export function applyPinchStep(
  current: CanvasTransformState,
  prevP1: Point2D,
  prevP2: Point2D,
  nextP1: Point2D,
  nextP2: Point2D,
  bounds?: ViewportContentBounds
): CanvasTransformState {
  const prevDist = getDistance(prevP1, prevP2);
  const nextDist = getDistance(nextP1, nextP2);
  if (prevDist <= 0.5 || nextDist <= 0.5) return current;

  const prevMid = getMidpoint(prevP1, prevP2);
  const nextMid = getMidpoint(nextP1, nextP2);

  // Pan by midpoint delta first, then zoom around the new midpoint
  const panned: CanvasTransformState = {
    x: current.x + (nextMid.x - prevMid.x),
    y: current.y + (nextMid.y - prevMid.y),
    zoom: current.zoom,
  };

  const nextZoom = current.zoom * (nextDist / prevDist);
  return zoomAroundPoint(panned, nextZoom, nextMid.x, nextMid.y, bounds);
}
