import { formatDate, formatNumber } from "../../lib/format.js";
import { maintenanceLabel, maturityLabel, stabilityLabel } from "../../lib/translate.js";
import { isSafeAvatarUrl, isSafeGithubUrl } from "../../lib/validation.js";
import Card from "../ui/Card.jsx";
import Facts from "./Facts.jsx";

const obj = (value) => (value && typeof value === "object" && !Array.isArray(value) ? value : {});

export function MaturityCard({ maturity }) {
  const data = obj(maturity);

  if (!data.level) return null;

  return (
    <Card title="Madurez" subtitle="Qué tan establecido está el proyecto.">
      <Facts
        items={[
          { label: "Nivel", value: maturityLabel(data.level) },
          { label: "Mantenimiento", value: maintenanceLabel(data.maintenance) },
          { label: "Estabilidad", value: stabilityLabel(data.stability) },
          { label: "Antigüedad", value: typeof data.age_years === "number" ? `${data.age_years} años` : "—" },
          { label: "Confianza", value: typeof data.confidence === "number" ? `${data.confidence}%` : "—" },
          { label: "Última actividad", value: formatDate(data.last_activity_at) },
        ]}
      />
    </Card>
  );
}

export function ActivityCard({ commits, releases, readme }) {
  const c = obj(commits);
  const r = obj(releases);
  const m = obj(readme);
  const latest = obj(r.latest_release);
  const latestLink = isSafeGithubUrl(latest.html_url) ? latest.html_url : null;
  const latestName = String(latest.name || latest.tag_name || "");

  return (
    <Card title="Actividad y documentación" subtitle="Datos recientes obtenidos de GitHub.">
      <Facts
        items={[
          {
            label: c.available ? `Commits (últimos ${c.window_days ?? "—"} días)` : "Commits recientes",
            value: c.available ? `${formatNumber(c.commits)}${c.capped ? "+" : ""}` : "No disponible",
          },
          { label: "Autores activos", value: c.available ? formatNumber(c.active_authors) : "—" },
          { label: "Commits de bots", value: c.available ? formatNumber(c.bot_commits) : "—" },
          { label: "Último commit", value: c.available ? formatDate(c.last_commit_at) : "—" },
          { label: "Releases", value: `${formatNumber(r.total_releases)}${r.capped ? "+" : ""}` },
          {
            label: "Última release",
            value: latestName ? (
              latestLink ? <a href={latestLink} target="_blank" rel="noopener noreferrer">{latestName}</a> : latestName
            ) : (
              "—"
            ),
          },
          {
            label: "README",
            value: !m.available ? "No disponible" : m.exists ? `${formatNumber(m.word_count)} palabras, ${formatNumber(m.sections)} secciones` : "No tiene",
          },
        ]}
      />
    </Card>
  );
}

export function TeamCard({ contributors }) {
  const data = obj(contributors);
  const list = (Array.isArray(data.contributors) ? data.contributors : []).filter((item) => item && typeof item.login === "string").slice(0, 8);

  if (!list.length) return null;

  const total = `${formatNumber(data.total_contributors)}${data.capped ? "+" : ""}`;

  return (
    <Card title="Equipo" subtitle={`${total} colaboradores. Los que más aportan:`}>
      <ul className="people">
        {list.map((person) => {
          const link = isSafeGithubUrl(person.html_url) ? person.html_url : null;
          const content = (
            <>
              {isSafeAvatarUrl(person.avatar_url) ? (
                <img src={person.avatar_url} alt="" width="32" height="32" loading="lazy" referrerPolicy="no-referrer" />
              ) : (
                <span className="avatar-fallback" aria-hidden="true">{person.login.slice(0, 1).toUpperCase()}</span>
              )}
              <span className="person-name">{person.login}</span>
              <span className="muted">{formatNumber(person.contributions)}</span>
            </>
          );

          return (
            <li key={person.login}>
              {link ? <a href={link} target="_blank" rel="noopener noreferrer" className="person">{content}</a> : <span className="person">{content}</span>}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
