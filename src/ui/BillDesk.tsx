import { Coverage } from "./Coverage";
import { Icon } from "./Icon";
import { PolicyPreview } from "./PoliciesPanel";
import { chamber, type GameState, type GameAction, type StatEffects } from "../engine";

const labels: Partial<Record<keyof StatEffects, string>> = {
  legislativeSupport: "Legislature", politicalCapital: "Capital", institutionalIndependence: "Independence",
  civilLiberties: "Liberties", pressControl: "Press control",
};

export function Impacts({ effects }: { effects: StatEffects }) {
  return <span className="impacts">{Object.entries(effects).map(([key, value]) =>
    <span key={key} className={value < 0 ? "negative" : "positive"}>
      {labels[key as keyof StatEffects] ?? key} {value > 0 ? "+" : ""}{value}
    </span>)}</span>;
}

export function BillDesk({ game, act }: { game: GameState; act: (action: GameAction) => void }) {
  const { pending, proposal, history, nextDay } = game.legislature;
  const bill = pending ?? proposal;
  const debate = !pending && !!proposal;
  const funds = game.nations[game.player.nationId].treasury;
  const blocked = bill && (bill.sign.treasury ?? 0) < 0 && funds < -(bill.sign.treasury ?? 0);
  return <div className="stack">
    <p className="section-label">{bill?.chamber ?? chamber(game)}</p>
    {bill ? <article className="bill card">
      <header><strong>{bill.title} Bill</strong><span>{debate ? "Vote in " : ""}{Math.max(0, bill.deadline - game.dayIndex)}d{debate ? "" : " left"}</span></header>
      {bill.theme && <small className="muted">{bill.theme.toUpperCase()} · {bill.inspiration ? "Inspired by " + bill.inspiration : "Fictional proposal"}</small>}
      <p>{bill.summary}</p>
      {bill.senate !== undefined && <div className="roll-call">
        <strong>House {bill.support}%</strong><strong>Senate {bill.senate}%</strong>
      </div>}
      <svg viewBox="0 0 240 114" role="img" aria-label={bill.support + "% in favor"}>
        {Array.from({length: 100}, (_, i) => {
          const angle = Math.PI * (1 - Math.floor(i / 5) / 19);
          const r = 60 + (i % 5) * 11;
          return <circle key={i} cx={120 + Math.cos(angle) * r} cy={108 - Math.sin(angle) * r} r="4"
            fill={i < bill.support ? "var(--accent)" : "#485e7b"} />;
        })}
        <text x="120" y="91" textAnchor="middle" fill="currentColor" fontSize="23" fontWeight="700">{bill.support}%</text>
        <text x="120" y="106" textAnchor="middle" fill="var(--muted)" fontSize="11">{bill.senate !== undefined ? "House" : "in favor"}</text>
      </svg>
      {debate ? <>
        <Impacts effects={bill.sign}/>
        <p>{bill.senate !== undefined ? "Both chambers need" : bill.chamber + " needs"} over 50%. Estimates can move 6 points either way on voting day.</p>
        {bill.stance ? <strong>You {bill.stance} this bill.</strong> : <>
          <div className="roll-call">{(["support","oppose"] as const).map(stance => {
            const blocked = game.player.politicalCapital < 5
              ? "< 5 political capital"
              : game.dayIndex >= bill.deadline
                ? "Vote deadline reached"
                : null;
            return <button key={stance} disabled={Boolean(blocked)} title={blocked ?? "Spend 5 political capital to lobby this bill."}
              onClick={() => act({ type:"lobby_bill", id:bill.id, stance })}>
              {stance === "support" ? "Support +9" : "Oppose −9"} pts
              {blocked ? ` · ${blocked}` : ""}
            </button>;
          })}</div>
          <small>Spend 5 capital once, or stay neutral for free.</small>
        </>}
        <small className="muted">Taking a side wins 2 legislative support on success or costs 3 on defeat.</small>
      </> : <>
      {bill.reform && <PolicyPreview game={game} reform={bill.reform}/>}
      <button className="choice sign" disabled={Boolean(blocked)} onClick={() => act({type:"decide_bill", id:bill.id, decision:"signed"})}>
        <strong><Icon name="sign"/> {bill.council ? "Ratify proposal" : "Sign into law"}</strong><Impacts effects={bill.sign}/>
      </button>
      {blocked && <small className="warn-text">Insufficient treasury</small>}
      <button className="choice veto" onClick={() => act({type:"decide_bill", id:bill.id, decision:"vetoed"})}>
        <strong><Icon name="veto"/> {bill.council ? "Reject proposal" : "Veto bill"}</strong><Impacts effects={bill.veto}/>
      </button>
      <small className="muted">Letting it lapse costs 4 legislative support and 2 approval.</small>
      </>}
    </article> : <article className="card"><strong>No bill awaiting review</strong>
      <p>Debate opens in {Math.max(0, nextDay - game.dayIndex - 8)} days. You can lobby before the vote. Passed bills stay on your desk for 12 days.</p>
    </article>}
    <Coverage game={game}/>
    {history.length > 0 && <p className="section-label">Legislative record</p>}
    {history.map(item => <div className="card slim legislative-record" key={item.day + item.title}>
      <header><strong>{item.title}</strong><span>Day {item.day}</span></header>
      <small>{item.vote}</small>
      <span className={item.decision === "signed" ? "positive" : "negative"}>{item.decision}</span>
    </div>)}
  </div>;
}
