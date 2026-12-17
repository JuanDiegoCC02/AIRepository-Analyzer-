import { trendLabel } from "../../lib/format.js";
import Badge from "../ui/Badge.jsx";

const ICON = { Improving: "▲", Declining: "▼", Stable: "■" };
const TONE = { Improving: "good", Declining: "poor", Stable: "neutral" };

export default function TrendBadge({ trend, difference }) {
  const label = trendLabel(trend);

  if (!label) return null;

  const number = typeof difference === "number" && Number.isFinite(difference) ? ` (${difference > 0 ? "+" : ""}${difference})` : "";

  return (
    <Badge tone={TONE[trend]} title="Cambio frente al análisis anterior comparable">
      <span aria-hidden="true">{ICON[trend]}</span> {label}
      {number}
    </Badge>
  );
}
