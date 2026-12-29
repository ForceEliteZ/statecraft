import { it,expect } from "vitest";
import { fallout } from "./data/fallout";
import { stories } from "./data/stories";
import { PLAYABLE_IDS } from "./data/nations";
import { createGame } from "./createGame";
import { applyAction } from "./actions";
import { deserializeGame, serializeGame } from "./save";
import { storyView, tickStories } from "./stories";
import { tickPlot } from "./plots";
import { warIntent, grounds } from "./warPowers";
import { declareWar } from "./military";
import { expose } from "./exposure";
import { spawnCrisis } from "./crises";
import { openStandoff, tickStandoffs } from "./conflicts";

const fresh=()=>createGame({era:"modern",nationId:"usa",seed:12});

it("plays every national opening and both follow-up paths through a save",()=>{
  expect(stories).toHaveLength(24);
  for(const nationId of PLAYABLE_IDS) for(const era of ["modern","coldwar"] as const) {
    const pool=stories.filter(s=>s.nation===nationId && s.era===era);
    expect(pool).toHaveLength(2);
    for(const story of pool) for(const choice of [0,1,2]) {
      expect(fallout[story.id][choice]).toBeTruthy();
      const g=createGame({era,nationId,seed:story.id});
      g.nations[nationId].legislativeSupport=95;
      g.nations[nationId].approval=95;
      g.chronicle.seen=pool.filter(s=>s!==story).map(s=>s.id);
      g.dayIndex=g.chronicle.next;
      tickStories(g);
      const d=g.chronicle.active!;
      expect(d.story).toBe(story.id);
      expect(storyView(g,d).options).toHaveLength(3);
      const order={type:"choose_story",id:d.id,choice} as const;
      const result=applyAction(g,warIntent(g,order)?{...order,mandate:{basis:"security",lobby:true}}:order);
      expect(result.error).toBeNull();
      expect(result.state.chronicle.follow?.choice).toBe(choice);
      const saved=deserializeGame(serializeGame(result.state))!;
      saved.pendingAutoPause=null;
      saved.dayIndex=saved.chronicle.follow!.due;
      tickStories(saved);
      const chapter=saved.chronicle.active!;
      expect(chapter.phase).toBe("consequence");
      expect(storyView(saved,chapter).options).toHaveLength(2);
      for(const option of [0,1]) {
        const done=applyAction(saved,{type:"choose_story",id:chapter.id,choice:option});
        expect(done.error).toBeNull();
        expect(done.state.chronicle.history.length).toBeGreaterThanOrEqual(2);
        expect(done.state.chronicle.active).toBeUndefined();
        expect(applyAction(done.state,order).error).toBeTruthy();
      }
    }
  }
});

it("rotates world dispatches without a day-one alert or a duplicate decision",()=>{
  const g=fresh();
  tickStories(g);
  expect(g.chronicle.active).toBeUndefined();
  g.chronicle.next=10000;
  const ids=new Set<number>();
  for(let i=0;i<6;i++) {
    g.dayIndex=g.chronicle.abroad;
    tickStories(g);
    const event=g.chronicle.active!;
    ids.add(event.story);
    expect(event.country).not.toBe("usa");
    g.pendingAutoPause=null;
    g.dayIndex=event.due;
    const before=g.nations.usa.approval;
    tickStories(g);
    tickStories(g);
    expect(g.nations.usa.approval).toBe(before-3);
  }
  expect(ids.size).toBe(6);
});

it("migrates a campaign without a story calendar",()=>{
  const raw=JSON.parse(serializeGame(fresh()));
  delete raw.chronicle;
  raw.dayIndex=400;
  expect(deserializeGame(JSON.stringify(raw))!.chronicle.next).toBeGreaterThan(400);
});

it("requires actual evidence and records rejection without starting a war",()=>{
  const g=fresh();
  const action={type:"declare_war",targetId:"cub"} as const;
  expect(applyAction(g,action).error).toMatch(/authorization/);
  expect(applyAction(g,{...action,mandate:{basis:"incident",lobby:false}}).error).toMatch(/evidence/);
  g.nations.usa.approval=g.nations.usa.legislativeSupport=0;
  const rejected=applyAction(g,{...action,mandate:{basis:"security",lobby:false}}).state;
  expect(rejected.chronicle.votes[0].passed).toBe(false);
  expect(rejected.wars).toEqual(g.wars);
  expect(rejected.worldTension).toBe(g.worldTension);
  expect(applyAction(rejected,{...action,mandate:{basis:"security",lobby:true}}).error).toMatch(/14 days/);
  expose(g,"cub","usa","espionage",2);
  const intent=warIntent(g,action)!;
  expect(grounds(g,intent)[0].id).toBe("incident");
  g.dayIndex+=46;
  expect(grounds(g,intent)[0].id).toBe("security");
});

it("a House majority alone cannot authorize a declaration",()=>{
  const g=fresh();
  g.nations.usa.legislativeSupport=62;
  g.nations.usa.approval=58;
  for(let seed=1;seed<150;seed++) {
    g.rngState=seed;
    const next=applyAction(g,{type:"declare_war",targetId:"cub",mandate:{basis:"security",lobby:false}}).state;
    const vote=next.chronicle.votes[0];
    if(vote.house!>50 && vote.senate!<=50) {
      expect(vote.passed).toBe(false);
      expect(next.wars).toHaveLength(0);
      return;
    }
  }
  throw Error("Missing split vote");
});

it("uses executive decrees with a domestic cost and keeps defensive wars immediate",()=>{
  const g=createGame({era:"coldwar",nationId:"rus",seed:3});
  const next=applyAction(g,{type:"declare_war",targetId:"cub",mandate:{basis:"security",lobby:false}}).state;
  expect(next.chronicle.votes[0]).toMatchObject({passed:true,chamber:"Politburo"});
  expect(next.nations.rus.stability).toBe(g.nations.rus.stability-4);
  const h=fresh();
  expect(declareWar(h,"cub","usa")!.justification).toBe("defensive");
});

it("blocks intervention, standoff escalation and a crisis shortcut without a mandate",()=>{
  const g=fresh();
  const w=declareWar(g,"ind","pak")!;
  const st=openStandoff(g,"chn","jpn")!;
  expect(applyAction(g,{type:"intervene_war",warId:w.id,side:"defender"}).error).toMatch(/authorization/);
  expect(applyAction(g,{type:"intervene_standoff",standoffId:st.id,side:"target"}).error).toMatch(/authorization/);
  const crisis=spawnCrisis(g,"usa","drone")!;
  expect(applyAction(g,{type:"resolve_crisis",crisisId:crisis.id,optionId:"declare_war_response"}).error).toMatch(/authorization/);
  expect(crisis.resolved).toBe(false);
  const own=openStandoff(g,"usa","cub",95)!;
  own.days=12;
  g.dayIndex=55;
  g.worldTension=90;
  tickStandoffs(g);
  expect(g.wars.some(w=>w.attackerId==="usa")).toBe(false);
});

it("permits a plot to be withdrawn and blocks repeated orders and self-targeting",()=>{
  const g=fresh();
  expect(applyAction(g,{type:"leadership_plot",targetId:"usa"}).error).toBeTruthy();
  const ordered=applyAction(g,{type:"leadership_plot",targetId:"cub"}).state;
  expect(ordered.player.politicalCapital).toBe(g.player.politicalCapital-22);
  const stopped=applyAction(ordered,{type:"withdraw_plot"}).state;
  expect(stopped.chronicle.plot).toBeUndefined();
  expect(applyAction(stopped,{type:"leadership_plot",targetId:"cub"}).error).toBeTruthy();
});

it("separates succession from attribution and resolves each investigation once",()=>{
  const variants=new Set<string>();
  for(let seed=0;seed<70;seed++) {
    const g=applyAction(fresh(),{type:"leadership_plot",targetId:"cub"}).state;
    g.rngState=seed;
    g.dayIndex=5;
    tickPlot(g);
    const fatal=g.chronicle.plot!.fatal;
    expect(g.leadership.successors.cub??0).toBe(fatal?1:0);
    expect(applyAction(g,{type:"withdraw_plot"}).error).toBeTruthy();
    const h=deserializeGame(serializeGame(g))!;
    h.dayIndex=14;
    tickPlot(h);
    tickPlot(h);
    expect(h.chronicle.plot).toBeUndefined();
    expect(h.leadership.history).toHaveLength(1);
    if(h.exposures.length) expect(h.sanctions.cub).toContain("usa");
    variants.add(String(fatal)+":"+h.exposures.length);
  }
  expect(variants.size).toBe(4);
});
