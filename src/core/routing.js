import { ELEMENT_TYPES, ELEMENT_CONFIG } from './model.js';

export function computeWaypoints(source, target, existingConnections, elements) {
  const result = [];

  const sourceAnchors = getAnchors(source);
  const targetAnchors = getAnchors(target);

  let bestPair = null;
  let bestDistance = Infinity;

  for (const sa of Object.values(sourceAnchors)) {
    for (const ta of Object.values(targetAnchors)) {
      const d = Math.hypot(sa.x - ta.x, sa.y - ta.y);
      if (d < bestDistance) {
        bestDistance = d;
        bestPair = { start: sa, end: ta };
      }
    }
  }

  const { start, end } = bestPair;
  result.push({ x: start.x, y: start.y });

  const rects = elements
    .filter(e => e.id !== source.id && e.id !== target.id)
    .map(e => ({ x: e.x, y: e.y, w: e.width, h: e.height }));

  const expandedRects = rects.map(r => ({
    x: r.x - 15,
    y: r.y - 15,
    w: r.w + 30,
    h: r.h + 30
  }));

  const path = routeOrthogonal(start, end, expandedRects);

  for (let i = 1; i < path.length - 1; i++) {
    result.push(path[i]);
  }

  result.push({ x: end.x, y: end.y });

  return result;
}

function getAnchors(element) {
  const { x, y, width, height } = element;
  const cx = x + width / 2;
  const cy = y + height / 2;
  const r = Math.min(width, height) / 2;

  const isCircle = element.type === ELEMENT_TYPES.START_EVENT ||
                   element.type === ELEMENT_TYPES.END_EVENT;
  const isDiamond = element.type === ELEMENT_TYPES.EXCLUSIVE_GATEWAY ||
                    element.type === ELEMENT_TYPES.PARALLEL_GATEWAY;

  if (isCircle) {
    return {
      top: { x: cx, y: cy - r },
      bottom: { x: cx, y: cy + r },
      left: { x: cx - r, y: cy },
      right: { x: cx + r, y: cy }
    };
  } else if (isDiamond) {
    return {
      top: { x: cx, y: y },
      bottom: { x: cx, y: y + height },
      left: { x: x, y: cy },
      right: { x: x + width, y: cy }
    };
  } else {
    return {
      top: { x: cx, y: y },
      bottom: { x: cx, y: y + height },
      left: { x: x, y: cy },
      right: { x: x + width, y: cy }
    };
  }
}

function routeOrthogonal(start, end, obstacles) {
  const path = [{ x: start.x, y: start.y }];

  const dx = end.x - start.x;
  const dy = end.y - start.y;

  const directP1 = { x: start.x, y: end.y };
  const directP2 = { x: end.x, y: start.y };

  const route1 = hasIntersection([start, directP1, end], obstacles);
  const route2 = hasIntersection([start, directP2, end], obstacles);

  if (!route1 && Math.abs(dy) >= Math.abs(dx)) {
    if (directP1.x !== start.x || directP1.y !== start.y) path.push(directP1);
    path.push(end);
    return path;
  }
  if (!route2) {
    if (directP2.x !== start.x || directP2.y !== start.y) path.push(directP2);
    path.push(end);
    return path;
  }
  if (!route1) {
    if (directP1.x !== start.x || directP1.y !== start.y) path.push(directP1);
    path.push(end);
    return path;
  }

  const midX = (start.x + end.x) / 2;
  const midY = (start.y + end.y) / 2;

  const candidates = [
    [{ x: start.x, y: midY }, { x: end.x, y: midY }],
    [{ x: midX, y: start.y }, { x: midX, y: end.y }],
    [{ x: start.x, y: midY - 50 }, { x: end.x, y: midY - 50 }],
    [{ x: start.x, y: midY + 50 }, { x: end.x, y: midY + 50 }],
    [{ x: midX - 50, y: start.y }, { x: midX - 50, y: end.y }],
    [{ x: midX + 50, y: start.y }, { x: midX + 50, y: end.y }]
  ];

  for (const [m1, m2] of candidates) {
    const candidatePath = [start, m1, m2, end];
    if (!hasIntersection(candidatePath, obstacles)) {
      if (m1.x !== start.x || m1.y !== start.y) path.push(m1);
      if (m2.x !== m1.x || m2.y !== m1.y) path.push(m2);
      path.push(end);
      return path;
    }
  }

  if (Math.abs(dy) >= Math.abs(dx)) {
    if (directP1.x !== start.x || directP1.y !== start.y) path.push(directP1);
  } else {
    if (directP2.x !== start.x || directP2.y !== start.y) path.push(directP2);
  }
  path.push(end);
  return path;
}

function hasIntersection(points, obstacles) {
  for (let i = 0; i < points.length - 1; i++) {
    const p1 = points[i];
    const p2 = points[i + 1];
    for (const rect of obstacles) {
      if (lineIntersectsRect(p1, p2, rect)) return true;
    }
  }
  return false;
}

function lineIntersectsRect(p1, p2, rect) {
  if (pointInRect(p1, rect) || pointInRect(p2, rect)) return true;

  const corners = [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.w, y: rect.y },
    { x: rect.x + rect.w, y: rect.y + rect.h },
    { x: rect.x, y: rect.y + rect.h }
  ];

  for (let i = 0; i < 4; i++) {
    if (lineIntersectsLine(p1, p2, corners[i], corners[(i + 1) % 4])) return true;
  }

  return false;
}

function pointInRect(p, rect) {
  return p.x > rect.x && p.x < rect.x + rect.w &&
         p.y > rect.y && p.y < rect.y + rect.h;
}

function lineIntersectsLine(a, b, c, d) {
  const d1 = direction(c, d, a);
  const d2 = direction(c, d, b);
  const d3 = direction(a, b, c);
  const d4 = direction(a, b, d);

  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
      ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }

  if (d1 === 0 && onSegment(c, d, a)) return true;
  if (d2 === 0 && onSegment(c, d, b)) return true;
  if (d3 === 0 && onSegment(a, b, c)) return true;
  if (d4 === 0 && onSegment(a, b, d)) return true;

  return false;
}

function direction(p1, p2, p3) {
  return (p3.x - p1.x) * (p2.y - p1.y) - (p2.x - p1.x) * (p3.y - p1.y);
}

function onSegment(p1, p2, p) {
  return Math.min(p1.x, p2.x) <= p.x && p.x <= Math.max(p1.x, p2.x) &&
         Math.min(p1.y, p2.y) <= p.y && p.y <= Math.max(p1.y, p2.y);
}
