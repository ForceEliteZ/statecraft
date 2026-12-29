import { pushNews } from "./state";
import type { Facility, GameAction, GameState, Industry } from "./types";

export const facilities = {
  grid: { name:"Power grid", cost:14, work:7, effect:"Powers up to 3 sites in the eight neighboring lots." },
  civil: { name:"Civil factory", cost:23, work:13, effect:"+0.6 treasury per day and 20% faster construction." },
  arms: { name:"Arms works", cost:26, work:15, effect:"+1.5 supplies per day for operations and airlifts." },
  garrison: { name:"Army base", cost:19, work:10, effect:"+8% home defense and faster formation recovery." },
};
export const lots = 15;
export const siteName = (site:number) => "ABC"[Math.floor(site / 5)] + (site%5 + 1);

export function newIndustry(): Industry {
  const sites = Array<Facility|null>(lots).fill(null);
  sites[7] = "grid";
  return { sites, queue:[], supplies:48, priority:"civil", overtimeUntil:0 };
}

export function adjacent(a:number,b:number) {
  return a !== b && Math.abs(a%5 - b%5) <= 1 && Math.abs(Math.floor(a/5) - Math.floor(b/5)) <= 1;
}

// Each grid has three connections. Re-route earlier sites if another grid can serve them.
export function production(s:GameState) {
  const { sites, priority, overtimeUntil } = s.industry;
  const lines = sites.flatMap((kind,i) => kind === "grid" ? [i,i,i] : []);
  const used = lines.map(() => -1);
  function connect(site:number, visited:Set<number>):boolean {
    for (let k=0;k<lines.length;k++) {
      if (visited.has(k) || !adjacent(lines[k],site)) continue;
      visited.add(k);
      if (used[k] === -1 || connect(used[k],visited)) {
        used[k] = site;
        return true;
      }
    }
    return false;
  }
  const count = {grid:lines.length/3,civil:0,arms:0,garrison:0};
  const consumers = sites.flatMap((kind,i) => kind && kind !== "grid" ? [i] : []);
  consumers.sort((a,b) => Number(sites[b] === priority) - Number(sites[a] === priority));
  for (const i of consumers) if (connect(i,new Set())) count[sites[i]!]++;
  const links = used.flatMap((to,i) => to < 0 ? [] : [{from:lines[i],to}]);
  const overtime = overtimeUntil > s.dayIndex;
  return { count, links, offline:consumers.filter(i=>!used.includes(i)), capacity:lines.length,
    income:Math.round((count.civil*.6-count.garrison*.2)*10)/10,
    output:.4 + count.arms*1.5, speed:(1+count.civil*.2)*(overtime ? 2 : 1), overtime };
}

type Order = Extract<GameAction,{type:"construct"|"project"|"industrial_order"}>;
export function industryAction(s:GameState,a:Order):string|null {
  const plan = s.industry, n = s.nations[s.player.nationId];
  if (a.type === "industrial_order") {
    if (a.order === "overtime") {
      if (plan.overtimeUntil > s.dayIndex || !plan.queue.length) return "Requires a running project without overtime.";
      if (n.stability < 10 || s.player.politicalCapital < 6) return "Need 10 stability and 6 capital.";
      n.stability -= 4;
      s.player.politicalCapital -= 6;
      plan.overtimeUntil = s.dayIndex + 10;
      pushNews(s,"Emergency shifts double construction speed for ten days.","major","alert");
    } else plan.priority = a.order;
    return null;
  }
  const site = a.site;
  if (!Number.isInteger(site) || site < 0 || site >= lots) return "Invalid parcel.";
  const queue = plan.queue, index = queue.findIndex(q=>q.site===site);
  const current = plan.sites[site];
  if (a.type === "construct") {
    if (!Object.hasOwn(facilities,a.kind) || current || index >= 0) return "Choose a vacant parcel.";
    if (queue.length >= 4) return "All four project slots are reserved.";
    const {cost,work} = facilities[a.kind];
    if (n.treasury < cost) return "Insufficient treasury.";
    n.treasury -= cost;
    queue.push({site,kind:a.kind,remaining:work,cost});
  } else if (a.order === "remove") {
    if (!current || index >= 0) return "No finished building here.";
    plan.sites[site] = null;
  } else if (a.order === "convert") {
    if ((current !== "civil" && current !== "arms") || index >= 0) return "Choose a working factory.";
    if (n.treasury < 6 || queue.length >= 4) return "Need 6 treasury and a free project slot.";
    n.treasury -= 6;
    queue.push({site,kind:current === "civil" ? "arms" : "civil",remaining:5,cost:6});
  } else {
    if (index < 0) return "Project has already closed.";
    const [item] = queue.splice(index,1);
    if (a.order === "first") queue.unshift(item);
    else n.treasury += Math.floor(item.cost/2);
  }
  return null;
}

export function tickIndustry(s:GameState) {
  const plan = s.industry, p = production(s);
  plan.supplies = Math.min(150, plan.supplies + p.output);
  const active = plan.queue[0];
  if (!active) return;
  // Tick has already advanced the date. The shift includes the final workday.
  const speed = (1+p.count.civil*.2)*(plan.overtimeUntil >= s.dayIndex && plan.overtimeUntil > 0 ? 2 : 1);
  active.remaining = Math.round((active.remaining-speed)*100)/100;
  if (active.remaining > 0) return;
  plan.sites[active.site] = active.kind;
  plan.queue.shift();
  const offline = production(s).offline.includes(active.site);
  pushNews(s,facilities[active.kind].name+" completed at "+siteName(active.site)+(offline ? " · waiting for power." : "."),"major","alert");
}
