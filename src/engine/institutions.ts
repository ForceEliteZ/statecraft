import { nationIdeology } from "./ideology";
import { applyEffects, pushNews } from "./state";
import type { GameState, Ideology, StatEffects } from "./types";

// Relative weights, applied to every nation's eligible event pool.
export const TRAITS: Record<Ideology, [string, string, string]> = {
  liberal_democracy: ["scandal", "insurgency", "More scrutiny of scandals · less insurgency"],
  authoritarian_republic: ["coup_plot", "scandal", "More coup plots · fewer public scandals"],
  nationalist_autocracy: ["border", "separatist", "More border disputes · less separatist pressure"],
  communist_state: ["local_labor", "crash", "More labor disputes · fewer market crashes"],
  military_junta: ["insurgency", "border", "More internal resistance · fewer border incidents"],
};

export function eventMultiplier(state: GameState, id: string, template: string) {
  const [up, down] = TRAITS[nationIdeology(state, id)];
  return template === up ? 1.5 : template === down ? 0.6 : 1;
}

interface Profile {
  name: string;
  action: string;
  cause: string;
  strained: boolean;
  dividend: StatEffects;
  penalty: StatEffects;
}

export function institution(s: GameState): Profile {
  const id = s.player.nationId;
  const n = s.nations[id];
  const mode = nationIdeology(s, id);
  const unrest = s.crises.some(c => c.playerFacing && !c.resolved && c.scope === "domestic");
  if (mode === "military_junta") return {
    name:"Officer rivalry", action:"Rotate command posts", cause:"War exhaustion above 20", strained:n.warExhaustion > 20,
    dividend:{military:2}, penalty:{stability:-3},
  };
  if (mode === "nationalist_autocracy") return {
    name:"Factional rivalry", action:"Convene the national council", cause:"Approval below 40", strained:n.approval < 40,
    dividend:{politicalCapital:3}, penalty:{legislativeSupport:-4},
  };
  if (mode === "communist_state") {
    if (id === "rus" && s.era === "coldwar") return {
      name:"Politburo paranoia", action:"Convene a collective review", cause:"DEFCON 3 or higher alert", strained:s.player.defcon <= 3,
      dividend:{politicalCapital:4}, penalty:{politicalCapital:-5,stability:-2},
    };
    return {
      name:id === "chn" && s.era === "modern" ? "Provincial growth targets" : "Production shortfalls",
      action:"Renegotiate planning quotas", cause:"Economy below 60", strained:n.economy < 60,
      dividend:{economy:1}, penalty:{treasury:-5,approval:-1},
    };
  }
  if (mode === "authoritarian_republic") return {
    name:"Elite rivalry", action:"Broker a cabinet pact", cause:"Foreign sanctions", strained:Object.values(s.sanctions).some(list => list.includes(id)),
    dividend:{treasury:5}, penalty:{politicalCapital:-4,economy:-1},
  };
  if (id === "gbr") return {
    name:"Backbench revolt", action:"Meet the party whips", cause:"Approval below 45", strained:n.approval < 45,
    dividend:{legislativeSupport:3}, penalty:{legislativeSupport:-5},
  };
  if (id === "can") return {
    name:"Provincial friction", action:"Call a premiers’ conference", cause:"Unresolved domestic crises", strained:unrest,
    dividend:{stability:2}, penalty:{approval:-3},
  };
  if (id === "deu") return {
    name:"Coalition strain", action:"Negotiate a coalition package", cause:"Treasury below 20", strained:n.treasury < 20,
    dividend:{economy:1,legislativeSupport:1}, penalty:{legislativeSupport:-3,treasury:-3},
  };
  return {
    name:id === "usa" ? "Congressional gridlock" : "Legislative gridlock",
    action:"Hold cross-party talks", cause:"Legislative support below 50", strained:n.legislativeSupport < 50,
    dividend:{politicalCapital:2,legislativeSupport:2}, penalty:{legislativeSupport:-4},
  };
}

export function pressureChange(s: GameState) {
  return -5 + Math.min(8, s.wars.filter(w => w.active).length * 2) + (s.worldTension >= 65 ? 6 : 0)
    + (institution(s).strained ? 9 : 0);
}

export function addPressure(s: GameState, change: number) {
  s.player.pressure = Math.max(0, Math.min(100, (s.player.pressure ?? 25) + change));
}

export function tickInstitutions(s: GameState) {
  if (s.dayIndex % 30 || s.gameOver) return;
  const profile = institution(s);
  addPressure(s, pressureChange(s));
  const pressure = s.player.pressure!;
  if (pressure > 30 && pressure < 60) return;
  applyEffects(s, s.player.nationId, pressure >= 60 ? profile.penalty : profile.dividend, true);
  if (pressure >= 60) pushNews(s, profile.name + " disrupts the government agenda.", "major", "alert");
}

export function easePressure(s: GameState) {
  if (s.player.cooldowns.consult) return "Consultations are still underway.";
  if (s.player.politicalCapital < 7) return "You need 7 political capital.";
  if (s.player.pressure === 0) return "Pressure is already at zero.";
  s.player.politicalCapital -= 7;
  addPressure(s, -20);
  s.player.cooldowns.consult = 30;
  s.player.decisionsTaken++;
  pushNews(s, institution(s).action + " · pressure falls to " + s.player.pressure + ".", "info", "alert");
  return null;
}
