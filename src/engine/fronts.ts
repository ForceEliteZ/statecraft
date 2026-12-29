import { production } from "./industry";
import { defsOf, nationName, pushNews } from "./state";
import { warSide } from "./warSides";
import type { GameState, MilitaryUnit, Posture, War } from "./types";

export function travelDays(state: GameState, unit: MilitaryUnit, to: string) {
  const defs = defsOf(state);
  const a = defs[unit.locationId], b = defs[to];
  if (a.id === b.id) return 0;
  const rad = Math.PI / 180;
  const angle = Math.sin(a.lat * rad) * Math.sin(b.lat * rad) +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((a.lon - b.lon) * rad);
  const km = 6371 * Math.acos(Math.min(1, Math.max(-1, angle)));
  const pace = unit.type === "air" ? 4500 : unit.type === "naval" ? 1400 : 850;
  return Math.min(18, 1 + Math.ceil(km / pace));
}

export function moveUnit(state: GameState, unit: MilitaryUnit, to: string) {
  const trip = unit.transit;
  const from = unit.locationId;
  const days = trip?.from === to ? trip.days - trip.left : travelDays(state, unit, to);
  unit.locationId = to;
  delete unit.engagedIn;
  if (!days) delete unit.transit;
  else unit.transit = { from, days, left: days };
}

export function unitStatus(state: GameState, unit: MilitaryUnit) {
  const location = nationName(state, unit.locationId);
  if (unit.transit) return nationName(state, unit.transit.from) + " → " + location + " · " + unit.transit.left + "d";
  if (unit.engagedIn) return "Fighting · " + location;
  return (unit.homeId === unit.locationId ? "Home · " : "Stationed · ") + location;
}

export function tickMovements(state: GameState) {
  const bases = production(state).count.garrison;
  for (const unit of state.units) {
    if (!unit.engagedIn && !unit.transit && unit.cohesion !== undefined) {
      const home = unit.homeId === unit.locationId;
      const recovery = home && unit.ownerId === state.player.nationId ? 3 + bases : home ? 3 : 1;
      unit.cohesion = Math.min(100,unit.cohesion + recovery);
      if (home && unit.strength<60) {
        const own = unit.ownerId===state.player.nationId;
        const restore = Math.min(60-unit.strength,own ? .18+bases*.22 : .23,own ? state.industry.supplies : Infinity);
        unit.strength += restore;
        if (own) state.industry.supplies -= restore;
      }
    }
    delete unit.engagedIn;
    if (!unit.transit || --unit.transit.left > 0) continue;
    delete unit.transit;
    if (unit.ownerId === state.player.nationId) {
      pushNews(state, unit.name + " arrives in " + nationName(state, unit.locationId) + ".", "info");
    }
  }
}

export function withdrawForces(state: GameState, war: War) {
  for (const u of state.units) {
    if (u.engagedIn === war.id) delete u.engagedIn;
    const side = warSide(war, u.ownerId);
    if (!side || u.homeId === u.locationId || ![war.attackerId, war.defenderId].includes(u.locationId)) continue;
    if (state.wars.some(w => w.active && warSide(w, u.ownerId) && [w.attackerId, w.defenderId].includes(u.locationId))) continue;
    if (state.territoryOwners[u.locationId + "-frontier"] !== u.ownerId) moveUnit(state, u, u.homeId);
  }
}

// Battlefield control is provisional. A ceasefire drops the overlay without changing title.
export function fieldController(state: GameState, id: string, kind: "frontier" | "core") {
  const owner = state.territoryOwners[id + "-" + kind] ?? id;
  if (owner !== id) return owner;
  const threshold = kind === "core" ? 100 : 50;
  for (const war of state.wars) {
    if (!war.active) continue;
    if (war.defenderId === id && (war.front ?? 0) >= threshold) return war.attackerId;
    if (war.attackerId === id && (war.front ?? 0) <= -threshold) return war.defenderId;
  }
  return owner;
}

function mobilize(state: GameState, war: War, id: string, enemy: string) {
  if (id === state.player.nationId || (war.days - 1) % 5 !== 0) return;
  const units = state.units.filter(u => u.ownerId === id && u.type !== "nuclear" && u.strength >= 20);
  const atHome = units.filter(u => !u.transit && u.locationId === id);
  const defending = (war.front ?? 0) * (id === war.attackerId ? 1 : -1) < -5;
  if (defending) {
    const reserve = units.find(u => u.locationId === enemy && !u.transit);
    if (reserve) moveUnit(state, reserve, id);
    return;
  }
  if (id === war.defenderId && war.days < 16) return;
  const ground = atHome.filter(u => u.type === "ground");
  const next = ground.length > 1 ? ground[0] : atHome.find(u => u.type !== "ground");
  if (next) moveUnit(state, next, enemy);
}

export const doctrines = {
  hold: {name:"Dig in", detail:"Stop advances. Stronger defense, lighter losses.", drain:.08, attack:.8, defense:1.28, loss:.65},
  advance: {name:"Advance", detail:"Balanced movement and supply use.", drain:.17, attack:1, defense:1, loss:1},
  surge: {name:"Breakthrough", detail:"Attack faster at the cost of cohesion and supplies.", drain:.36, attack:1.28, defense:.9, loss:1.45},
  regroup: {name:"Regroup", detail:"Recover cohesion. Yield ground while reorganizing.", drain:.05, attack:.46, defense:.75, loss:.6},
};

export function battleOrder(s:GameState,id:string,order:Posture|"airlift") {
  const war = s.wars.find(w=>w.id===id && w.active);
  const home = s.player.nationId;
  if (!war || !warSide(war,home) || s.peaceConference?.warId===id) return "No active command here.";
  if (order === "airlift") {
    if ((war.airliftUntil ?? 0)>s.dayIndex || s.industry.supplies < 12 || s.nations[home].treasury < 6)
      return "Requires 12 supplies, 6 treasury and no active airlift.";
    if (!s.units.some(u=>u.ownerId===home && u.type==="air" && !u.transit && u.strength>=20))
      return "No available air wing.";
    war.airliftUntil = s.dayIndex + 6;
    s.industry.supplies -= 12;
    s.nations[home].treasury -= 6;
    pushNews(s,"Emergency airlift authorized for six days.","major","alert");
  } else {
    if (!Object.hasOwn(doctrines,order)) return "Unknown order.";
    war.posture = order;
  }
  return null;
}

function fight(state:GameState, war:War, theater:string, invader:string, local:string) {
  const troops = state.units.filter(u => u.type !== "nuclear" && u.strength>=8 && !u.transit && !u.engagedIn &&
    u.locationId === theater && warSide(war, u.ownerId));
  const away = warSide(war, invader);
  const offensive = troops.filter(u => warSide(war, u.ownerId) === away);
  if (!offensive.length) return null;
  const defensive = troops.filter(u => warSide(war, u.ownerId) !== away);
  const player = state.player.nationId;
  const plan = war.posture ?? "advance";
  const own = troops.filter(u=>u.ownerId===player);
  const need = own.length * doctrines[plan].drain;
  const supplied = need ? Math.min(1,state.industry.supplies/need) : 1;
  state.industry.supplies = Math.max(0,state.industry.supplies-need);
  const airlift = (war.airliftUntil ?? -1) >= state.dayIndex;
  const stance = (u:MilitaryUnit):Posture => u.ownerId===player ? plan :
    (u.cohesion ?? 100)<32 ? "regroup" : u.ownerId===local ? "hold" : "advance";
  const power = (id:string, units:MilitaryUnit[], attacking:boolean) => {
    const n = state.nations[id];
    const types = new Set(units.map(u=>u.type));
    const combined = types.has("ground") ? 1 + (types.size-1)*.07 : 1;
    const force = units.reduce((sum,u) => {
      const playerUnit = u.ownerId===player;
      const logistics = playerUnit ? (.7 + supplied*.3) * (.85 + state.force.readiness*.003) * (airlift?1.18:1) : 1;
      const cohesion = .45 + (u.cohesion ?? 100)*.0055;
      const d = doctrines[stance(u)];
      return sum + u.strength*(u.type==="ground"?.22:.13)*cohesion*logistics*(attacking?d.attack:d.defense);
    },0);
    const fort = !attacking && id===player ? 1 + production(state).count.garrison*.08 : 1;
    return (n.military*.45 + force*combined) * (1-n.warExhaustion/200) * fort;
  };
  const attack = power(invader,offensive,true);
  const defense = power(local,defensive,false);
  const edge = (attack-defense)/Math.max(1,attack+defense);
  const spearhead = offensive.filter(u=>u.type==="ground" && u.strength>=16 && (u.cohesion??100)>=20);
  const assault = spearhead.some(u=>stance(u)==="advance" || stance(u)==="surge");
  const holding = spearhead.some(u=>stance(u)==="hold");
  const surge = spearhead.some(u=>stance(u)==="surge");
  let loss = 0;
  for (const u of troops) {
    const mode = stance(u);
    const losing = warSide(war,u.ownerId)===away ? edge<0 : edge>0;
    const fatigue = mode==="regroup" ? -4 : (losing?1.8:1)*doctrines[mode].loss;
    const resupply = u.ownerId===player ? (airlift?3:0) - (1-supplied)*2 : 0;
    u.cohesion = Math.min(100,Math.max(0,(u.cohesion??100)-fatigue+resupply));
    const hit = Math.min(u.strength,(losing?.51:.24)*doctrines[mode].loss);
    u.strength -= hit;
    loss += hit;
    u.engagedIn = war.id;
    if (u.locationId !== u.homeId && (u.strength<12 || u.cohesion<=5)) {
      moveUnit(state,u,u.homeId);
      if (u.ownerId===player) pushNews(state,u.name+" withdraws to regroup.","major","alert");
    }
  }
  const gain = assault ? Math.min(surge?5:4,Math.max(0,.7+7*edge)*(surge?1.3:1)) : 0;
  const report = {location:theater,attack:Math.round(attack),defense:Math.round(defense),
    attackers:offensive.length,defenders:defensive.length,day:state.dayIndex};
  return {edge,gain,holding:holding && edge>=-.12,report,loss};
}

export function advanceFront(state: GameState, war: War) {
  const { attackerId: a, defenderId: b } = war;
  mobilize(state, war, a, b);
  mobilize(state, war, b, a);
  // Friendly relations alone must not dispatch ground troops into another country.
  if (war.days % 7 === 1) {
    for (const side of ["attacker", "defender"] as const) {
      const allies = side === "attacker" ? war.attackerAllies : war.defenderAllies;
      const destination = war.defenderId;
      for (const id of allies) {
        if (id === state.player.nationId || !war.expeditionary?.includes(id)) continue;
        const troops = state.units.filter(u => u.ownerId === id && u.type === "ground");
        if (troops.length < 2 || troops.some(u => u.locationId !== id || u.transit)) continue;
        const ready = troops.find(u => u.strength >= 35);
        if (ready) moveUnit(state, ready, destination);
      }
    }
  }
  const before = war.front ?? 0;
  const attack = fight(state, war, b, a, b);
  const counter = fight(state, war, a, b, a);
  let change = (attack?.gain ?? 0) - (counter?.gain ?? 0);
  if (before > 0 && !attack?.gain && !attack?.holding) change -= Math.min(before, 2);
  if (before < 0 && !counter?.gain && !counter?.holding) change += Math.min(-before, 2);
  const after = Math.min(100, Math.max(-100, before + change));
  war.battle = [...(attack?[attack.report]:[]),...(counter?[counter.report]:[])];
  war.trace = [...(war.trace ?? [before]).slice(-29),after];
  war.front = after;
  war.advance = after - before;
  war.theaterId = after < 0 || (!attack && counter) ? a : b;
  for (const sign of [1, -1]) {
    const id = sign === 1 ? b : a;
    if ((before * sign >= 50) !== (after * sign >= 50)) {
      const holder = fieldController(state, id, "frontier");
      pushNews(state, nationName(state, holder) + " controls the frontier of " + nationName(state, id) + ".", "major");
    }
  }
  if (!attack && !counter) return null;
  return { swing:(attack?.edge ?? 0) - (counter?.edge ?? 0), loss:(attack?.loss ?? 0) + (counter?.loss ?? 0) };
}
