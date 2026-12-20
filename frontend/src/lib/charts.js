// Geometry for the SVG charts. Pure functions, so they can be tested.

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

// A finite number from 0 to 100 (anything else counts as 0). 
export function chartValue(value) {
  return typeof value === "number" && Number.isFinite(value) ? clamp(value, 0, 100) : 0;
}

// Point of axis `index` (of `total`, starting at the top) at `radius`. 
export function polarPoint(center, radius, index, total) {
  const angle = (Math.PI * 2 * index) / total - Math.PI / 2;

  return { x: center + radius * Math.cos(angle), y: center + radius * Math.sin(angle) };
}

const fmt = (n) => Number(n.toFixed(2));

// "x,y x,y ..." for a polygon whose vertex distance is value/100 * radius. 
export function radarPoints(values, center, radius) {
  return values
    .map((value, index) => {
      const point = polarPoint(center, (chartValue(value) / 100) * radius, index, values.length);

      return `${fmt(point.x)},${fmt(point.y)}`;
    })
    .join(" ");
}

// Closed polygon of a grid ring at `level` percent. 
export function gridPoints(level, total, center, radius) {
  return radarPoints(Array.from({ length: total }, () => level), center, radius);
}

// stroke-dasharray that fills `value` percent of a circle of `radius`. 
export function ringDash(value, radius) {
  const circumference = 2 * Math.PI * radius;
  const filled = (chartValue(value) / 100) * circumference;

  return `${fmt(filled)} ${fmt(circumference)}`;
}

/**
  Segments for the languages bar: the biggest ones, the rest grouped as
  "Otros". Percentages are recomputed so the bar always adds up to 100.
 */
export function languageSegments(languages, maxSegments = 6) {
  const valid = (Array.isArray(languages) ? languages : [])
    .filter((item) => item && typeof item.language === "string" && Number.isFinite(item.percentage) && item.percentage > 0)
    .map((item) => ({ name: item.language, value: item.percentage }))
    .sort((a, b) => b.value - a.value);

  const total = valid.reduce((sum, item) => sum + item.value, 0);

  if (total <= 0) return [];

  const head = valid.slice(0, maxSegments);
  const rest = valid.slice(maxSegments);

  if (rest.length) head.push({ name: "Otros", value: rest.reduce((sum, item) => sum + item.value, 0) });

  return head.map((item) => ({ name: item.name, percent: fmt((item.value / total) * 100) }));
}
