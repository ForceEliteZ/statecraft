import { doctrineLabel, legalProfileFor, recordDiplomaticAct } from "./aiDiplomacy";
import { concludeCeasefireWithTally } from "./peace-conference";
import { chance } from "./rng";
import { adjustRelation, allocId, getRelation, nationName, pushNews } from "./state";
import type {
  Era,
  GameState,
  UnCouncilState,
  UnCouncilVote,
  UnResolution,
  UnResolutionKind,
  UnVoteChoice,
} from "./types";

export const UN_PROPOSE_COST = 6;
export const UN_LOBBY_COST = 4;
export const UN_RALLY_COST = 3;
export const UNSC_PASS_VOTES = 9;

export const RESOLUTION_LABEL: Record<UnResolutionKind, string> = {
  sanctions_package: "International Sanctions Package",
  ceasefire: "Mandatory Ceasefire Resolution",
  peacekeeping: "UN Peacekeeping Mission",
  arms_embargo: "Arms Embargo",
  condemnation: "Formal Diplomatic Condemnation",
};

const COLD_ELECTED = ["irl", "egy", "bra", "ven", "rou", "nor", "ind", "swe", "jpn", "mex"];
const MODERN_ELECTED = ["jpn", "ind", "bra", "mex", "egy", "tur", "pol", "kor", "aus", "zaf"];

export function chinaSeatFor(era: Era): string {
  return era === "coldwar" ? "twn" : "chn";
}

export function permanentMembers(era: Era): string[] {
  return ["usa", "gbr", "rus", "fra", chinaSeatFor(era)];
}

export function electedMembers(state: GameState): string[] {
  const pool = state.era === "coldwar" ? COLD_ELECTED : MODERN_ELECTED;
  const p5 = new Set(permanentMembers(state.era));
  return pool.filter((id) => state.nations[id] && !p5.has(id)).slice(0, 10);
}

export function councilMembers(state: GameState): string[] {
  return [...permanentMembers(state.era).filter((id) => state.nations[id]), ...electedMembers(state)];
}

export function isPermanentMember(state: GameState, nationId: string): boolean {
  return permanentMembers(state.era).includes(nationId);
}

export function isCouncilMember(state: GameState, nationId: string): boolean {
  return councilMembers(state).includes(nationId);
}

export function coldWarCouncilNote(era: Era): string | null {
  if (era !== "coldwar") return null;
  return "October 1962: the China seat is held by the Republic of China in Taipei. The People's Republic sits outside the United Nations. France keeps an independent line from Washington, and the Soviet Union treats the veto as a shield for Cuba and the Warsaw Pact.";
}

export function createUnState(era: Era, nationIds: string[]): UnCouncilState {
  const reputation: Record<string, number> = {};
  for (const id of nationIds) reputation[id] = 50;
  return {
    chinaSeatId: chinaSeatFor(era),
    permanentIds: permanentMembers(era),
    electedIds: [],
    resolutions: [],
    peacekeeping: [],
    unSanctions: [],
    armsEmbargoes: [],
    reputation,
    gaSentiment: era === "coldwar" ? 48 : 52,
    lastAiProposalDay: -999,
  };
}

export function initUn(state: GameState): void {
  const ids = Object.keys(state.nations);
  state.un ??= createUnState(state.era, ids);
  state.un.chinaSeatId = chinaSeatFor(state.era);
  state.un.permanentIds = permanentMembers(state.era).filter((id) => state.nations[id]);
  state.un.electedIds = electedMembers(state);
  state.un.resolutions ??= [];
  state.un.peacekeeping ??= [];
  state.un.unSanctions ??= [];
  state.un.armsEmbargoes ??= [];
  state.un.reputation ??= {};
  for (const id of ids) state.un.reputation[id] ??= 50;
  state.un.gaSentiment ??= 50;
  state.un.lastAiProposalDay ??= -999;
  state.diplomaticActs ??= [];
  state.aiResponseCooldowns ??= {};
}

export function resolutionTitle(kind: UnResolutionKind, targetName: string): string {
  return `${RESOLUTION_LABEL[kind]} — ${targetName}`;
}

function articleFor(label: string): string {
  return /^[aeiou]/i.test(label) ? "an" : "a";
}

function clamp(value: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, value));
}

function bumpReputation(state: GameState, nationId: string, delta: number): void {
  state.un.reputation[nationId] = clamp((state.un.reputation[nationId] ?? 50) + delta);
}

function relatedWar(state: GameState, targetId: string, warId?: string) {
  if (warId) return state.wars.find((war) => war.id === warId && war.active) ?? null;
  return (
    state.wars.find(
      (war) => war.active && (war.attackerId === targetId || war.defenderId === targetId || war.theaterId === targetId),
    ) ?? null
  );
}

function relatedStandoff(state: GameState, targetId: string, standoffId?: string) {
  if (standoffId) return state.standoffs.find((item) => item.id === standoffId && item.active) ?? null;
  return (
    state.standoffs.find(
      (item) => item.active && (item.aggressorId === targetId || item.targetId === targetId),
    ) ?? null
  );
}

export function voteTally(resolution: UnResolution): {
  for: number;
  against: number;
  abstain: number;
  veto: number;
} {
  return {
    for: resolution.votes.filter((vote) => vote.vote === "for").length,
    against: resolution.votes.filter((vote) => vote.vote === "against").length,
    abstain: resolution.votes.filter((vote) => vote.vote === "abstain").length,
    veto: resolution.votes.filter((vote) => vote.vote === "veto").length,
  };
}

function rationaleFor(
  state: GameState,
  voterId: string,
  resolution: UnResolution,
  vote: UnVoteChoice,
): string {
  const profile = legalProfileFor(state, voterId);
  const target = nationName(state, resolution.targetId);
  const sponsor = nationName(state, resolution.sponsorId);
  const voter = nationName(state, voterId);
  const draft = RESOLUTION_LABEL[resolution.kind].toLowerCase();
  if (voterId === resolution.targetId) {
    return `${voter} is the named target and votes against the ${draft}.`;
  }
  if (vote === "veto") {
    return `${voter} casts a P5 veto. Binding measures against ${target} would hit a partner or a core interest under ${profile.label.toLowerCase()}.`;
  }
  if (vote === "for") {
    return `${voter} votes for the ${draft} sponsored by ${sponsor}. ${profile.constraints[0] ?? doctrineLabel(profile.doctrine)}`;
  }
  if (vote === "against") {
    return `${voter} votes against binding measures on ${target}. Relations with the target and ${profile.label.toLowerCase()} do not support the draft.`;
  }
  return `${voter} abstains on the ${draft}. ${profile.constraints[0] ?? "The government will not own this text."}`;
}

export function decideCouncilVote(state: GameState, voterId: string, resolution: UnResolution): UnCouncilVote {
  const permanent = isPermanentMember(state, voterId);
  const alignedId = state.puppets[voterId]?.overlordId ?? voterId;
  const profile = legalProfileFor(state, alignedId);
  const relSponsor = getRelation(state, alignedId, resolution.sponsorId);
  const relTarget = getRelation(state, alignedId, resolution.targetId);
  const lobby = resolution.lobbying[voterId] ?? 0;
  const reputation = state.un.reputation[voterId] ?? 50;
  let score = 0;
  score += relSponsor * 0.35;
  score -= relTarget * 0.45;
  score += (state.un.gaSentiment - 50) * 0.25;
  score += lobby * 8;
  score += (reputation - 50) * 0.08;
  if (voterId === resolution.sponsorId) score += 40;
  if (voterId === resolution.targetId) score -= 50;
  if (profile.prefersMultilateral) score += 8;
  if (profile.doctrine === "neutrality_humanitarian") {
    if (resolution.kind === "peacekeeping" || resolution.kind === "ceasefire") score += 16;
    if (resolution.kind === "condemnation") score += 6;
  }
  if (profile.doctrine === "constitutional_war_powers" && resolution.kind === "sanctions_package") score += 6;
  if (profile.doctrine === "autocratic_decree") {
    if (relTarget > 20) score -= 18;
    if (resolution.kind === "peacekeeping") score -= 6;
  }
  if (state.era === "coldwar") {
    if (alignedId === "rus" && (resolution.targetId === "cub" || resolution.targetId === "ddr" || resolution.targetId === "prk" || relTarget > 25)) {
      score -= 28;
    }
    if ((alignedId === "usa" || alignedId === "gbr") && (resolution.targetId === "usa" || resolution.targetId === "gbr" || relTarget > 40)) {
      score -= 22;
    }
    if (alignedId === "fra") score -= 4;
    if (alignedId === "twn" && resolution.targetId === "chn") score += 18;
    if (alignedId === "twn" && resolution.sponsorId === "chn") score -= 24;
  }
  if (state.sanctions[alignedId]?.includes(resolution.targetId)) score += 10;
  if (getRelation(state, alignedId, resolution.targetId) >= 55) score -= 20;

  let vote: UnVoteChoice = "abstain";
  if (score >= 12) vote = "for";
  else if (score <= -14) vote = "against";

  const protectsTarget =
    voterId === resolution.targetId ||
    relTarget >= 48 ||
    (state.era === "coldwar" && alignedId === "rus" && (resolution.targetId === "cub" || relTarget >= 30));
  const punitive =
    resolution.kind === "sanctions_package" ||
    resolution.kind === "arms_embargo" ||
    resolution.kind === "condemnation" ||
    resolution.kind === "ceasefire";
  if (permanent && protectsTarget && punitive && vote !== "for") {
    vote = "veto";
  } else if (permanent && vote === "against" && protectsTarget && lobby < 2) {
    vote = "veto";
  }

  return {
    nationId: voterId,
    vote,
    rationale: rationaleFor(state, voterId, resolution, vote),
    permanent,
  };
}

function generalAssemblyTally(state: GameState, resolution: UnResolution): void {
  let gaFor = 0;
  let gaAgainst = 0;
  let gaAbstain = 0;
  for (const nationId of Object.keys(state.nations)) {
    if (nationId === resolution.targetId) {
      gaAgainst += 1;
      continue;
    }
    const relSponsor = getRelation(state, nationId, resolution.sponsorId);
    const relTarget = getRelation(state, nationId, resolution.targetId);
    const profile = legalProfileFor(state, nationId);
    let score = relSponsor * 0.3 - relTarget * 0.4 + (profile.prefersMultilateral ? 6 : 0);
    if (resolution.kind === "peacekeeping" || resolution.kind === "ceasefire") score += profile.humanitarianWeight * 12;
    if (score >= 8) gaFor += 1;
    else if (score <= -8) gaAgainst += 1;
    else gaAbstain += 1;
  }
  resolution.gaFor = gaFor;
  resolution.gaAgainst = gaAgainst;
  resolution.gaAbstain = gaAbstain;
  const total = Math.max(1, gaFor + gaAgainst + gaAbstain);
  state.un.gaSentiment = clamp(state.un.gaSentiment * 0.7 + (gaFor / total) * 100 * 0.3);
}

function collectAiVotes(state: GameState, resolution: UnResolution): void {
  const playerId = state.player.nationId;
  for (const memberId of councilMembers(state)) {
    if (resolution.votes.some((vote) => vote.nationId === memberId)) continue;
    if (memberId === playerId && isCouncilMember(state, playerId)) {
      resolution.pendingPlayerVote = true;
      continue;
    }
    resolution.votes.push(decideCouncilVote(state, memberId, resolution));
  }
}

function applyPassedResolution(state: GameState, resolution: UnResolution): void {
  const target = state.nations[resolution.targetId];
  const war = relatedWar(state, resolution.targetId, resolution.relatedWarId);
  const standoff = relatedStandoff(state, resolution.targetId, resolution.relatedStandoffId);
  bumpReputation(state, resolution.sponsorId, 4);
  if (resolution.kind === "sanctions_package") {
    if (!state.un.unSanctions.includes(resolution.targetId)) state.un.unSanctions.push(resolution.targetId);
    for (const vote of resolution.votes.filter((item) => item.vote === "for")) {
      state.sanctions[vote.nationId] ??= [];
      if (!state.sanctions[vote.nationId].includes(resolution.targetId) && vote.nationId !== resolution.targetId) {
        state.sanctions[vote.nationId].push(resolution.targetId);
      }
    }
    if (target) target.economy = clamp(target.economy - 4);
    state.worldTension = clamp(state.worldTension + 2);
  }
  if (resolution.kind === "arms_embargo") {
    if (!state.un.armsEmbargoes.includes(resolution.targetId)) state.un.armsEmbargoes.push(resolution.targetId);
    if (target) target.military = clamp(target.military - 3);
    state.worldTension = clamp(state.worldTension + 1);
  }
  if (resolution.kind === "condemnation") {
    if (target) {
      target.approval = clamp(target.approval - 2);
      target.stability = clamp(target.stability - 1);
    }
    adjustRelation(state, resolution.sponsorId, resolution.targetId, -6);
  }
  if (resolution.kind === "ceasefire") {
    if (war) {
      war.intensity = Math.max(8, war.intensity - 22);
      if (war.intensity <= 28 || war.days >= 10) {
        concludeCeasefireWithTally(state, war);
        state.worldTension = clamp(state.worldTension - 6);
        pushNews(
          state,
          `UN ceasefire takes hold between ${nationName(state, war.attackerId)} and ${nationName(state, war.defenderId)}.`,
          "major",
        );
      }
    }
    if (standoff) standoff.intensity = Math.max(8, standoff.intensity - 18);
    state.worldTension = clamp(state.worldTension - 3);
  }
  if (resolution.kind === "peacekeeping") {
    state.un.peacekeeping.unshift({
      id: allocId(state, "pk"),
      targetId: resolution.targetId,
      warId: war?.id,
      standoffId: standoff?.id,
      daysLeft: 24,
    });
    if (war) war.intensity = Math.max(8, war.intensity - 10);
    if (standoff) standoff.intensity = Math.max(8, standoff.intensity - 12);
    state.worldTension = clamp(state.worldTension - 4);
  }
}

function settleResolution(state: GameState, resolution: UnResolution): void {
  if (resolution.status !== "open" || resolution.pendingPlayerVote) return;
  generalAssemblyTally(state, resolution);
  const tally = voteTally(resolution);
  const vetoes = resolution.votes.filter((vote) => vote.vote === "veto");
  if (vetoes.length > 0) {
    resolution.status = "vetoed";
    resolution.vetoedBy = vetoes.map((vote) => vote.nationId);
    for (const veto of vetoes) {
      bumpReputation(state, veto.nationId, -7);
      adjustRelation(state, veto.nationId, resolution.sponsorId, -8);
      recordDiplomaticAct(
        state,
        veto.nationId,
        resolution.targetId,
        "un_veto",
        `${nationName(state, veto.nationId)} vetoes ${resolution.title} in the Security Council.`,
      );
    }
    state.un.gaSentiment = clamp(state.un.gaSentiment + 4);
    pushNews(
      state,
      `Security Council veto: ${vetoes.map((vote) => nationName(state, vote.nationId)).join(", ")} blocks ${resolution.title}.`,
      "crisis",
    );
    return;
  }
  if (tally.for >= UNSC_PASS_VOTES) {
    resolution.status = "passed";
    applyPassedResolution(state, resolution);
    pushNews(state, `Security Council adopts ${resolution.title} (${tally.for}–${tally.against}–${tally.abstain}).`, "major");
    return;
  }
  resolution.status = "failed";
  pushNews(state, `Security Council rejects ${resolution.title} (${tally.for} for, ${UNSC_PASS_VOTES} needed).`, "major");
}

export function proposeUnResolution(
  state: GameState,
  sponsorId: string,
  kind: UnResolutionKind,
  targetId: string,
  warId?: string,
  standoffId?: string,
  playerSponsored = sponsorId === state.player.nationId,
): string | null {
  initUn(state);
  if (!state.nations[targetId]) return "Unknown target.";
  if (targetId === sponsorId) return "A government cannot table a resolution against itself.";
  if (
    state.un.resolutions.some(
      (item) => item.kind === kind && item.targetId === targetId && (item.status === "open" || item.daysLeft > -10),
    )
  ) {
    return "A matching resolution is already before the Council or was decided too recently.";
  }
  if (playerSponsored) {
    if (state.player.politicalCapital < UN_PROPOSE_COST) return "Insufficient political capital.";
    state.player.politicalCapital -= UN_PROPOSE_COST;
  }
  const war = relatedWar(state, targetId, warId);
  const standoff = relatedStandoff(state, targetId, standoffId);
  const resolution: UnResolution = {
    id: allocId(state, "un"),
    kind,
    sponsorId,
    targetId,
    relatedWarId: war?.id,
    relatedStandoffId: standoff?.id,
    title: resolutionTitle(kind, nationName(state, targetId)),
    body: `${nationName(state, sponsorId)} tables ${articleFor(RESOLUTION_LABEL[kind])} ${RESOLUTION_LABEL[kind].toLowerCase()} concerning ${nationName(state, targetId)}.`,
    status: "open",
    votes: [],
    pendingPlayerVote: false,
    gaFor: 0,
    gaAgainst: 0,
    gaAbstain: 0,
    lobbying: {},
    openedOn: { ...state.date },
    daysLeft: 6,
    vetoedBy: [],
  };
  if (isCouncilMember(state, sponsorId)) {
    resolution.votes.push({
      nationId: sponsorId,
      vote: "for",
      rationale: `${nationName(state, sponsorId)} sponsors the draft and votes for it.`,
      permanent: isPermanentMember(state, sponsorId),
    });
  }
  state.un.resolutions.unshift(resolution);
  recordDiplomaticAct(
    state,
    sponsorId,
    targetId,
    "un_propose",
    `${nationName(state, sponsorId)} tables ${resolution.title} at the United Nations.`,
  );
  pushNews(state, `${nationName(state, sponsorId)} tables ${resolution.title} at the Security Council.`, "major");
  collectAiVotes(state, resolution);
  generalAssemblyTally(state, resolution);
  if (resolution.votes.some((vote) => vote.vote === "veto")) {
    resolution.pendingPlayerVote = false;
    settleResolution(state, resolution);
  }
  return null;
}

export function voteUnResolution(state: GameState, resolutionId: string, vote: UnVoteChoice): string | null {
  initUn(state);
  const resolution = state.un.resolutions.find((item) => item.id === resolutionId);
  if (!resolution || resolution.status !== "open") return "That resolution is no longer open.";
  const playerId = state.player.nationId;
  if (!isCouncilMember(state, playerId)) return "Your government does not hold a Council seat.";
  if (vote === "veto" && !isPermanentMember(state, playerId)) return "Only permanent members can cast a veto.";
  resolution.votes = resolution.votes.filter((item) => item.nationId !== playerId);
  resolution.votes.push({
    nationId: playerId,
    vote,
    rationale:
      vote === "veto"
        ? `${nationName(state, playerId)} exercises the permanent-member veto.`
        : `${nationName(state, playerId)} votes ${vote} on ${resolution.title}.`,
    permanent: isPermanentMember(state, playerId),
  });
  resolution.pendingPlayerVote = false;
  state.pendingAutoPause = null;
  settleResolution(state, resolution);
  return null;
}

export function lobbyPermanentMember(state: GameState, resolutionId: string, p5Id: string): string | null {
  initUn(state);
  const resolution = state.un.resolutions.find((item) => item.id === resolutionId && item.status === "open");
  if (!resolution) return "No open resolution to lobby.";
  if (!isPermanentMember(state, p5Id)) return "Lobbying is directed at a permanent member.";
  if (p5Id === state.player.nationId) return "You cannot lobby your own government.";
  if (state.player.politicalCapital < UN_LOBBY_COST) return "Insufficient political capital.";
  state.player.politicalCapital -= UN_LOBBY_COST;
  resolution.lobbying[p5Id] = (resolution.lobbying[p5Id] ?? 0) + 1;
  adjustRelation(state, state.player.nationId, p5Id, 2);
  const existing = resolution.votes.find((vote) => vote.nationId === p5Id);
  if (existing && existing.vote !== "for") {
    const refreshed = decideCouncilVote(state, p5Id, resolution);
    existing.vote = refreshed.vote;
    existing.rationale = `${refreshed.rationale} Lobbying from ${nationName(state, state.player.nationId)} shifted the calculus.`;
  }
  recordDiplomaticAct(
    state,
    state.player.nationId,
    p5Id,
    "lobby",
    `${nationName(state, state.player.nationId)} lobbies ${nationName(state, p5Id)} on ${resolution.title}.`,
  );
  pushNews(
    state,
    `${nationName(state, state.player.nationId)} lobbies ${nationName(state, p5Id)} ahead of the Council vote.`,
    "info",
  );
  generalAssemblyTally(state, resolution);
  return null;
}

export function rallyGeneralAssembly(state: GameState, resolutionId: string): string | null {
  initUn(state);
  const resolution = state.un.resolutions.find((item) => item.id === resolutionId && item.status === "open");
  if (!resolution) return "No open resolution to rally around.";
  if (state.player.politicalCapital < UN_RALLY_COST) return "Insufficient political capital.";
  state.player.politicalCapital -= UN_RALLY_COST;
  state.un.gaSentiment = clamp(state.un.gaSentiment + 6);
  for (const electedId of state.un.electedIds) {
    const vote = resolution.votes.find((item) => item.nationId === electedId);
    if (!vote || vote.vote === "for") continue;
    if (getRelation(state, electedId, state.player.nationId) >= 10 || chance(state, 0.45)) {
      vote.vote = "for";
      vote.rationale = `${nationName(state, electedId)} swings to support after a General Assembly rally led by ${nationName(state, state.player.nationId)}.`;
    }
  }
  pushNews(
    state,
    `${nationName(state, state.player.nationId)} rallies General Assembly sentiment behind ${resolution.title}.`,
    "major",
  );
  generalAssemblyTally(state, resolution);
  return null;
}

function maybeAiPropose(state: GameState): void {
  if (state.dayIndex - state.un.lastAiProposalDay < 7) return;
  if (state.un.resolutions.filter((item) => item.status === "open").length >= 3) return;
  const war = state.wars.find((item) => item.active);
  const standoff = state.standoffs.find((item) => item.active && item.intensity >= 50);
  if (!war && !standoff) return;
  const sponsor = councilMembers(state).find((id) => {
    if (id === state.player.nationId) return false;
    const profile = legalProfileFor(state, id);
    return profile.prefersMultilateral || profile.doctrine === "neutrality_humanitarian";
  });
  if (!sponsor) return;
  const targetId = war ? war.attackerId : standoff!.aggressorId;
  if (targetId === sponsor) return;
  const kind: UnResolutionKind = war ? (war.intensity >= 55 ? "ceasefire" : "peacekeeping") : "condemnation";
  const error = proposeUnResolution(state, sponsor, kind, targetId, war?.id, standoff?.id, false);
  if (!error) state.un.lastAiProposalDay = state.dayIndex;
}

export function tickUn(state: GameState): void {
  initUn(state);
  for (const resolution of state.un.resolutions) {
    if (resolution.status !== "open") continue;
    resolution.daysLeft -= 1;
    if (resolution.pendingPlayerVote && resolution.daysLeft <= 0) {
      resolution.votes.push({
        nationId: state.player.nationId,
        vote: "abstain",
        rationale: `${nationName(state, state.player.nationId)} abstains after the voting window closed.`,
        permanent: isPermanentMember(state, state.player.nationId),
      });
      resolution.pendingPlayerVote = false;
    }
    if (resolution.daysLeft <= 0) settleResolution(state, resolution);
  }
  state.un.resolutions = state.un.resolutions.filter((item) => item.status === "open" || item.daysLeft > -18).slice(0, 16);

  for (const mission of state.un.peacekeeping) {
    mission.daysLeft -= 1;
    const war = mission.warId ? state.wars.find((item) => item.id === mission.warId && item.active) : relatedWar(state, mission.targetId);
    const standoff = mission.standoffId
      ? state.standoffs.find((item) => item.id === mission.standoffId && item.active)
      : relatedStandoff(state, mission.targetId);
    if (war) war.intensity = Math.max(8, war.intensity - 0.85);
    if (standoff) standoff.intensity = Math.max(8, standoff.intensity - 0.7);
  }
  state.un.peacekeeping = state.un.peacekeeping.filter((mission) => mission.daysLeft > 0);

  for (const targetId of state.un.unSanctions) {
    const target = state.nations[targetId];
    if (target) target.economy = clamp(target.economy - 0.08);
  }
  for (const targetId of state.un.armsEmbargoes) {
    const target = state.nations[targetId];
    if (target) target.military = clamp(target.military - 0.06);
  }

  maybeAiPropose(state);
  if (state.un.resolutions.some((item) => item.status === "open" && item.pendingPlayerVote)) {
    state.pendingAutoPause = state.pendingAutoPause ?? "Security Council vote";
  }
}

export function activeUnModifiers(state: GameState, nationId: string): string[] {
  initUn(state);
  const notes: string[] = [];
  if (state.un.unSanctions.includes(nationId)) notes.push("UN sanctions in force");
  if (state.un.armsEmbargoes.includes(nationId)) notes.push("UN arms embargo");
  const mission = state.un.peacekeeping.find((item) => item.targetId === nationId || relatedWar(state, nationId)?.id === item.warId);
  if (mission) notes.push(`UN peacekeepers (${mission.daysLeft}d)`);
  const open = state.un.resolutions.find((item) => item.status === "open" && item.targetId === nationId);
  if (open) notes.push(`Open UNSC draft: ${RESOLUTION_LABEL[open.kind]}`);
  return notes;
}

export function openResolutions(state: GameState): UnResolution[] {
  return (state.un?.resolutions ?? []).filter((item) => item.status === "open");
}
