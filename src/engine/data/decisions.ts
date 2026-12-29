import type { DecisionDef, Era, GameState } from "../types";

export function decisionsFor(era: Era, nationId: string): DecisionDef[] {
  const common: DecisionDef[] = [
    {
      id: "stimulus",
      title: "Emergency stimulus",
      detail: "Spend treasury to lift employment and near-term approval.",
      category: "domestic",
      cooldownDays: 40,
      capitalCost: 4,
      treasuryCost: 22,
      effects: { economy: 3, approval: 3, treasury: -22, stability: 1 },
    },
    {
      id: "austerity",
      title: "Austerity package",
      detail: "Rebuild the treasury. Households and approval pay for it.",
      category: "domestic",
      cooldownDays: 40,
      capitalCost: 5,
      effects: { treasury: 18, approval: -4, economy: -2, stability: -1 },
    },
    {
      id: "infra_bill",
      title: "Infrastructure bill",
      detail: "Repair grids, ports, and flood defenses over the coming months.",
      category: "domestic",
      cooldownDays: 50,
      capitalCost: 6,
      treasuryCost: 20,
      effects: { economy: 2, stability: 2, treasury: -20, approval: 2 },
    },
    {
      id: "civil_drill",
      title: "National civil-defense drill",
      detail: "Exercise shelters, hospitals, and continuity plans.",
      category: "domestic",
      cooldownDays: 30,
      capitalCost: 3,
      treasuryCost: 6,
      effects: { stability: 2, treasury: -6, approval: 1 },
    },
    {
      id: "anti_corruption",
      title: "Anti-corruption drive",
      detail: "Investigate procurement and party finance. Elites resist.",
      category: "institution",
      cooldownDays: 45,
      capitalCost: 5,
      effects: { approval: 3, legislativeSupport: -2, institutionalIndependence: 2, stability: 1 },
    },
    {
      id: "public_address",
      title: "National address",
      detail: "Spend political capital to steady the public narrative.",
      category: "domestic",
      cooldownDays: 18,
      capitalCost: 4,
      effects: { approval: 2, politicalCapital: -4, stability: 1 },
    },
    {
      id: "ally_consult",
      title: "Alliance consultation",
      detail: "Coordinate with partners and cool a nervous bloc.",
      category: "foreign",
      cooldownDays: 24,
      capitalCost: 4,
      effects: { worldTension: -2, politicalCapital: -4, approval: 1 },
    },
    {
      id: "intel_surge",
      title: "Intelligence surge",
      detail: "Temporarily prioritize collection and counterintelligence.",
      category: "foreign",
      cooldownDays: 28,
      capitalCost: 3,
      treasuryCost: 8,
      effects: { treasury: -8, stability: 1, politicalCapital: 2 },
    },
    {
      id: "seek_legislature",
      title: "Seek legislative backing",
      detail: "Trade favors for votes before the next crisis or election.",
      category: "institution",
      cooldownDays: 22,
      capitalCost: 3,
      effects: { legislativeSupport: 4, politicalCapital: -3 },
    },
    {
      id: "court_defense",
      title: "Defend executive action in court",
      detail: "Spend capital to protect institutional standing.",
      category: "institution",
      cooldownDays: 26,
      capitalCost: 4,
      effects: { institutionalIndependence: 2, politicalCapital: -4, legislativeSupport: 1 },
    },
  ];

  if (era === "coldwar") {
    common.push({
      id: "arms_talks",
      title: "Propose arms-control talks",
      detail: "A public offer that can lower tension if the other side blinks.",
      category: "foreign",
      cooldownDays: 36,
      capitalCost: 5,
      effects: { worldTension: -3, approval: 1, politicalCapital: -5 },
    });
  } else {
    common.push({
      id: "supply_pact",
      title: "Critical supply pact",
      detail: "Lock in fuel, chips, or grain contracts with partners.",
      category: "foreign",
      cooldownDays: 36,
      capitalCost: 5,
      treasuryCost: 10,
      effects: { economy: 2, treasury: -10, worldTension: -1 },
    });
  }

  if (nationId === "usa") {
    common.push({
      id: "fed_coord",
      title: "Coordinate with the Federal Reserve",
      detail: "Align fiscal messaging with monetary authorities.",
      category: "domestic",
      cooldownDays: 30,
      capitalCost: 3,
      effects: { economy: 2, institutionalIndependence: 1 },
    });
  }
  if (nationId === "can") {
    common.push({
      id: "province_accord",
      title: "Provincial accord",
      detail: "Negotiate a federal-provincial package on emergency powers and funding.",
      category: "institution",
      cooldownDays: 34,
      capitalCost: 5,
      effects: { stability: 3, legislativeSupport: 2, politicalCapital: -5 },
    });
  }
  if (nationId === "deu") {
    common.push({
      id: "coalition_pact",
      title: "Renew the coalition pact",
      detail: "Hold the Bundestag majority together with a written compromise.",
      category: "institution",
      cooldownDays: 34,
      capitalCost: 5,
      effects: { legislativeSupport: 5, stability: 1, politicalCapital: -5 },
    });
  }
  if (nationId === "gbr") {
    common.push({
      id: "cabinet_reshuffle",
      title: "Cabinet reshuffle",
      detail: "Reset the parliamentary narrative and reward loyalists.",
      category: "institution",
      cooldownDays: 40,
      capitalCost: 4,
      effects: { legislativeSupport: 3, approval: 1, politicalCapital: -4 },
    });
  }
  if (nationId === "chn" || (nationId === "rus" && era === "coldwar")) {
    common.push({
      id: "party_campaign",
      title: "Party discipline campaign",
      detail: "Tighten cadre loyalty. Stability rises; openness falls.",
      category: "institution",
      cooldownDays: 32,
      capitalCost: 4,
      effects: { stability: 3, legislativeSupport: 3, civilLiberties: -2, approval: 1 },
    });
  }
  if (nationId === "rus" && era === "modern") {
    common.push({
      id: "federation_council",
      title: "Federation coordination order",
      detail: "Bind regional executives to the center during the crisis cycle.",
      category: "institution",
      cooldownDays: 32,
      capitalCost: 4,
      effects: { stability: 2, legislativeSupport: 2, civilLiberties: -1 },
    });
  }

  return common;
}

export function decisionById(state: GameState, decisionId: string): DecisionDef | undefined {
  return decisionsFor(state.era, state.player.nationId).find((decision) => decision.id === decisionId);
}
