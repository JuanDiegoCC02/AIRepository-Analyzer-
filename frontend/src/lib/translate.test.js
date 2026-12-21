import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { maintenanceLabel, maturityLabel, signalLabel, stabilityLabel, translateBackendText } from "./translate.js";

describe("translateBackendText", () => {
  it("translates known sentences", () => {
    assert.equal(translateBackendText("Documentation should be improved."), "La documentación debe mejorar.");
    assert.match(translateBackendText("Repository quality has remained relatively stable. Continue regular maintenance and monitor future analyses."), /estable/);
  });

  it("translates the sentences that carry a number", () => {
    assert.equal(
      translateBackendText("The repository's overall score has decreased by 7.5 points. Review recent changes and prioritize the analysis areas showing the largest declines."),
      "El puntaje general bajó 7.5 puntos. Revisa los cambios recientes y prioriza las áreas con mayores caídas.",
    );
    assert.equal(
      translateBackendText("Code quality has declined by 12 points. Prioritize improvements in this area."),
      "La calidad de código bajó 12 puntos. Prioriza mejoras en esta área.",
    );
  });

  it("keeps unknown text as it is and never returns non-strings", () => {
    assert.equal(translateBackendText("Something new"), "Something new");
    assert.equal(translateBackendText("Weird has declined by 3 points. Prioritize improvements in this area."), "Weird has declined by 3 points. Prioritize improvements in this area.");
    for (const bad of [null, undefined, 5, {}, []]) assert.equal(translateBackendText(bad), "");
  });
});

describe("labels", () => {
  it("translates enums and keeps unknown values", () => {
    assert.equal(maturityLabel("Early Stage"), "Etapa inicial");
    assert.equal(maintenanceLabel("Active"), "Activo");
    assert.equal(stabilityLabel("High"), "Alta");
    assert.equal(maturityLabel("Legendary"), "Legendary");
    assert.equal(maturityLabel(null), "");
  });

  it("labels signals", () => {
    assert.equal(signalLabel("ci"), "Integración continua (CI)");
    assert.equal(signalLabel("brand_new_signal"), "brand new signal");
  });
});
