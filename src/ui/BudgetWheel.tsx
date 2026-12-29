import { dailyBalance, dailyPuppetTribute, type Budget, type GameAction, type GameState } from "../engine";

const colors = { defense: "#81b7ff", intelligence: "#bd9dff", social: "#53dabc", infrastructure: "#ffbe78", diplomacy: "#e787aa" };
const presets: [string, Budget][] = [
  ["Balanced", { defense: 24, intelligence: 14, social: 26, infrastructure: 20, diplomacy: 16 }],
  ["Security", { defense: 36, intelligence: 20, social: 18, infrastructure: 14, diplomacy: 12 }],
  ["Growth", { defense: 15, intelligence: 10, social: 26, infrastructure: 35, diplomacy: 14 }],
];
const keys = Object.keys(colors) as (keyof Budget)[];

export function BudgetWheel({ game, act }: { game: GameState; act: (a: GameAction) => void }) {
  const { budget, taxRate } = game.player;
  const home = game.nations[game.player.nationId];
  const net = dailyBalance(game);
  let offset = 0;
  function adjust(key: keyof Budget, direction: number) {
    const next = { ...budget };
    const others = keys.filter(k => k !== key);
    for (let i = 0; i < 5; i++) {
      const source = others.sort((a,b) => direction * (next[b] - next[a]))[0];
      if (direction > 0 ? next[key] >= 60 || next[source] <= 5 : next[key] <= 5 || next[source] >= 60) break;
      next[key] += direction;
      next[source] -= direction;
    }
    act({ type: "set_budget", budget: next });
  }
  return <div className="stack">
    <p className="section-label">Spending priorities</p>
    <div className="budget-wheel">
      <svg viewBox="0 0 120 120" role="img" aria-label="Budget allocation">
        {keys.map(k => {
          const start = offset;
          offset += budget[k];
          return <circle key={k} cx="60" cy="60" r="49" pathLength="100" fill="none" transform="rotate(-90 60 60)"
            stroke={colors[k]} strokeWidth="15" strokeDasharray={Math.max(0,budget[k] - 0.6) + " 100"} strokeDashoffset={-start}/>;
        })}
        <text x="60" y="60" fill="currentColor" textAnchor="middle" fontWeight="700" fontSize="20">{taxRate}%</text>
        <text x="60" y="74" fill="var(--muted)" textAnchor="middle" fontSize="10">Tax rate</text>
      </svg>
      <div><strong>{Math.round(home.treasury)}</strong> treasury
        <p className={net >= 0 ? "positive" : "negative"}>≈ {net > 0 ? "+" : ""}{net.toFixed(1)} per day</p>
        {dailyPuppetTribute(game).treasury > 0 && (
          <p>Puppet tribute +{dailyPuppetTribute(game).treasury.toFixed(1)} treasury · +{dailyPuppetTribute(game).supplies.toFixed(1)} supplies</p>
        )}
        <p>{Math.round(game.player.politicalCapital)} political capital</p>
      <p>{Math.round(home.legislativeSupport)}% legislative support</p></div>
    </div>
    <div className="subtabs">{presets.map(([name, allocation]) => <button key={name}
      className={keys.every(key => Math.abs(allocation[key] - budget[key]) < 0.01) ? "active" : ""}
      onClick={() => act({ type: "set_budget", budget: allocation })}>{name}</button>)}</div>
    {keys.map(key => <div key={key} className="allocation">
      <i style={{ background: colors[key] }}/><span>{key}</span>
      <button aria-label={"Decrease " + key} disabled={budget[key] <= 5} onClick={() => adjust(key,-1)}>−</button>
      <strong>{Math.round(budget[key])}%</strong>
      <button aria-label={"Increase " + key} disabled={budget[key] >= 60} onClick={() => adjust(key,1)}>+</button>
    </div>)}
    <small className="muted">Each change redistributes up to 5 points across the other departments.</small>
    <div className="allocation"><i/><span>Tax rate</span>
      <button aria-label="Cut taxes" disabled={taxRate <= 10} onClick={() => act({ type:"set_tax", taxRate: taxRate - 1 })}>−</button>
      <strong>{taxRate}%</strong>
      <button aria-label="Raise taxes" disabled={taxRate >= 60} onClick={() => act({ type:"set_tax", taxRate: taxRate + 1 })}>+</button>
    </div>

  </div>;
}
