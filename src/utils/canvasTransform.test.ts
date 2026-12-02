import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_ZOOM,
  MIN_ZOOM,
  applyPinchStep,
  clampTransformToBounds,
  clampZoom,
  estimatePanVelocity,
  getCoverMinZoom,
  getDistance,
  getMidpoint,
  zoomAroundPoint,
} from './canvasTransform';

test('clampZoom bounds zoom within MIN_ZOOM and MAX_ZOOM', () => {
  assert.equal(clampZoom(0.01), MIN_ZOOM);
  assert.equal(clampZoom(5.0), MAX_ZOOM);
  assert.equal(clampZoom(1.25), 1.25);
});

test('zoomAroundPoint keeps the focal point stationary in canvas coordinates', () => {
  const initial = { x: 100, y: 50, zoom: 1.0 };
  const focalX = 400;
  const focalY = 300;
  // Canvas coordinate under focal point before zoom: (400-100)/1 = 300, (300-50)/1 = 250
  const zoomed = zoomAroundPoint(initial, 2.0, focalX, focalY);
  assert.equal(zoomed.zoom, 2.0);
  // Canvas coordinate under focal point after zoom must still be (300, 250):
  assert.equal((focalX - zoomed.x) / zoomed.zoom, 300);
  assert.equal((focalY - zoomed.y) / zoomed.zoom, 250);
});

test('applyPinchStep zooms in when fingers spread apart and pans with midpoint', () => {
  const initial = { x: 0, y: 0, zoom: 1.0 };
  const prevP1 = { x: 200, y: 200 };
  const prevP2 = { x: 300, y: 200 };
  // Spread fingers to 2x distance, shifted +20px right
  const nextP1 = { x: 170, y: 200 };
  const nextP2 = { x: 370, y: 200 };

  assert.equal(getDistance(prevP1, prevP2), 100);
  assert.deepEqual(getMidpoint(prevP1, prevP2), { x: 250, y: 200 });

  const result = applyPinchStep(initial, prevP1, prevP2, nextP1, nextP2);
  assert.equal(result.zoom, 2.0);
  // Midpoint moved +20 in X; canvas point (250, 200) should now map to new midpoint (270, 200)
  assert.equal(result.x + 250 * result.zoom, 270);
  assert.equal(result.y + 200 * result.zoom, 200);
});

test('getCoverMinZoom and clampTransformToBounds prevent zooming or panning outside poster frame', () => {
  const bounds = {
    viewportWidth: 390,
    viewportHeight: 700,
    contentWidth: 13500,
    contentHeight: 1280,
  };
  const minZoom = getCoverMinZoom(bounds);
  assert.ok(Math.abs(minZoom - 700 / 1280) < 1e-6);

  // Attempting to zoom out to 0.05 or pan past top/left edges locks cleanly inside the frame
  const clamped = clampTransformToBounds({ x: 120, y: 80, zoom: 0.05 }, bounds);
  assert.equal(clamped.zoom, minZoom);
  assert.equal(clamped.x, 0);
  assert.equal(clamped.y, 0);

  // Attempting to pan past bottom-right edge locks to viewport - scaledContent
  const zoomedIn = clampTransformToBounds({ x: -20000, y: -5000, zoom: 1.0 }, bounds);
  assert.equal(zoomedIn.x, bounds.viewportWidth - bounds.contentWidth);
  assert.equal(zoomedIn.y, bounds.viewportHeight - bounds.contentHeight);
});

test('estimatePanVelocity normalizes input speed across pointer event rates', () => {
  const at60Hz = estimatePanVelocity({ x: 0, y: 0 }, { x: 6, y: 0 }, 16.6667);
  const at120Hz = estimatePanVelocity({ x: 0, y: 0 }, { x: 3, y: 0 }, 8.3333);

  assert.ok(Math.abs(at60Hz.x - at120Hz.x) < 0.001);
  assert.equal(at60Hz.y, 0);
});

test('estimatePanVelocity smooths movement, limits spikes, and clears stale samples', () => {
  const smoothed = estimatePanVelocity({ x: 4, y: 0 }, { x: 8, y: 0 }, 16.6667);
  assert.ok(smoothed.x > 4);
  assert.ok(smoothed.x < 8.1);

  const capped = estimatePanVelocity({ x: 0, y: 0 }, { x: 5000, y: -5000 }, 1);
  assert.deepEqual(capped, { x: 14.4, y: -14.4 });
  assert.deepEqual(estimatePanVelocity({ x: 5, y: -2 }, { x: 2, y: 3 }, 150), { x: 0, y: 0 });
});
