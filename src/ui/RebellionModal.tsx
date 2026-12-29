import { nationName, occupationOutlook, territoryById, type GameAction, type GameState, type Rebellion } from "../engine";

export function RebellionModal({
  game,
  rebellion,
  onAct,
  onClose,
}: {
  game: GameState;
  rebellion: Rebellion;
  onAct: (action: GameAction) => void;
  onClose: () => void;
}) {
  const occupation = game.occupations.find((item) => item.id === rebellion.occupationId);
  const territory = territoryById(game.era, rebellion.territoryId);

  return (
    <div className="modal-backdrop">
      <div className="modal resolution-drawer">
        <p className="eyebrow">Border rebellion · day {rebellion.days}</p>
        <h2>
          Insurgency in {territory?.name ?? nationName(game, rebellion.nationId)}
        </h2>
        <p>
          Local popularity is too low to hold this occupied territory quietly. Choose a garrison crackdown,
          reconstruction and autonomy, or negotiated concessions.
        </p>
        {occupation && (
          <dl className="tally-stats">
            <div>
              <dt>Local popularity</dt>
              <dd>{Math.round(occupation.popularity)}</dd>
            </div>
            <div>
              <dt>Resistance</dt>
              <dd>{Math.round(occupation.resistance)}</dd>
            </div>
            <div>
              <dt>Garrison</dt>
              <dd>{Math.round(occupation.garrison)}</dd>
            </div>
            <div>
              <dt>Garrison decay</dt>
              <dd>{occupationOutlook(occupation)}</dd>
            </div>
            <div>
              <dt>Rebellion intensity</dt>
              <dd>{Math.round(rebellion.intensity)}</dd>
            </div>
          </dl>
        )}
        <div className="option-list">
          <button onClick={() => onAct({ type: "respond_rebellion", rebellionId: rebellion.id, response: "garrison" })}>
            <strong>Deploy garrison / military crackdown</strong>
            <span>Moves a ground unit in, cuts resistance, and lowers local popularity.</span>
          </button>
          <button onClick={() => onAct({ type: "respond_rebellion", rebellionId: rebellion.id, response: "reconstruction" })}>
            <strong>Invest in reconstruction and autonomy</strong>
            <span>Spends 12 treasury to raise popularity and ease resistance.</span>
          </button>
          <button onClick={() => onAct({ type: "respond_rebellion", rebellionId: rebellion.id, response: "concession" })}>
            <strong>Negotiate concessions</strong>
            <span>Spends 6 political capital to grant local autonomy and cool the uprising.</span>
          </button>
        </div>
        <button className="ghost" onClick={onClose}>
          Close — rebellion stays active
        </button>
      </div>
    </div>
  );
}
