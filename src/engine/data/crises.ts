import { regionalTemplates } from "./regional";
import { incidentTemplates } from "./incidents";
import type { Crisis, CrisisOption, Era, GameState, NationDef } from "../types";

export interface CrisisTemplate {
  id: string;
  eras: Era[] | "both";
  scope: "domestic" | "international";
  severity: 1 | 2 | 3 | 4 | 5;
  weight: number;
  generate?: (state: GameState, nation: NationDef, crisis: Crisis) => void;
  title: (nation: NationDef, era: Era) => string;
  body: (nation: NationDef, era: Era) => string;
  options: (nation: NationDef, era: Era, agencies: NationDef["agencies"]) => CrisisOption[];
  when?: (state: GameState, nationId: string) => boolean;
}

function civilAgency(agencies: NationDef["agencies"]) {
  return agencies.find((agency) => agency.role === "civil");
}
function intelAgency(agencies: NationDef["agencies"]) {
  return agencies.find((agency) => agency.role === "foreign_intel" || agency.role === "domestic_intel");
}
function militaryAgency(agencies: NationDef["agencies"]) {
  return agencies.find((agency) => agency.role === "military");
}
function financeAgency(agencies: NationDef["agencies"]) {
  return agencies.find((agency) => agency.role === "finance");
}
function diploAgency(agencies: NationDef["agencies"]) {
  return agencies.find((agency) => agency.role === "diplomacy") ?? agencies.find((agency) => agency.role === "foreign_intel");
}

export const CRISIS_TEMPLATES: CrisisTemplate[] = [
  ...regionalTemplates,
  ...incidentTemplates,
  {
    id: "flood",
    eras: "both",
    scope: "domestic",
    severity: 4,
    weight: 1.2,
    title: (nation, era) =>
      era === "modern" ? `Catastrophic river floods across ${nation.short}` : `Severe flooding emergency in ${nation.short}`,
    body: (nation, era) =>
      era === "modern"
        ? `Record rainfall has burst river defenses. Towns are underwater, transport corridors are cut, and the public is watching whether ${nation.capital} can mount a credible national response.`
        : `Spring floods have overwhelmed levees and rail lines. Local authorities are asking the center for engineers, troops, and emergency funds.`,
    options: (_nation, _era, agencies) => {
      const civil = civilAgency(agencies);
      const military = militaryAgency(agencies);
      return [
        {
          id: "civil_deploy",
          label: civil ? `Deploy ${civil.short}` : "Deploy civil protection",
          detail: "Full emergency mobilization. Costly, visible, and stabilizing.",
          agencyId: civil?.id,
          treasuryCost: 18,
          effects: { stability: 6, approval: 5, treasury: -18, economy: -1 },
        },
        {
          id: "military_aid",
          label: military ? `${military.short} disaster relief` : "Military disaster relief",
          detail: "Fast manpower, weaker civil legitimacy, some readiness cost.",
          agencyId: military?.id,
          treasuryCost: 10,
          effects: { stability: 4, approval: 2, military: -2, treasury: -10, civilLiberties: -1 },
        },
        {
          id: "local_only",
          label: "Leave response to local authorities",
          detail: "Saves the treasury. Risks a lasting political scar.",
          effects: { stability: -6, approval: -7, economy: -3 },
        },
      ];
    },
  },
  {
    id: "missile",
    eras: ["coldwar"],
    scope: "international",
    severity: 5,
    weight: 0.7,
    title: () => "Strategic missiles detected at a forward site",
    body: () =>
      "Reconnaissance reports offensive missile deployments within striking range of major cities. Allies demand resolve. The other side calls any move a provocation. Hours matter.",
    options: (_nation, _era, agencies) => {
      const intel = intelAgency(agencies);
      const diplo = diploAgency(agencies);
      return [
        {
          id: "quarantine",
          label: "Impose a naval quarantine",
          detail: "Show force without an immediate strike. Tension rises; credibility rises with it.",
          effects: { worldTension: 8, approval: 3, military: 1, stability: -1 },
        },
        {
          id: "backchannel",
          label: diplo ? `${diplo.short} backchannel` : "Open a backchannel",
          detail: "Trade a private concession for a public climb-down.",
          agencyId: diplo?.id,
          capitalCost: 8,
          effects: { worldTension: -6, approval: -2, politicalCapital: -8, legislativeSupport: -2 },
        },
        {
          id: "intel_confirm",
          label: intel ? `${intel.short} confirm and brief allies` : "Confirm with intelligence",
          detail: "Buy time and allied unity before choosing force or talks.",
          agencyId: intel?.id,
          effects: { worldTension: 3, approval: 2, politicalCapital: 4 },
        },
        {
          id: "strike",
          label: "Authorize a limited strike",
          detail: "Removes the sites. Risks uncontrolled escalation.",
          effects: { worldTension: 16, approval: 1, stability: -4, military: -3, warExhaustion: 6 },
        },
      ];
    },
  },
  {
    id: "berlin",
    eras: ["coldwar"],
    scope: "international",
    severity: 4,
    weight: 0.8,
    when: (_state, nationId) => ["usa", "gbr", "deu", "rus", "ddr", "fra"].includes(nationId),
    title: () => "Berlin access crisis",
    body: () =>
      "Checkpoints, overflights, and propaganda loudspeakers have turned the city into a test of nerve. A misread convoy could become a European war.",
    options: (_nation, _era, agencies) => {
      const military = militaryAgency(agencies);
      return [
        {
          id: "escort",
          label: military ? `${military.short} convoy escort` : "Escort access convoys",
          detail: "Hold the corridor. Raises the chance of a shooting incident.",
          agencyId: military?.id,
          effects: { worldTension: 7, approval: 3, military: -1 },
        },
        {
          id: "protest",
          label: "Formal protest and allied consultations",
          detail: "Keeps the crisis political. Looks cautious at home.",
          effects: { worldTension: 2, approval: -1, politicalCapital: 3 },
        },
        {
          id: "concede_lane",
          label: "Accept temporary access limits",
          detail: "Lowers immediate danger and damages prestige.",
          effects: { worldTension: -4, approval: -5, stability: -2 },
        },
      ];
    },
  },
  {
    id: "cyber",
    eras: ["modern"],
    scope: "domestic",
    severity: 4,
    weight: 1.1,
    title: (nation) => `Grid cyberattack hits ${nation.short}`,
    body: () =>
      "Control systems at substations and hospitals are failing in waves. Attribution is incomplete. Markets and the public want a named response before the next cascade.",
    options: (_nation, _era, agencies) => {
      const signals = agencies.find((agency) => agency.role === "signals") ?? intelAgency(agencies);
      const civil = civilAgency(agencies);
      return [
        {
          id: "hunt",
          label: signals ? `${signals.short} intrusion hunt` : "Hunt the intrusion",
          detail: "Restore confidence through attribution and containment.",
          agencyId: signals?.id,
          treasuryCost: 12,
          effects: { stability: 4, approval: 3, treasury: -12, worldTension: 2 },
        },
        {
          id: "civil_restore",
          label: civil ? `${civil.short} emergency restoration` : "Emergency restoration",
          detail: "Prioritize hospitals, water, and transit over public blame.",
          agencyId: civil?.id,
          treasuryCost: 16,
          effects: { stability: 5, approval: 4, economy: 1, treasury: -16 },
        },
        {
          id: "retaliate",
          label: "Authorize covert retaliation",
          detail: "Signals resolve. Invites a second wave.",
          effects: { worldTension: 6, approval: 2, stability: -1 },
        },
      ];
    },
  },
  {
    id: "energy",
    eras: "both",
    scope: "international",
    severity: 4,
    weight: 1,
    title: (_nation, era) => (era === "modern" ? "Energy and supply shock" : "Oil embargo pressure"),
    body: (_nation, era) =>
      era === "modern"
        ? "A sudden cutoff in fuel, chips, or shipping insurance is feeding inflation and factory stoppages. Allies are splitting over sanctions and stockpile releases."
        : "Producers are threatening to withhold crude. Fuel queues and industrial slowdowns will land on the government within weeks.",
    options: (_nation, _era, agencies) => {
      const finance = financeAgency(agencies);
      return [
        {
          id: "stockpile",
          label: finance ? `${finance.short} release reserves` : "Release strategic reserves",
          detail: "Cushions households and burns fiscal room.",
          agencyId: finance?.id,
          treasuryCost: 20,
          effects: { economy: 3, approval: 3, treasury: -20, stability: 2 },
        },
        {
          id: "ration",
          label: "Impose rationing and price controls",
          detail: "Shares the pain. Invites black markets and anger.",
          effects: { economy: -1, approval: -3, stability: 1, civilLiberties: -2 },
        },
        {
          id: "bargain",
          label: "Seek an emergency supply bargain",
          detail: "Diplomatic workaround with strings attached.",
          capitalCost: 6,
          effects: { economy: 2, worldTension: -2, politicalCapital: -6, approval: 1 },
        },
      ];
    },
  },
  {
    id: "separatist",
    eras: "both",
    scope: "domestic",
    severity: 3,
    weight: 0.9,
    title: (nation) => `Regional defiance inside ${nation.short}`,
    body: () =>
      "Regional leaders are defying the capital, and street mobilization is spreading. Concession, policing, and negotiation each create a different long-term problem.",
    options: (_nation, _era, agencies) => {
      const domestic = agencies.find((agency) => agency.role === "domestic_intel" || agency.role === "police") ?? intelAgency(agencies);
      return [
        {
          id: "negotiate",
          label: "Open autonomy talks",
          detail: "Lowers violence and spends political capital.",
          capitalCost: 7,
          effects: { stability: 4, approval: 1, politicalCapital: -7, legislativeSupport: -2 },
        },
        {
          id: "police",
          label: domestic ? `${domestic.short} disruption campaign` : "Security crackdown",
          detail: "Restores order quickly and scars civil liberties.",
          agencyId: domestic?.id,
          effects: { stability: 3, approval: -2, civilLiberties: -4, institutionalIndependence: -2 },
        },
        {
          id: "ignore_region",
          label: "Wait the protests out",
          detail: "Avoids a fight now. The movement may harden.",
          effects: { stability: -5, approval: -3 },
        },
      ];
    },
  },
  {
    id: "crash",
    eras: "both",
    scope: "domestic",
    severity: 4,
    weight: 1,
    title: (nation) => `Financial crash warning in ${nation.short}`,
    body: () =>
      "Credit markets are seizing. Banks want a backstop, households want protection, and rivals abroad are watching for weakness.",
    options: (_nation, _era, agencies) => {
      const finance = financeAgency(agencies);
      return [
        {
          id: "backstop",
          label: finance ? `${finance.short} emergency backstop` : "Emergency liquidity backstop",
          detail: "Stops the panic and socializes the losses.",
          agencyId: finance?.id,
          treasuryCost: 28,
          effects: { economy: 4, stability: 3, approval: 1, treasury: -28 },
        },
        {
          id: "austerity_crash",
          label: "Defend the currency with austerity",
          detail: "Pleases creditors and punishes households.",
          effects: { economy: -2, approval: -5, treasury: 8, stability: -2 },
        },
        {
          id: "blame_speculators",
          label: "Blame speculators and delay action",
          detail: "Buys a news cycle. The crash deepens.",
          effects: { economy: -6, approval: -4, stability: -3 },
        },
      ];
    },
  },
  {
    id: "border",
    eras: "both",
    scope: "international",
    severity: 4,
    weight: 0.35,
    title: (nation) => `Border incursion reported near ${nation.short}`,
    body: () =>
      "Armed units have crossed a disputed line. Local commanders want rules of engagement. Capitals want the incident contained before it becomes a war.",
    options: (_nation, _era, agencies) => {
      const military = militaryAgency(agencies);
      return [
        {
          id: "reinforce",
          label: military ? `Reinforce with ${military.short}` : "Reinforce the border",
          detail: "Deters a second probe and raises escalation risk.",
          agencyId: military?.id,
          effects: { worldTension: 5, approval: 3, military: -1, stability: 1 },
        },
        {
          id: "hotline",
          label: "Use the military hotline and demand withdrawal",
          detail: "A controlled diplomatic-military response.",
          effects: { worldTension: 1, approval: 1, politicalCapital: 2 },
        },
        {
          id: "stand_down",
          label: "Stand down to avoid a wider clash",
          detail: "Reduces immediate danger and invites further probes.",
          effects: { worldTension: -2, approval: -4, stability: -2 },
        },
      ];
    },
  },
  {
    id: "scandal",
    eras: "both",
    scope: "domestic",
    severity: 3,
    weight: 1,
    title: () => "Cabinet scandal breaks",
    body: () =>
      "Documents suggest senior officials traded access for favors. The legislature smells blood. A narrow sacrifice may save the government; a cover story may not.",
    options: () => [
      {
        id: "dismiss",
        label: "Dismiss the implicated ministers",
        detail: "Limits the damage and weakens the inner circle.",
        effects: { approval: 3, legislativeSupport: 2, politicalCapital: -4, stability: 1 },
      },
      {
        id: "inquiry",
        label: "Open an independent inquiry",
        detail: "Protects institutional credibility. The findings may hurt later.",
        effects: { approval: 2, institutionalIndependence: 3, legislativeSupport: 1 },
      },
      {
        id: "stonewall",
        label: "Stonewall and attack the leak",
        detail: "May work if the press is already constrained.",
        effects: { approval: -5, institutionalIndependence: -3, civilLiberties: -2, pressControl: 2 },
      },
    ],
  },
  {
    id: "proxy",
    eras: ["coldwar"],
    scope: "international",
    severity: 3,
    weight: 0.9,
    title: () => "Proxy war request from a client state",
    body: () =>
      "A partner government is losing ground to an insurgency and wants advisors, arms, and political cover. Refusal weakens the bloc. Commitment creates a long bill.",
    options: (_nation, _era, agencies) => {
      const intel = intelAgency(agencies);
      const military = militaryAgency(agencies);
      return [
        {
          id: "advisors",
          label: military ? `Send ${military.short} advisors` : "Send military advisors",
          detail: "Deepens the commitment without a formal war.",
          agencyId: military?.id,
          treasuryCost: 14,
          effects: { worldTension: 4, treasury: -14, approval: -1, military: -1 },
        },
        {
          id: "covert_aid",
          label: intel ? `${intel.short} covert aid` : "Covert aid only",
          detail: "Deniable support with exposure risk.",
          agencyId: intel?.id,
          treasuryCost: 8,
          effects: { worldTension: 2, treasury: -8, politicalCapital: 1 },
        },
        {
          id: "refuse_proxy",
          label: "Refuse direct involvement",
          detail: "Protects blood and treasure. Clients take note.",
          effects: { approval: 1, worldTension: -1, politicalCapital: -2 },
        },
      ];
    },
  },
  {
    id: "coup_plot",
    eras: "both",
    scope: "international",
    severity: 3,
    weight: 0.7,
    title: () => "Foreign coup plot reaches your desk",
    body: () =>
      "Intelligence says a friendly service can tip a fragile government. Success would reshape the region. Exposure would be a diplomatic disaster.",
    options: (_nation, _era, agencies) => {
      const intel = intelAgency(agencies);
      return [
        {
          id: "back_coup",
          label: intel ? `Authorize ${intel.short} to proceed` : "Authorize the covert coup",
          detail: "High reward, high exposure, higher world tension.",
          agencyId: intel?.id,
          effects: { worldTension: 6, politicalCapital: 2, approval: -1 },
        },
        {
          id: "warn_target",
          label: "Warn the target government quietly",
          detail: "Builds a debt and abandons the plotters.",
          effects: { worldTension: -1, politicalCapital: 3 },
        },
        {
          id: "stand_aside",
          label: "Stand aside",
          detail: "No fingerprints. No leverage either.",
          effects: { politicalCapital: 1 },
        },
      ];
    },
  },
  {
    id: "drone",
    eras: ["modern"],
    scope: "international",
    severity: 3,
    weight: 1,
    title: () => "Drone strike and regional escalation",
    body: () =>
      "A drone attack has killed personnel and civilians near a contested frontier. Allies demand a response. Rivals deny involvement and dare you to prove it.",
    options: (_nation, _era, agencies) => {
      const military = militaryAgency(agencies);
      const intel = intelAgency(agencies);
      return [
        {
          id: "retaliatory_strike",
          label: military ? `${military.short} retaliatory strike` : "Retaliatory strike",
          detail: "Restores deterrence and widens the conflict.",
          agencyId: military?.id,
          effects: { worldTension: 6, approval: 3, warExhaustion: 3, military: -1 },
        },
        {
          id: "attribute",
          label: intel ? `${intel.short} public attribution` : "Publish attribution",
          detail: "Builds a case for sanctions and coalition pressure.",
          agencyId: intel?.id,
          effects: { worldTension: 3, approval: 2, politicalCapital: 2 },
        },
        {
          id: "absorb",
          label: "Absorb the strike and tighten defenses",
          detail: "Avoids a ladder climb. Looks weak on the evening news.",
          effects: { approval: -3, worldTension: -1, stability: -1 },
        },
      ];
    },
  },
  {
    id: "sanctions_wave",
    eras: ["modern"],
    scope: "international",
    severity: 3,
    weight: 0.9,
    title: (nation) => `Sanctions package targets ${nation.short}`,
    body: () =>
      "A coalition is preparing asset freezes and export controls. Compliance, retaliation, and quiet exemptions each carry a domestic price.",
    options: (_nation, _era, agencies) => {
      const finance = financeAgency(agencies);
      return [
        {
          id: "counter_sanctions",
          label: "Impose counter-sanctions",
          detail: "Signals resolve and taxes your own firms.",
          effects: { economy: -2, approval: 2, worldTension: 3 },
        },
        {
          id: "shield",
          label: finance ? `${finance.short} shield critical firms` : "Shield critical firms",
          detail: "Spends reserves to blunt the shock.",
          agencyId: finance?.id,
          treasuryCost: 16,
          effects: { economy: 1, treasury: -16, stability: 1 },
        },
        {
          id: "negotiate_relief",
          label: "Negotiate limited relief",
          detail: "May win exemptions at the cost of concessions.",
          capitalCost: 6,
          effects: { economy: 1, politicalCapital: -6, approval: -1, worldTension: -1 },
        },
      ];
    },
  },
  {
    id: "insurgency",
    eras: "both",
    scope: "domestic",
    severity: 4,
    weight: 0.8,
    title: (nation) => `Insurgent campaign inside ${nation.short}`,
    body: () =>
      "Coordinated attacks have hit infrastructure and local officials. The public wants security. Civil institutions want limits on emergency power.",
    options: (_nation, _era, agencies) => {
      const military = militaryAgency(agencies);
      const domestic = agencies.find((agency) => agency.role === "domestic_intel" || agency.role === "police");
      return [
        {
          id: "joint_op",
          label: "Launch a joint security operation",
          detail: "Military and police pressure. Rights groups will object.",
          agencyId: military?.id ?? domestic?.id,
          effects: { stability: 4, civilLiberties: -3, approval: 1, military: -1 },
        },
        {
          id: "intel_cells",
          label: domestic ? `${domestic.short} cell disruption` : "Disrupt insurgent cells",
          detail: "Quieter than a military sweep.",
          agencyId: domestic?.id,
          effects: { stability: 3, approval: 2, civilLiberties: -1 },
        },
        {
          id: "amnesty",
          label: "Offer a limited amnesty",
          detail: "Can split the movement. Hardliners call it surrender.",
          effects: { stability: 1, approval: -2, civilLiberties: 2, legislativeSupport: -1 },
        },
      ];
    },
  },
  {
    id: "nuclear_alert",
    eras: "both",
    scope: "international",
    severity: 5,
    weight: 0.45,
    when: (state) => state.worldTension >= 55,
    title: () => "Nuclear forces move to higher alert",
    body: () =>
      "Opposing strategic forces have shortened launch timelines. A false warning is now more dangerous than a deliberate first move. Command authorities are waiting on you.",
    options: () => [
      {
        id: "match_alert",
        label: "Match the alert posture",
        detail: "Preserves deterrence and tightens the hair trigger.",
        effects: { worldTension: 7, approval: 2, stability: -2 },
      },
      {
        id: "hotline_nuclear",
        label: "Open the leadership hotline immediately",
        detail: "Seeks mutual stand-down before miscalculation.",
        effects: { worldTension: -5, approval: 1, politicalCapital: 3 },
      },
      {
        id: "civil_prepare",
        label: "Quietly prepare civil defenses",
        detail: "Prudent and politically alarming if it leaks.",
        effects: { stability: 1, approval: -2, worldTension: 2 },
      },
    ],
  },
  {
    id: "alliance_rift",
    eras: "both",
    scope: "international",
    severity: 3,
    weight: 0.8,
    title: () => "Alliance partners split over strategy",
    body: () =>
      "Key partners are briefing against your line. A public rupture would delight rivals. Buying unity may require concessions you do not want to advertise.",
    options: () => [
      {
        id: "summit",
        label: "Call an emergency summit",
        detail: "Spends capital to repair the coalition.",
        capitalCost: 8,
        effects: { politicalCapital: -8, approval: 2, worldTension: -2 },
      },
      {
        id: "go_alone",
        label: "Proceed without the dissenters",
        detail: "Keeps freedom of action and weakens the bloc.",
        effects: { approval: 1, worldTension: 3, politicalCapital: 2 },
      },
      {
        id: "soften",
        label: "Soften the policy to keep the alliance",
        detail: "Unity first. Domestic critics will call it drift.",
        effects: { approval: -2, worldTension: -1, legislativeSupport: 1 },
      },
    ],
  },
];

export function templatesFor(era: Era): CrisisTemplate[] {
  return CRISIS_TEMPLATES.filter((template) => template.eras === "both" || template.eras.includes(era));
}
