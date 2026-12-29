import { expect,it } from "vitest";
import { createGame } from "./createGame";
import { drawArgentina, argentina } from "./argentina";
import { storyView, tickStories } from "./stories";
import { applyAction } from "./actions";
import { serializeGame, deserializeGame } from "./save";
import { completeIdeologyTransition } from "./ideology";
import { addDays } from "./calendar";

function start() {
  const g=createGame({era:"coldwar",nationId:"deu",seed:9});
  g.dayIndex=90;
  g.chronicle.next=200;
  g.chronicle.abroad=200;
  return g;
}

it("gives only Cold War Germany one rare opportunity, even after loading",()=>{
  let selected=0;
  const g=start();
  for(let seed=0;seed<1000;seed++) {
    g.rngState=seed;
    g.chronicle.argentinaDrawn=false;
    if(drawArgentina(g)) selected++;
    expect(drawArgentina(g)).toBe(false);
  }
  expect(selected).toBeGreaterThan(60);
  expect(selected).toBeLessThan(140);
  expect(drawArgentina(deserializeGame(serializeGame(g))!)).toBe(false);
  for(const h of [createGame({era:"modern",nationId:"deu"}),createGame({era:"coldwar",nationId:"usa"})]) {
    h.dayIndex=100;
    expect(drawArgentina(h)).toBe(false);
    expect(h.chronicle.argentinaDrawn).toBeUndefined();
  }
});

function hearing(choice:number) {
  const g=start();
  for(let seed=0;seed<150 && !g.chronicle.active;seed++) {
    g.rngState=seed;
    g.chronicle.argentinaDrawn=false;
    tickStories(g);
  }
  const d=g.chronicle.active!;
  expect(d.story).toBe(argentina.id);
  expect(storyView(g,d).category).toMatch(/fictional/i);
  const first=applyAction(g,{type:"choose_story",id:d.id,choice}).state;
  const h=deserializeGame(serializeGame(first))!;
  expect(h.chronicle.follow!.due).toBe(97);
  h.dayIndex=97;
  tickStories(h);
  expect(h.chronicle.active!.phase).toBe("consequence");
  return h;
}

it("separates extradition, tribunal and withdrawal without forcing a regime change",()=>{
  for(const route of [0,1,2]) {
    const g=hearing(route);
    const h=applyAction(g,{type:"choose_story",id:g.chronicle.active!.id,choice:0}).state;
    expect(h.chronicle.argentinaOutcome).toBe(route===1?"tribunal":"arrest");
    expect(h.player.electionsSuspended).toBe(false);
    expect(h.ideologies.deu).toBe(g.ideologies.deu);
  }
});

it("can reject a takeover or impose a dictatorship with sanctions, then return to democracy",()=>{
  const g=hearing(2);
  const outcomes=new Set();
  const action={type:"choose_story",id:g.chronicle.active!.id,choice:1} as const;
  for(let seed=0;seed<80 && outcomes.size<2;seed++) {
    g.rngState=seed;
    const h=applyAction(g,action).state;
    outcomes.add(h.chronicle.argentinaOutcome);
    if(h.chronicle.argentinaOutcome==="failed") {
      expect(h.player.nextElection).toEqual(addDays(g.date,30));
      expect(h.player.electionsSuspended).toBe(false);
    } else {
      expect(h.player.electionsSuspended).toBe(true);
      expect(h.ideologies.deu).toBe("nationalist_autocracy");
      expect(h.sanctions.usa).toContain("deu");
      expect(h.nations.deu.civilLiberties).toBeLessThan(g.nations.deu.civilLiberties);
      completeIdeologyTransition(h,"nationalist_autocracy","liberal_democracy");
      expect(h.chronicle.argentinaOutcome).toBe("ended");
      expect(h.player.electionsSuspended).toBe(false);
    }
    expect(applyAction(h,action).error).toBeTruthy();
  }
  expect(outcomes.size).toBe(2);
});
