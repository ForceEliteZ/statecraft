import { expect, it } from "vitest";
import { createGame } from "./createGame";
import { eraHasTemplate, resolveCrisis, spawnCrisis } from "./crises";
import { incidentTemplates } from "./data/incidents";

it("generates reproducible civilian emergencies with distinct, affordable alternatives", () => {
  for (const template of incidentTemplates) {
    const start = () => createGame({nationId:"usa",era:template.eras === "both" ? "modern" : template.eras[0],seed:22});
    const s = start();
    const incident = spawnCrisis(s,"usa",template.id)!;
    expect(incident).toEqual(spawnCrisis(start(),"usa",template.id));
    expect(incident.options).toHaveLength(3);
    expect(incident.civilian).toBe(true);
    s.nations.usa.treasury = 0;
    expect(resolveCrisis(s,incident.id,"0")).toMatch(/treasury/i);
    expect(resolveCrisis(s,incident.id,"2")).toBeNull();
  }
});

it("keeps winter storms seasonal and the space race in its era", () => {
  const s = createGame({nationId:"usa",era:"modern",seed:23});
  const winter = incidentTemplates.find(t => t.id === "winter_storm")!;
  s.date.month = 7;
  expect(winter.when!(s,"usa")).toBe(false);
  s.date.month = 1;
  expect(winter.when!(s,"usa")).toBe(true);
  expect(eraHasTemplate("modern","space_race")).toBe(false);
  expect(eraHasTemplate("coldwar","space_race")).toBe(true);
});
