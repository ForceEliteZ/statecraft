import { adjustRelation, getRelation, nationName, pushNews } from "./state";
import type { Bill, Crisis, GameState } from "./types";

export function publish(s: GameState, subject: string, domestic: string, world: string) {
  const reports = s.coverage ??= [];
  reports.unshift({ day:s.dayIndex, subject, domestic, world });
  if (reports.length > 6) reports.pop();
  pushNews(s, "National · " + subject + " — " + domestic, "info", "alert");
  pushNews(s, "World · " + subject + " — " + world, "info", "world");
}

export function regionalCoverage(s: GameState, c: Crisis, choice: string) {
  if (!c.region) return;
  const urgent = c.severity === 5;
  const [domestic, world, impact]: [string,string,number] = choice === "mobilize" ?
    urgent ? ["Relief crews welcome reinforcements as emergency routes reopen.", "Partners back the requested emergency deployment.", 1]
      : ["Local officials condemn deployment over their objections.", "Rights monitors question the use of uniformed personnel.", -4]
    : choice === "talks" ?
      urgent ? ["Merchants demand immediate protection as talks begin.", "Mediators welcome dialogue but warn of delays.", 0]
        : ["Organizers take seats at the negotiating table.", "Foreign editors praise restraint.", 2]
    : choice === "services" ? ["Local services win funding despite cost objections.", "Aid agencies welcome the release of funds.", 1]
    : choice === "mutual_aid" ? ["Neighbors send crews and postpone local repairs.", "Observers question long-term capacity.", 0]
    : choice === "expired" ? ["No decision arrived before the deadline.", "Partners question the administration’s response time.", -2]
    : ["Local officials left to handle the crisis alone.", urgent ? "Partners question national emergency planning." : "Commentators note a hands-off response.", urgent ? -2 : 0];

  const partners = Object.keys(s.nations).filter(id => id !== c.nationId && getRelation(s,id,c.nationId) > 15)
    .sort((a,b) => getRelation(s,b,c.nationId) - getRelation(s,a,c.nationId)).slice(0,3);
  for (const id of partners) adjustRelation(s,id,c.nationId,impact);
  if (c.playerFacing) {
    const response = impact && partners.length ? " " + partners.map(id => nationName(s,id)).join(", ") + " " + (impact > 0 ? "+" : "") + impact : "";
    const line = s.player.pressControl >= 65 && impact < 0 ? "State media defends the administration’s handling of events." : domestic;
    publish(s,c.title,line,world + response);
  } else if (urgent || impact < 0) {
    pushNews(s,nationName(s,c.nationId) + " · " + c.region + " — " + world,"info","world");
  }
}

export function legislativeCoverage(s: GameState, bill: Bill, decision: "signed" | "lapsed" | "vetoed") {
  const signed = decision === "signed";
  const domestic = decision === "lapsed" ? "Sponsors accuse the government of running out the clock."
    : signed ? bill.theme === "oddity" ? "Satirists celebrate a rare legislative victory." :
      bill.support >= 67 ? "A broad majority celebrates passage." : "Sponsors claim a win as critics count the cost."
      : bill.support >= 67 ? "A cross-party majority condemns the rejection." : "Opponents applaud as sponsors promise another vote.";
  const world = !signed ? "Foreign correspondents report a setback for the proposal."
    : bill.theme === "defense" ? "Neighbors review the shift in defense policy."
    : bill.theme === "rights" ? "Rights groups abroad scrutinize the new rules."
    : bill.theme === "oddity" ? "The new law makes the international humor pages."
    : (bill.sign.treasury ?? 0) < 0 ? "Foreign analysts question the cost of the new program." : "Foreign analysts review the change in national policy.";
  publish(s,bill.title + " · " + decision,domestic,world);
}
