export const DIMENSIONS = [
  { key: "popularity", label: "Popularidad" },
  { key: "activity", label: "Actividad" },
  { key: "documentation", label: "Documentación" },
  { key: "maintainability", label: "Mantenibilidad" },
  { key: "code_quality", label: "Calidad de código" },
  { key: "community", label: "Comunidad" },
];

// Same cut-off points as the backend (ScoreBands).
export const STRENGTH_SCORE = 80;
export const WEAKNESS_SCORE = 60;

const LEVELS = {
  Excellent: "Excelente",
  Good: "Bueno",
  Fair: "Aceptable",
  Average: "Regular",
  Poor: "Deficiente",
  "Needs Improvement": "Necesita mejoras",
};

const TRENDS = {
  Improving: "Mejorando",
  Declining: "Empeorando",
  Stable: "Estable",
};

// A finite number between 0 and 100, or null. 
export function cleanScore(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;

  return Math.min(100, Math.max(0, Math.round(value)));
}

export function scoreTone(score) {
  const clean = cleanScore(score);

  if (clean === null) return "none";
  if (clean >= STRENGTH_SCORE) return "good";
  if (clean >= WEAKNESS_SCORE) return "fair";

  return "poor";
}

export function levelLabel(level) {
  return typeof level === "string" ? (LEVELS[level] ?? level) : "";
}

export function trendLabel(trend) {
  return typeof trend === "string" ? (TRENDS[trend] ?? "") : "";
}

export function formatNumber(value) {
  if (typeof value !== "number" || !Number.isFinite(value)) return "—";

  return new Intl.NumberFormat("es-CR").format(value);
}

export function formatDate(value) {
  const date = new Date(value);

  if (typeof value !== "string" || Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("es-CR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

// Text from the API, or "" when it is not text. 
export function text(value) {
  return typeof value === "string" ? value : "";
}

/*
  Recommendations arrive as a list in a fresh analysis and as one text
  (one per line) when they are read from the history.
 */
export function toList(value) {
  const items = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split("\n")
      : [];

  return items
    .filter((item) => typeof item === "string")
    .map((item) => item.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
}
