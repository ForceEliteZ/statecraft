import { addDays, clamp } from "./calendar";
import { completeIdeologyTransition, nationIdeology } from "./ideology";
import { chance } from "./rng";
import { adjustRelation, applyEffects } from "./state";
import type { Story } from "./data/stories";
import type { GameState } from "./types";

export const argentina:Story={
  id:25,nation:"deu",era:"coldwar",title:"The Buenos Aires File",category:"Fictional alternate history",
  agencies:"BND · Federal Prosecutor · Foreign Office",target:null,
  body:"In this alternate timeline, Argentine authorities have found Adolf Hitler alive. Bonn receives confirmation hours before the story breaks. Prosecutors seek his arrest. A faction in the cabinet instead proposes restoring the Nazi government. The Bundestag has convened an emergency session.",
  options:[
    {label:"Request his arrest and extradition for trial in West Germany",approach:"Criminal prosecution",
      effects:{institutionalIndependence:7,approval:4,treasury:-5},risk:"Prosecutors will have to decide whether to open sensitive state archives."},
    {label:"Seek custody through an international tribunal",approach:"International justice",
      effects:{worldTension:-5,politicalCapital:-6,legislativeSupport:3},risk:"The tribunal may demand access to protected government records."},
    {label:"Back an attempt to restore the Nazi government",approach:"Constitutional rupture",
      effects:{stability:-12,approval:-10,legislativeSupport:-10,worldTension:12},risk:"A second decision in seven days can break the constitution. Failure forces an election. Success suspends elections and triggers sanctions."},
  ],
};

// One draw, separate from the two regular German stories.
export function drawArgentina(g:GameState) {
  if(g.era!=="coldwar" || g.player.nationId!=="deu" || g.chronicle.argentinaDrawn ||
    g.sovereignty.arg?.status==="annexed" || g.dayIndex<50+Math.abs(g.seed%35)) return false;
  g.chronicle.argentinaDrawn=true;
  return chance(g,.10);
}

export function argentinaHearing(g:GameState,choice:number):Story {
  const base={...argentina,agencies:"Bundestag · Constitutional Court · Foreign Office"};
  if(choice===2) return {...base,title:"The constitutional breaking point",
    body:"The court has rejected the restoration proposal. Ministers are resigning, unions have called a general strike and allied governments threaten to suspend relations. You can withdraw or risk a collapse of constitutional government.",
    options:[
      {label:"Withdraw, arrest the conspirators and seek Hitler's extradition",approach:"Uphold the constitution",
        effects:{authoritarian:-8,institutionalIndependence:6,approval:-3},risk:"The coalition faces an inquiry."},
      {label:"Attempt to reinstate the Nazi regime",approach:"Attempted takeover",effects:{worldTension:10,approval:-6},
        risk:restorationChance(g)+"% chance of seizure of power. Failure triggers an early election. Both outcomes damage stability."},
    ]};
  return {...base,title:choice===0?"The extradition hearings":"The tribunal convenes",
    body:choice===0?"Argentina has arrested Hitler. Prosecutors have received an extradition order, but a bundle of sealed files implicates officials now in public office. Survivors are asking to see the entire record.":
      "Argentina places Hitler in custody pending transfer to the tribunal. Survivors and foreign judges request access to West German archives. Ministers warn that some witnesses could lose their anonymity.",
    options:[
      {label:"Release the archives with protections for witnesses",approach:"Public inquiry",effects:{institutionalIndependence:8,treasury:-7,approval:4},risk:"Cabinet members face public scrutiny."},
      {label:"Limit access to the judges and prosecution",approach:"Restricted proceedings",effects:{stability:4,legislativeSupport:-4},risk:"Opposition parties demand a public accounting."},
    ]};
}

export function restorationChance(g:GameState) {
  return Math.round(clamp(48+g.player.authoritarian*.45-g.nations.deu.institutionalIndependence*.35,10,80));
}

export function finishHearing(g:GameState,route:number,decision:number) {
  if(route!==2 || decision===0) {
    const tribunal=route===1;
    g.chronicle.argentinaOutcome=tribunal?"tribunal":"arrest";
    adjustRelation(g,"deu","arg",8);
    return tribunal?"Hitler is transferred to an international tribunal for trial.":
      "Hitler is arrested and extradited for trial in West Germany.";
  }
  const n=g.nations.deu;
  g.player.ideologyTransition=null;
  const success=chance(g,restorationChance(g)/100);
  if(!success) {
    g.chronicle.argentinaOutcome="failed";
    g.player.electionsSuspended=false;
    g.player.authoritarian=Math.min(40,g.player.authoritarian);
    g.player.nextElection=addDays(g.date,30);
    applyEffects(g,"deu",{stability:-8,politicalCapital:-15,legislativeSupport:-10},true);
    return "The restoration fails. Hitler is detained. The cabinet falls and an election is called in 30 days.";
  }
  completeIdeologyTransition(g,nationIdeology(g,"deu"),"nationalist_autocracy");
  g.chronicle.argentinaOutcome="restored";
  g.player.electionsSuspended=true;
  g.player.authoritarian=Math.max(80,g.player.authoritarian);
  n.civilLiberties=Math.min(16,n.civilLiberties);
  n.institutionalIndependence=Math.min(18,n.institutionalIndependence);
  applyEffects(g,"deu",{stability:-14,economy:-9,parliament:-35,judiciary:-30},true);
  for(const id of ["usa","gbr","fra","rus","pol","can"]) {
    if(!g.nations[id]) continue;
    adjustRelation(g,"deu",id,-45);
    const list=g.sanctions[id]??=[];
    if(!list.includes("deu")) list.push("deu");
    g.pacts=g.pacts.filter(p=>![p.a,p.b].includes("deu") || ![p.a,p.b].includes(id));
  }
  return "The Nazi government seizes power. Elections are suspended, mass strikes spread and foreign governments impose sanctions.";
}
