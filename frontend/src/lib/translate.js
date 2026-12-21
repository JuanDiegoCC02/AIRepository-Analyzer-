// The backend answers with fixed English sentences. This file translates the
// ones it knows and leaves any other text exactly as it came.

const EXACT = new Map([

  // Health
  ["Excellent project documentation.", "Documentación del proyecto excelente."],
  ["Documentation should be improved.", "La documentación debe mejorar."],
  ["Repository is actively maintained.", "El repositorio se mantiene activamente."],
  ["Development activity is low.", "La actividad de desarrollo es baja."],
  ["Strong community engagement.", "Buena participación de la comunidad."],
  ["Community engagement is limited.", "La participación de la comunidad es limitada."],
  ["Code quality indicators are strong.", "Los indicadores de calidad de código son sólidos."],
  ["Code quality can be improved.", "La calidad del código puede mejorar."],
  
  // Recommendations
  [
    "Increase project visibility by improving the README, project description, documentation and community engagement.",
    "Aumenta la visibilidad del proyecto mejorando el README, la descripción, la documentación y la participación de la comunidad.",
  ],
  [
    "Consider improving project visibility and community adoption through better documentation and regular project updates.",
    "Considera mejorar la visibilidad y la adopción del proyecto con mejor documentación y actualizaciones periódicas.",
  ],
  [
    "Repository activity is low. Consider making more frequent commits and maintaining a regular development cycle.",
    "La actividad es baja. Considera hacer commits más frecuentes y mantener un ciclo de desarrollo regular.",
  ],
  [
    "Consider increasing development activity through regular updates, maintenance and feature improvements.",
    "Considera aumentar la actividad con actualizaciones regulares, mantenimiento y mejoras de funciones.",
  ],
  [
    "Improve the project documentation by expanding the README with installation instructions, usage examples, project structure and development guidelines.",
    "Mejora la documentación ampliando el README con instrucciones de instalación, ejemplos de uso, estructura del proyecto y guías de desarrollo.",
  ],
  [
    "Improve the README and project documentation by adding more detailed usage instructions and examples.",
    "Mejora el README y la documentación con instrucciones de uso y ejemplos más detallados.",
  ],
  [
    "Consider expanding the documentation with additional examples and development guidelines.",
    "Considera ampliar la documentación con más ejemplos y guías de desarrollo.",
  ],
  [
    "Improve maintainability by reviewing project structure, reducing code complexity and separating responsibilities between components and services.",
    "Mejora la mantenibilidad revisando la estructura, reduciendo la complejidad del código y separando responsabilidades entre componentes y servicios.",
  ],
  [
    "Consider improving project structure and reducing unnecessary complexity to make future maintenance easier.",
    "Considera mejorar la estructura del proyecto y reducir la complejidad innecesaria para facilitar el mantenimiento.",
  ],
  [
    "Code quality requires significant improvement. Consider introducing automated testing, improving code organization and applying consistent coding standards.",
    "La calidad del código necesita una mejora importante. Considera introducir pruebas automáticas, organizar mejor el código y aplicar estándares consistentes.",
  ],
  [
    "Improve code quality by increasing test coverage, reducing duplicated code and maintaining consistent coding practices.",
    "Mejora la calidad del código aumentando la cobertura de pruebas, reduciendo el código duplicado y manteniendo prácticas consistentes.",
  ],
  [
    "Consider increasing automated test coverage and reviewing areas of the codebase that may contain unnecessary complexity.",
    "Considera aumentar la cobertura de pruebas automáticas y revisar las zonas del código con complejidad innecesaria.",
  ],
  [
    "Community engagement is limited. Consider improving project documentation, contribution guidelines and issue management to encourage external contributions.",
    "La participación de la comunidad es limitada. Considera mejorar la documentación, las guías de contribución y la gestión de issues para atraer contribuciones externas.",
  ],
  [
    "Improve community engagement by maintaining clear contribution guidelines and responding regularly to issues and discussions.",
    "Mejora la participación de la comunidad con guías de contribución claras y respuestas regulares a issues y discusiones.",
  ],
  [
    "The repository requires significant improvements across multiple quality dimensions before it can be considered production ready.",
    "El repositorio necesita mejoras importantes en varias dimensiones de calidad antes de considerarse listo para producción.",
  ],
  [
    "The repository would benefit from improvements across several quality dimensions before production use.",
    "El repositorio se beneficiaría de mejoras en varias dimensiones de calidad antes de usarse en producción.",
  ],
  [
    "The repository is in good condition but still has several opportunities for improvement.",
    "El repositorio está en buen estado, pero aún tiene varias oportunidades de mejora.",
  ],
  [
    "Repository quality has remained relatively stable. Continue regular maintenance and monitor future analyses.",
    "La calidad del repositorio se ha mantenido estable. Continúa con el mantenimiento regular y revisa los próximos análisis.",
  ],
  [
    "No major improvements are currently required. Continue monitoring repository quality and maintaining regular development activity.",
    "No se requieren mejoras importantes por ahora. Sigue vigilando la calidad y manteniendo una actividad de desarrollo regular.",
  ],
]);

const DIMENSION_NAMES = {
  popularity: "La popularidad",
  activity: "La actividad",
  documentation: "La documentación",
  maintainability: "La mantenibilidad",
  "code quality": "La calidad de código",
  community: "La comunidad",
};

const OVERALL_DROP =
  /^The repository's overall score has decreased by (\d+(?:\.\d+)?) points\. Review recent changes and prioritize the analysis areas showing the largest declines\.$/;
const DIMENSION_DROP = /^([A-Za-z ]+) has declined by (\d+(?:\.\d+)?) points\. Prioritize improvements in this area\.$/;

// Spanish version of a sentence written by the backend (or the same text). 
export function translateBackendText(value) {
  if (typeof value !== "string") return "";

  const text = value.trim();

  if (EXACT.has(text)) return EXACT.get(text);

  const overall = OVERALL_DROP.exec(text);

  if (overall) {
    return `El puntaje general bajó ${overall[1]} puntos. Revisa los cambios recientes y prioriza las áreas con mayores caídas.`;
  }

  const dimension = DIMENSION_DROP.exec(text);

  if (dimension) {
    const name = DIMENSION_NAMES[dimension[1].trim().toLowerCase()];

    if (name) return `${name} bajó ${dimension[2]} puntos. Prioriza mejoras en esta área.`;
  }

  return text;
}

const MATURITY = { Mature: "Maduro", Stable: "Estable", Growing: "En crecimiento", "Early Stage": "Etapa inicial" };
const MAINTENANCE = { Active: "Activo", Maintained: "Mantenido", Inactive: "Inactivo", Archived: "Archivado", Unknown: "Desconocido" };
const STABILITY = { High: "Alta", Medium: "Media", Low: "Baja" };

const pick = (table, key) => (typeof key === "string" && table[key]) || (typeof key === "string" ? key : "");

export const maturityLabel = (key) => pick(MATURITY, key);
export const maintenanceLabel = (key) => pick(MAINTENANCE, key);
export const stabilityLabel = (key) => pick(STABILITY, key);

export const SIGNAL_LABELS = {
  tests: "Pruebas automáticas",
  ci: "Integración continua (CI)",
  lint_format: "Linter y formato",
  dependencies: "Gestión de dependencias",
  project_docs: "Documentos del proyecto",
  bus_factor: "Dependencia de pocas personas",
  contributor_breadth: "Amplitud de colaboradores",
  issue_backlog: "Issues pendientes",
  external_participation: "Participación externa",
  closure_rate: "Tasa de cierre",
  response_time: "Tiempo de respuesta",
  discussion: "Nivel de discusión",
};

export function signalLabel(key) {
  return SIGNAL_LABELS[key] ?? String(key).replace(/_/g, " ");
}
