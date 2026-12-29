import { nationName, type GameAction, type GameState, type InquiryAction } from "../engine";

export function Inquiry({game, act}: {game:GameState; act:(a:GameAction) => void}) {
  const c = game.leadership.active;
  if (!c) return null;
  const home = game.player.nationId;
  const local = c.victim === home;
  const days = c.due - game.dayIndex;
  const cash = game.nations[home].treasury;
  const sponsor = c.finding === "foreign" && c.sponsor ? nationName(game,c.sponsor) : null;
  const respond = (decision: InquiryAction) => act({type:"inquiry",id:c.id,decision});
  const routes = { commission:"Independent commission", intelligence:"Intelligence review", local:"Local authorities" };
  return <article className="card case-file">
    <header><b>{nationName(game,c.victim)}</b><span>Day {c.opened}</span></header>
    <h2>{c.fatal ? "Head of government assassinated" : "Leader survives assassination attempt"}</h2>
    {c.phase === "briefing" && <>
      <p>{c.fatal ? local
        ? "You take office as successor. The cabinet stays in place. Any pending regime transition has ended."
        : "A successor has taken office. The new government is seeking independent evidence."
        : local ? "You survived. The cabinet needs a decision on the investigation." : "The government requests help establishing responsibility."}</p>
      <p className="muted">No sponsor has been confirmed. Local authorities take over in {days} days.</p>
      <button disabled={cash < 9} onClick={() => respond("commission")}>Independent commission · 9 treasury
        <small>12 days · Public evidence review</small></button>
      <button disabled={game.player.politicalCapital < 4} onClick={() => respond("intelligence")}>Intelligence review · 4 capital
        <small>6 days · Depends on your intelligence budget, minister and networks</small></button>
      <button onClick={() => respond("local")}>Leave it to local authorities
        <small>9 days · Free, with a higher chance of an inconclusive result</small></button>
    </>}
    {c.phase === "investigating" && <>
      <strong>{c.extended ? "Second review" : c.route && routes[c.route]}</strong>
      <div className="case-progress" aria-label={days + " days to report"}>
        {Array.from({length:c.extended ? 9 : c.route === "commission" ? 12 : c.route === "intelligence" ? 6 : 9},
          (_,i) => <i key={i} data-waiting={i < days}/>)}
      </div>
      <small>Findings due in {days} days · Attribution pending</small>
    </>}
    {c.phase === "report" && <>
      <strong>{sponsor ? "Evidence confirms sponsorship by " + sponsor : c.finding === "domestic"
        ? "Domestic plot confirmed. No foreign involvement found." : "Investigators could not establish responsibility."}</strong>
      {sponsor && !local && <p>{nationName(game,c.victim)} has imposed sanctions on {sponsor}.</p>}
      {sponsor && c.sponsor && <button className="danger" disabled={game.sanctions[home]?.includes(c.sponsor)}
        onClick={() => respond("sanction")}>Sanction {sponsor}<small>Relations −12 · Tension +4</small></button>}
      {c.finding === "inconclusive" && !c.extended && <button disabled={cash < 6}
        onClick={() => respond("extend")}>Request a second review · 6 treasury · 9 days</button>}
      <button onClick={() => respond("publish")}>Publish findings
        <small>Independence +3 · Approval {c.finding === "inconclusive" ? "−1" : "+3"}{sponsor && " · Relations −6"}</small></button>
      <button onClick={() => respond("quiet")}>Respond privately<small>Tension −2 · Approval −2</small></button>
      <small>Without a decision in {days} days the cabinet will respond privately.</small>
    </>}
  </article>;
}
