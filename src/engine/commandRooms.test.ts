import { expect, it } from "vitest";
import { applyAction, createGame, dailyBalance, deserializeGame, serializeGame } from "./index";
import { spawnCrisis } from "./crises";
import { production, tickIndustry } from "./industry";
import { declareWar, tickWars } from "./military";
import { expose, tickForeignOperations } from "./exposure";
import { getRelation, setRelation } from "./state";
import type { Posture } from "./types";

const start = () => createGame({nationId:"usa",era:"modern",seed:12});

it("shares reserve stock with civilian dispatch and validates the entire order first",()=>{
  const s=start();
  const c=spawnCrisis(s,"usa","wildfire")!;
  const action={type:"resolve_crisis",crisisId:c.id,optionId:c.options[0].id,relief:"clinic"} as const;
  s.industry.supplies=3;
  expect(applyAction(s,action).error).toBeTruthy();
  expect(c.resolved).toBe(false);
  s.industry.supplies=8;
  const n=applyAction(s,action).state;
  expect(n.industry.supplies).toBe(0);
  expect(n.nations.usa.approval).toBe(s.nations.usa.approval+2+c.options[0].effects.approval!);
  expect(applyAction(n,action).error).toBeTruthy();
});

it("serializes the paid queue and brings production online only after construction and connection",()=>{
  const s=start();
  const initial = dailyBalance(s);
  const action = {type:"construct",site:0,kind:"civil"} as const;
  const next = applyAction(s,action).state;
  expect(applyAction(next,action).error).toBeTruthy();
  expect(next.nations.usa.treasury).toBe(s.nations.usa.treasury-23);
  expect(dailyBalance(next)).toBe(initial);
  const saved = deserializeGame(serializeGame(next))!;
  for(let i=0;i<13;i++) tickIndustry(saved);
  expect(production(saved).offline).toEqual([0]);
  const grid = applyAction(saved,{type:"construct",site:1,kind:"grid"}).state;
  for(let i=0;i<7;i++) tickIndustry(grid);
  expect(dailyBalance(grid)).toBeCloseTo(initial+.6);
});

it("rations limited connections and restores them after conversion",()=>{
  const s=start();
  for (const i of [1,2,3]) s.industry.sites[i]="civil";
  s.industry.sites[6]="arms";
  expect(production(s).offline).toEqual([6]);
  const n=applyAction(s,{type:"industrial_order",order:"arms"}).state;
  expect(production(n).count.arms).toBe(1);
  const converted=applyAction(n,{type:"project",order:"convert",site:1}).state;
  for(let i=0;i<5;i++) tickIndustry(converted);
  expect(production(converted).count.arms).toBe(2);
});

it("reorders and cancels paid work once, and migrates earlier saves",()=>{
  const s=deserializeGame(JSON.stringify({...start(),industry:undefined,exposures:undefined}))!;
  expect(s.exposures).toEqual([]);
  let n=applyAction(s,{type:"construct",kind:"grid",site:0}).state;
  n=applyAction(n,{type:"construct",kind:"grid",site:1}).state;
  n=applyAction(n,{type:"project",site:1,order:"first"}).state;
  expect(n.industry.queue[0].site).toBe(1);
  const cancel={type:"project",site:1,order:"cancel"} as const;
  n=applyAction(n,cancel).state;
  expect(n.nations.usa.treasury).toBe(s.nations.usa.treasury-21);
  expect(applyAction(n,cancel).error).toBeTruthy();
});

function clash(order:Posture,stock=48) {
  const s=start();
  const w=declareWar(s,"usa","cub")!;
  for(const u of s.units) if(u.ownerId==="usa" && u.type!=="nuclear") u.locationId="cub";
  s.industry.supplies=stock;
  const n=applyAction(s,{type:"battle_order",warId:w.id,order}).state;
  tickWars(n);
  return {state:n,war:n.wars.find(x=>x.id===w.id)!};
}

it("trades cohesion and supply for progress with verifiable combat reports",()=>{
  const advance=clash("advance"), surge=clash("surge");
  expect(clash("hold").war.front).toBe(0);
  expect(surge.war.front!).toBeGreaterThan(advance.war.front!);
  expect(surge.state.industry.supplies).toBeLessThan(advance.state.industry.supplies);
  expect(surge.war.battle![0].attack).toBeGreaterThan(clash("surge",0).war.battle![0].attack);
  expect(surge.war.militaryCasualties).toBeGreaterThan(advance.war.militaryCasualties);
});

it("rejects orders in foreign wars and duplicate airlifts",()=>{
  const s=start();
  const w=declareWar(s,"rus","ukr")!;
  const order={type:"battle_order",warId:w.id,order:"airlift"} as const;
  expect(applyAction(s,order).error).toBeTruthy();
  w.defenderAllies.push("usa");
  const next=applyAction(s,order).state;
  expect(next.industry.supplies).toBe(s.industry.supplies-12);
  expect(applyAction(next,order).error).toBeTruthy();
});

it("links confirmed theft to condemnation, sanctions and one diplomatic reply",()=>{
  const s=start();
  setRelation(s,"can","usa",-70);
  setRelation(s,"can","rus",70);
  const c=expose(s,"usa","rus","blueprint theft",2);
  expect(c.critics).toContain("can");
  expect(s.sanctions.can).toContain("usa");
  expect(getRelation(s,"can","usa")).toBeLessThan(-70);
  const answer={type:"respond_exposure",id:c.id,response:"recall"} as const;
  const n=applyAction(s,answer).state;
  expect(n.exposures[0].response).toBe("recall");
  expect(applyAction(n,answer).error).toBeTruthy();
});

it("can catch a foreign network and expel it",()=>{
  const s=start();
  s.networks.push({id:"foreign",ownerId:"rus",targetId:"usa",coverage:60,agencyId:"intel"});
  for(let i=0;i<40 && !s.exposures.length;i++){
    s.dayIndex=35+i*7;
    tickForeignOperations(s);
  }
  const c=s.exposures[0];
  expect(c.actor).toBe("rus");
  const n=applyAction(s,{type:"respond_exposure",id:c.id,response:"condemn"}).state;
  expect(n.networks).toHaveLength(0);
});

it("restores depleted formations at powered home bases without creating supplies",()=>{
  const s=start();
  const unit=s.units.find(u=>u.ownerId==="usa" && u.type==="ground")!;
  unit.strength=25;
  unit.cohesion=30;
  s.industry.sites[6]="garrison";
  s.industry.supplies=.3;
  tickWars(s);
  expect(unit.strength).toBeCloseTo(25.3);
  expect(unit.cohesion).toBe(34);
  expect(s.industry.supplies).toBe(0);
});
