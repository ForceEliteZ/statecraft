import {
  conferenceEnemyId,
  enemyOfPlayer,
  nationName,
  peaceDemandBlock,
  peacePreviewOwners,
  selectedPeaceDistricts,
  territoryById,
  type GameAction,
  type GameState,
} from "../engine";

export function PeaceConferenceModal({
  game,
  onAct,
}: {
  game: GameState;
  onAct: (action: GameAction) => void;
}) {
  const conference = game.peaceConference;
  if (!conference) return null;
  const war = game.wars.find((item) => item.id === conference.warId);
  const enemyId = war ? enemyOfPlayer(war, game.player.nationId) : conference.loserId;
  const early = conference.trigger !== "capitulation" && (war?.days ?? 0) < 14;
  const spent = conference.warScore - conference.remainingScore;
  const selectedDistricts = selectedPeaceDistricts(conference);
  const preview = peacePreviewOwners(game);
  const annexDemands = conference.availableDemands.filter((demand) => demand.kind === "annex");
  const otherDemands = conference.availableDemands.filter((demand) => demand.kind !== "annex");

  return (
    <div className="peace-conference-dock" role="dialog" aria-label="Peace conference">
      <div className="modal peace-conference">
        <header className="peace-conference-head">
          <p className="eyebrow">
            {conference.trigger === "capitulation" ? "Enemy capitulation" : "Peace conference"}
          </p>
          <h2>War negotiation with {nationName(game, enemyId)}</h2>
          <p>
            Select individual districts on this panel or by clicking the capital and frontier on the map.
            Only chosen districts change sovereignty when the treaty is sealed.
          </p>
          <div className="score-row">
            <span>War score {conference.warScore}</span>
            <span>Spent {spent}</span>
            <span>Remaining {conference.remainingScore}</span>
          </div>
          <div className="bar">
            <i style={{ width: `${Math.max(0, Math.min(100, conference.remainingScore))}%` }} />
          </div>
        </header>
        <div className="peace-conference-body">
        <p className="section-label">District claims</p>
        <div className="option-list">
          {annexDemands.map((demand) => {
            const selected = conference.selectedDemandIds.includes(demand.id);
            const territory = demand.territoryId ? territoryById(game.era, demand.territoryId) : null;
            const previewOwner = demand.territoryId ? preview[demand.territoryId] : null;
            const shortfall = peaceDemandBlock(conference, demand);
            return (
              <button
                key={demand.id}
                className={selected ? "active" : ""}
                disabled={early || Boolean(shortfall)}
                title={early ? "Requires 14 days at war or capitulation." : shortfall ?? demand.detail}
                onClick={() => onAct({ type: "toggle_peace_demand", demandId: demand.id })}
              >
                <strong>
                  {demand.label}
                  {demand.cost > 0 ? ` · ${demand.cost} score` : ""}
                </strong>
                <span>{early ? "Requires 14 days at war or capitulation." : shortfall ?? demand.detail}</span>
                {territory && (
                  <span className="tradeoff">
                    {territory.kind} district · preview owner {nationName(game, previewOwner ?? territory.nationId)}
                    {selected ? " · selected" : ""}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <p className="muted">
          {selectedDistricts.length === 0
            ? "No districts selected. Unclaimed land stays with the defeated government."
            : `${selectedDistricts.length} district${selectedDistricts.length === 1 ? "" : "s"} marked for transfer.`}
        </p>
        <p className="section-label">Other terms</p>
        <div className="option-list">
          {otherDemands.map((demand) => {
            const selected = conference.selectedDemandIds.includes(demand.id);
            const shortfall = peaceDemandBlock(conference, demand);
            return (
              <button
                key={demand.id}
                className={selected ? "active" : ""}
                disabled={Boolean(shortfall)}
                title={shortfall ?? demand.detail}
                onClick={() => onAct({ type: "toggle_peace_demand", demandId: demand.id })}
              >
                <strong>
                  {demand.label}
                  {demand.cost > 0 ? ` · ${demand.cost} score` : ""}
                </strong>
                <span>{shortfall ?? demand.detail}</span>
              </button>
            );
          })}
        </div>
        </div>
        <footer className="peace-conference-foot">
          <div className="row">
            <button className="primary" onClick={() => onAct({ type: "confirm_peace_conference" })}>
              Seal the settlement
            </button>
            {conference.trigger !== "capitulation" && (
              <button className="ghost" onClick={() => onAct({ type: "close_peace_conference" })}>
                Return to the war
              </button>
            )}
          </div>
          <p className="muted">Conference target {nationName(game, conferenceEnemyId(game) ?? enemyId)}</p>
        </footer>
      </div>
    </div>
  );
}
