export type Era = "coldwar" | "modern";
export type Speed = 1 | 2 | 3 | 4 | 5;
export type MapMode = "political" | "crises" | "intel" | "relations" | "occupation";
export type UnitType = "ground" | "naval" | "air" | "nuclear";
export type AgencyRole =
  | "foreign_intel"
  | "domestic_intel"
  | "signals"
  | "civil"
  | "military"
  | "finance"
  | "diplomacy"
  | "police";

export type PlayableId = "usa" | "gbr" | "rus" | "can" | "chn" | "deu";

export type Ideology =
  | "liberal_democracy"
  | "authoritarian_republic"
  | "nationalist_autocracy"
  | "communist_state"
  | "military_junta";

export type CommandMenuKind = "executive_order" | "dictator_decree";

export type CabinetPost = "defense" | "intelligence" | "interior" | "finance";

export type DecreeCategory =
  | "military"
  | "emergency"
  | "diplomatic"
  | "domestic"
  | "martial"
  | "media"
  | "purge"
  | "elections";

export type HotlineChoice = "reassure" | "demand" | "raise_alert" | "threaten" | "offer_talks" | "stand_firm";
export type HotlineProposalKind =
  | "mutual_stand_down"
  | "pull_back_formations"
  | "ceasefire"
  | "remove_forward_assets"
  | "verification"
  | "red_line"
  | "lift_sanctions"
  | "demilitarize_frontier";
export type HotlineSpeaker = "player" | "rival" | "system";
export type HotlineDecision = "accept" | "reject" | "counter";
export type PuppetAction = "call_to_arms" | "extract_tribute" | "tighten_control" | "invest_loyalty" | "release";
export type DefconLevel = 1 | 2 | 3 | 4 | 5;

export type UnResolutionKind =
  | "sanctions_package"
  | "ceasefire"
  | "peacekeeping"
  | "arms_embargo"
  | "condemnation";

export type UnVoteChoice = "for" | "against" | "abstain" | "veto";

export type LegalDoctrine =
  | "constitutional_war_powers"
  | "neutrality_humanitarian"
  | "interventionist"
  | "autocratic_decree"
  | "collective_defense";

export type DiplomaticResponseKind =
  | "sanction"
  | "condemn"
  | "protest"
  | "mediate"
  | "aid"
  | "escalate"
  | "un_propose"
  | "un_veto"
  | "lobby"
  | "embargo";

export interface GameDate {
  year: number;
  month: number;
  day: number;
}

export interface AgencyDef {
  id: string;
  name: string;
  short: string;
  role: AgencyRole;
}

export interface NationDef {
  id: string;
  iso: string[];
  name: string;
  short: string;
  playable: boolean;
  region: string;
  capital: string;
  lon: number;
  lat: number;
  government: string;
  bloc: string;
  nuclear: boolean;
  major: boolean;
  agencies: AgencyDef[];
  start: {
    stability: number;
    economy: number;
    approval: number;
    treasury: number;
    military: number;
    legislativeSupport: number;
    institutionalIndependence: number;
    civilLiberties: number;
  };
}

export type PolicyArea = "healthcare" | "borders" | "education" | "energy" | "labor";
export type PolicyChoice = 0 | 1 | 2;
export interface Reform { area: PolicyArea; choice: PolicyChoice }

export interface NationState {
  policies: Record<PolicyArea, PolicyChoice>;
  id: string;
  stability: number;
  economy: number;
  approval: number;
  treasury: number;
  military: number;
  warExhaustion: number;
  legislativeSupport: number;
  institutionalIndependence: number;
  civilLiberties: number;
  nuclearReady: number;
  intention: string;
}

export interface Budget {
  defense: number;
  intelligence: number;
  social: number;
  infrastructure: number;
  diplomacy: number;
}

export interface RemovalProcess {
  kind: "impeachment" | "no_confidence" | "party_ouster";
  label: string;
  daysLeft: number;
  startedOn: GameDate;
}

export interface PlayerState {
  pressure?: number;
  nationId: string;
  politicalCapital: number;
  budget: Budget;
  taxRate: number;
  defcon: 1 | 2 | 3 | 4 | 5;
  authoritarian: number;
  electionsSuspended: boolean;
  pressControl: number;
  judiciary: number;
  parliament: number;
  removal: RemovalProcess | null;
  nextElection: GameDate;
  termYears: number;
  crisesResolved: number;
  decisionsTaken: number;
  warsWon: number;
  cooldowns: Record<string, number>;
  lastCrisisDay: number;
  cabinet: CabinetMember[];
  focus: FocusProgress;
  ideologyTransition: IdeologyTransition | null;
  coupRisk: number;
  lastHotlineDay: number;
  hotlineSettlements: number;
  lastHotlineKinds: HotlineProposalKind[];
}

export interface CabinetMember {
  id: string;
  post: CabinetPost;
  title: string;
  competence: number;
  loyalty: number;
}

export interface FocusProgress {
  activeFocusId: string | null;
  daysRemaining: number;
  completed: string[];
}

export interface IdeologyTransition {
  from: Ideology;
  target: Ideology;
  daysLeft: number;
  startedOn: GameDate;
}

export interface DecreeDef {
  id: string;
  menu: CommandMenuKind;
  title: string;
  detail: string;
  category: DecreeCategory;
  cooldownDays: number;
  capitalCost: number;
  treasuryCost?: number;
  requiresTarget?: boolean;
}

export interface FocusNode {
  id: string;
  title: string;
  detail: string;
  weeks: number;
  branch: string;
  prerequisites: string[];
  exclusiveWith?: string[];
  effects: StatEffects;
  ideologyTarget?: Ideology;
}

export interface HotlineDelta {
  label: string;
  value: string;
}

export interface HotlineLine {
  id: string;
  speaker: HotlineSpeaker;
  text: string;
  deltas: HotlineDelta[];
}

export interface HotlineProposal {
  id: string;
  kind: HotlineProposalKind;
  fromId: string;
  toId: string;
  label: string;
  detail: string;
  terms: string[];
}

export interface HotlineDuel {
  id: string;
  counterpartId: string;
  openedOn: GameDate;
  daysLeft: number;
  stage: number;
  playerDefcon: DefconLevel;
  rivalDefcon: DefconLevel;
  lastExchange: string;
  initiatedBy: "player" | "rival";
  transcript: HotlineLine[];
  pendingProposal: HotlineProposal | null;
  awaitingPlayer: boolean;
  pickingCounter: boolean;
  settled: boolean;
}

export interface PuppetRecord {
  nationId: string;
  overlordId: string;
  loyalty: number;
  autonomy: number;
  tributeRate: number;
  installedOnDay: number;
  lastActionDay: number;
  independencePressure: number;
}

export interface StatEffects {
  approval?: number;
  stability?: number;
  economy?: number;
  treasury?: number;
  military?: number;
  warExhaustion?: number;
  legislativeSupport?: number;
  institutionalIndependence?: number;
  civilLiberties?: number;
  worldTension?: number;
  politicalCapital?: number;
  authoritarian?: number;
  pressControl?: number;
  judiciary?: number;
  parliament?: number;
  relationTarget?: string;
  relationDelta?: number;
  suspendElections?: boolean;
}

export interface CrisisOption {
  id: string;
  label: string;
  detail: string;
  agencyId?: string;
  effects: StatEffects;
  treasuryCost?: number;
  capitalCost?: number;
  warTargetId?: string;
  strikeTargetId?: string;
  strikeKind?: "air" | "missile";
}

export type Relief = "clinic"|"shelter"|"transport";
export interface Crisis {
  region?: string;
  civilian?: boolean;
  id: string;
  templateId: string;
  nationId: string;
  title: string;
  body: string;
  severity: 1 | 2 | 3 | 4 | 5;
  scope: "domestic" | "international";
  daysLeft: number;
  options: CrisisOption[];
  resolved: boolean;
  playerFacing: boolean;
  counterpartId?: string;
}

export interface MilitaryUnit {
  cohesion?: number;
  // locationId is the assigned station. A moving unit contributes at neither endpoint.
  transit?: { from: string; days: number; left: number };
  engagedIn?: string;
  id: string;
  ownerId: string;
  type: UnitType;
  name: string;
  strength: number;
  locationId: string;
  homeId: string;
}

export interface SpyNetwork {
  id: string;
  ownerId: string;
  targetId: string;
  agencyId: string;
  coverage: number;
}

export type WarJustification = "defensive" | "casus_belli" | "false_flag" | "unprovoked";
export type PeaceTermKind = "annex" | "puppet" | "demilitarize" | "reparations" | "white_peace";
export type PeaceTrigger = "negotiated" | "capitulation" | "player_open";
export type PeaceOutcome = "victory" | "treaty" | "ceasefire" | "defeat";
export type TerritoryKind = "core" | "frontier";
export type SovereigntyStatus = "sovereign" | "annexed" | "occupied" | "puppet" | "demilitarized";
export type RebellionResponse = "garrison" | "reconstruction" | "concession";

export type Posture = "hold" | "advance" | "surge" | "regroup";

export interface War {
  posture?: Posture;
  airliftUntil?: number;
  battle?: { location: string; attack: number; defense: number; attackers: number; defenders: number; day: number }[];
  trace?: number[];
  // Signed battle progress. Positive means the attacker has advanced.
  requestSent?: boolean;
  expeditionary?: string[];
  front?: number;
  advance?: number;
  id: string;
  attackerId: string;
  defenderId: string;
  theaterId: string;
  intensity: number;
  days: number;
  active: boolean;
  justification: WarJustification;
  playerInitiated: boolean;
  militaryCasualties: number;
  civilianCasualties: number;
  playerMilitaryCasualties: number;
  playerCivilianCasualties: number;
  playerCombatDays: number;
  truceUntilDay: number;
  attackerAllies: string[];
  defenderAllies: string[];
}

export interface TerritoryDef {
  id: string;
  nationId: string;
  name: string;
  kind: TerritoryKind;
}

export interface SovereigntyRecord {
  nationId: string;
  ownerId: string;
  status: SovereigntyStatus;
  overlordId: string | null;
}

export interface Occupation {
  id: string;
  territoryId: string;
  nationId: string;
  occupierId: string;
  popularity: number;
  resistance: number;
  garrison: number;
  reconstruction: number;
  autonomy: number;
  annexedOnDay: number;
}

export interface Rebellion {
  id: string;
  occupationId: string;
  territoryId: string;
  nationId: string;
  intensity: number;
  days: number;
  active: boolean;
}

export interface Standoff {
  cause?: string;
  id: string;
  aggressorId: string;
  targetId: string;
  intensity: number;
  days: number;
  active: boolean;
}

export interface PeaceDemand {
  id: string;
  kind: PeaceTermKind;
  territoryId?: string;
  cost: number;
  label: string;
  detail: string;
}

export interface PeaceConference {
  warId: string;
  winnerId: string;
  loserId: string;
  warScore: number;
  remainingScore: number;
  trigger: PeaceTrigger;
  selectedDemandIds: string[];
  availableDemands: PeaceDemand[];
}

export interface PostWarTallyLine {
  id: string;
  label: string;
  detail: string;
  approvalDelta: number;
  stabilityDelta: number;
}

export interface PostWarTally {
  warId: string;
  outcome: PeaceOutcome;
  justification: WarJustification;
  durationDays: number;
  militaryCasualties: number;
  civilianCasualties: number;
  warExhaustion: number;
  territoriesGained: string[];
  territoriesLost: string[];
  lines: PostWarTallyLine[];
  approvalBefore: number;
  approvalAfter: number;
  stabilityBefore: number;
  stabilityAfter: number;
  netApproval: number;
  netStability: number;
}

export interface DiplomaticPact {
  a: string;
  b: string;
  kind: "alliance" | "non_aggression";
}

export interface NewsItem {
  id: string;
  date: GameDate;
  headline: string;
  tone: "info" | "major" | "crisis";
  channel: "alert" | "world";
}

export interface GameOver {
  kind: "removed" | "election" | "collapse" | "nuclear" | "coup";
  title: string;
  summary: string[];
}

export interface AutoPauseFlags {
  diplomacy?: boolean;
  bills: boolean;
  crises: boolean;
  wars: boolean;
  elections: boolean;
}

export type BaseKind = "air" | "naval" | "missile_radar";
export type FundingTier = 1 | 2 | 3 | 4 | 5;
export type ForceInvestment = "readiness" | "recruitment" | "airDefense" | "modernization";
export type TechId =
  | "icbm_slbm_guidance"
  | "supersonic_aviation"
  | "sam_radar_defense"
  | "nuclear_submarines"
  | "recon_sigint"
  | "mechanized_armor"
  | "nuclear_weapons_program"
  | "hypersonic_missiles"
  | "stealth_aviation"
  | "integrated_abm"
  | "cyber_ew"
  | "drones_isr"
  | "nuclear_triad";
export type FalseFlagIncident = "border_clash" | "embassy_attack" | "maritime_incident" | "infrastructure_blast";
export type CyberOp = "degrade_radar" | "degrade_grid";
export type ColdWarTechOp = "sigint_wiretap" | "radar_jamming" | "sabotage";
export type TechnicalOp = CyberOp | ColdWarTechOp;
export type EmbargoCommodity = "energy" | "semiconductor" | "grain";
export type EconomicMove = "sanctions_package" | "embargo_energy" | "embargo_semiconductor" | "embargo_grain";

export interface MilitaryBase {
  awaitingGround?: boolean;
  id: string;
  ownerId: string;
  hostId: string;
  kind: BaseKind;
  name: string;
  readiness: number;
  operational: boolean;
}

export interface ForcePosture {
  fundingTier: FundingTier;
  readinessSpend: number;
  recruitmentSpend: number;
  airDefenseSpend: number;
  modernizationSpend: number;
  readiness: number;
  recruitmentCapacity: number;
  airDefense: number;
}

export interface NationTechState {
  progress: Partial<Record<TechId, number>>;
  unlocked: TechId[];
  focus: TechId | null;
  funding: number;
}

export interface CasusBelli {
  againstId: string;
  attributedId: string;
  daysLeft: number;
  incident: FalseFlagIncident;
}

export interface CyberWindow {
  id: string;
  attackerId: string;
  targetId: string;
  op: TechnicalOp;
  daysLeft: number;
}

export interface Embargo {
  fromId: string;
  targetId: string;
  commodity: EmbargoCommodity;
}

export interface ProxyFunding {
  warId: string;
  sideId: string;
  dailyCost: number;
}

export interface FalseFlagRecord {
  id: string;
  attributedId: string;
  incident: FalseFlagIncident;
  exposed: boolean;
  dayIndex: number;
}

export interface BlackOpsState {
  casusBelli: CasusBelli | null;
  cyber: CyberWindow[];
  embargoes: Embargo[];
  proxies: ProxyFunding[];
  falseFlags: FalseFlagRecord[];
}

export type StrikeKind = "air" | "missile" | "nuclear";
export type AirMission = "tactical_airstrike" | "strategic_bomber" | "air_superiority" | "sead";
export type MissileClass = "cruise" | "theater_ballistic";
export type NuclearClass = "tactical" | "icbm";
export type StrikeVariant = AirMission | MissileClass | NuclearClass;
export type StrikeTargetClass = "bases" | "air_defense" | "infrastructure" | "frontline";
export type LaunchPhase =
  | "configure"
  | "confirm"
  | "defcon_check"
  | "two_key"
  | "target_confirm"
  | "abort_window"
  | "committed"
  | "aborted";

export interface LaunchSequence {
  response?: { crisisId: string; optionId: string };
  phase: LaunchPhase;
  kind: StrikeKind;
  variant: StrikeVariant;
  targetId: string;
  targetClass: StrikeTargetClass;
  salvo: number;
  keyA: string;
  keyB: string;
  keysAccepted: boolean;
  targetConfirmed: boolean;
  abortWindowOpen: boolean;
  retaliation: boolean;
}

export interface BattleDamage {
  intercepted: boolean;
  military: number;
  economy: number;
  stability: number;
  summary: string;
}

export interface StrikeFlight {
  justification?:WarJustification;
  arrivalDay?: number;
  id: string;
  attackerId: string;
  targetId: string;
  kind: StrikeKind;
  variant: StrikeVariant;
  targetClass: StrikeTargetClass;
  salvo: number;
  progress: number;
  durationDays: number;
  status: "inbound" | "intercepted" | "impacted";
  retaliation: boolean;
  bda: BattleDamage | null;
}

export interface UnCouncilVote {
  nationId: string;
  vote: UnVoteChoice;
  rationale: string;
  permanent: boolean;
}

export interface UnResolution {
  id: string;
  kind: UnResolutionKind;
  sponsorId: string;
  targetId: string;
  relatedWarId?: string;
  relatedStandoffId?: string;
  title: string;
  body: string;
  status: "open" | "passed" | "failed" | "vetoed";
  votes: UnCouncilVote[];
  pendingPlayerVote: boolean;
  gaFor: number;
  gaAgainst: number;
  gaAbstain: number;
  lobbying: Record<string, number>;
  openedOn: GameDate;
  daysLeft: number;
  vetoedBy: string[];
}

export interface UnPeacekeepingMission {
  id: string;
  targetId: string;
  warId?: string;
  standoffId?: string;
  daysLeft: number;
}

export interface UnCouncilState {
  chinaSeatId: string;
  permanentIds: string[];
  electedIds: string[];
  resolutions: UnResolution[];
  peacekeeping: UnPeacekeepingMission[];
  unSanctions: string[];
  armsEmbargoes: string[];
  reputation: Record<string, number>;
  gaSentiment: number;
  lastAiProposalDay: number;
}

export interface DiplomaticAct {
  id: string;
  date: GameDate;
  actorId: string;
  targetId: string;
  kind: DiplomaticResponseKind;
  summary: string;
  doctrine: LegalDoctrine;
}

export interface Bill {
  senate?: number;
  stance?: "support" | "oppose";
  inspiration?: string;
  theme?: string;
  reform?: Reform;
  id: string;
  chamber: string;
  council: boolean;
  title: string;
  summary: string;
  support: number;
  deadline: number;
  sign: StatEffects;
  veto: StatEffects;
}

export type RequestKind = "war" | "debt" | "equipment" | "relief" | "trade" | "summit" | "border" | "exchange" | "mediation" | "energy";
export type Reply = "accept" | "limited" | "decline";
export interface DiplomaticRequest {
  id: string;
  kind: RequestKind;
  from: string;
  due: number;
  amount: number;
  warId?: string;
  against?: string;
  standoffId?: string;
}
export type InquiryAction = "commission" | "intelligence" | "local" | "extend" | "publish" | "sanction" | "quiet";
export interface LeadershipCase {
  id: string;
  victim: string;
  fatal: boolean;
  opened: number;
  due: number;
  sponsor: string | null;
  route?: "commission" | "intelligence" | "local";
  phase: "briefing" | "investigating" | "report";
  extended: boolean;
  finding?: "foreign" | "domestic" | "inconclusive";
}

export type Pledge = "approval" | "stability" | "treasury" | "tension";
export type Facility = "grid" | "civil" | "arms" | "garrison";
export type Project = { site: number; kind: Facility; remaining: number; cost: number };
export interface Industry {
  sites: (Facility | null)[];
  queue: Project[];
  supplies: number;
  priority: "civil" | "arms";
  overtimeUntil: number;
}
export interface Exposure {
  id: string;
  actor: string;
  target: string;
  activity: string;
  day: number;
  critics: string[];
  sanctions: string[];
  response?: "recall" | "deny" | "condemn" | "mediate";
}
export type Grounds = "security" | "incident" | "assistance" | "pretext";
export interface Mandate { basis: Grounds; lobby: boolean }
export interface Division {
  day:number; target:string; reason:string; chamber:string; house?:number; senate?:number; passed:boolean;
}
export interface Dispatch {
  id:string; story:number; phase:"opening"|"consequence"|"world"; country:string; due:number;
  choice?:number; setback?:boolean; fallout?:string;
}
export interface Chronicle {
  argentinaDrawn?:boolean;
  argentinaOutcome?:"arrest"|"tribunal"|"restored"|"failed"|"ended";
  next:number; abroad:number; seen:number[]; active?:Dispatch; follow?:Dispatch;
  history:string[]; intel:number; votes:Division[];
  incidents:Record<string,{reason:string;until:number}>;
  plot?:{target:string;due:number;phase:"ordered"|"inquiry";fatal?:boolean};
  lastReport?:string;
}
export interface GameState {
  chronicle:Chronicle;
  industry: Industry;
  exposures: Exposure[];
  polling?: { day: number; value: number }[];
  pledge?: { goal: Pledge; target: number; due: number };
  lastPledge?: string;
  coverage?: { day: number; subject: string; domestic: string; world: string }[];
  leadership: {
    nextCheck: number;
    active: LeadershipCase | null;
    successors: Record<string, number>;
    history: string[];
  };
  foreignOffice: {
    nextDay: number;
    pending: DiplomaticRequest | null;
    recent: RequestKind[];
    loans: { borrower: string; lender: string; due: number; amount: number }[];
    record: string[];
  };
  legislature: {
    nextDay: number;
    proposal?: Bill;
    pending: Bill | null;
    history: { title: string; day: number; decision: "signed" | "vetoed" | "lapsed" | "failed"; vote?: string }[];
  };
  recentCrises: Record<string, string[]>;
  version: 1;
  seed: number;
  rngState: number;
  era: Era;
  date: GameDate;
  dayIndex: number;
  paused: boolean;
  speed: Speed;
  autoPause: AutoPauseFlags;
  worldTension: number;
  extremeTensionDays: number;
  player: PlayerState;
  nations: Record<string, NationState>;
  relations: Record<string, Record<string, number>>;
  crises: Crisis[];
  wars: War[];
  standoffs: Standoff[];
  pacts: DiplomaticPact[];
  units: MilitaryUnit[];
  networks: SpyNetwork[];
  news: NewsItem[];
  sanctions: Record<string, string[]>;
  strikes: StrikeFlight[];
  launch: LaunchSequence | null;
  retaliationPending: { attackerId: string; strikeId: string } | null;
  gameOver: GameOver | null;
  pendingAutoPause: string | null;
  nextId: number;
  sovereignty: Record<string, SovereigntyRecord>;
  territoryOwners: Record<string, string>;
  occupations: Occupation[];
  rebellions: Rebellion[];
  peaceConference: PeaceConference | null;
  postWarTally: PostWarTally | null;
  recentCovert: Record<string, number>;
  bases: MilitaryBase[];
  force: ForcePosture;
  tech: Record<string, NationTechState>;
  blackOps: BlackOpsState;
  ideologies: Record<string, Ideology>;
  frozenAlliances: Record<string, string[]>;
  hotline: HotlineDuel | null;
  un: UnCouncilState;
  diplomaticActs: DiplomaticAct[];
  aiResponseCooldowns: Record<string, number>;
  puppets: Record<string, PuppetRecord>;
  nationDefcon: Record<string, DefconLevel>;
}

export type GameAction = (
  | {type:"choose_story"; id:string; choice:number}
  | {type:"leadership_plot"; targetId:string}
  | {type:"withdraw_plot"}
  | { type:"construct"; site:number; kind:Facility }
  | { type:"project"; site:number; order:"cancel"|"first"|"convert"|"remove" }
  | { type:"industrial_order"; order:"civil"|"arms"|"overtime" }
  | { type:"battle_order"; warId:string; order:Posture|"airlift" }
  | { type:"respond_exposure"; id:string; response: NonNullable<Exposure["response"]> }
  | { type: "propose_policy"; reform: Reform }
  | { type: "pledge"; goal: Pledge }
  | { type: "consult" }
  | { type: "lobby_bill"; id: string; stance: "support" | "oppose" }
  | { type: "decide_bill"; id: string; decision: "signed" | "vetoed" }
  | { type: "revise_launch" }
  | { type: "resolve_crisis"; crisisId: string; optionId: string; relief?: Relief }
  | { type: "enact_decision"; decisionId: string }
  | { type: "set_budget"; budget: Budget }
  | { type: "set_tax"; taxRate: number }
  | { type: "reply"; id: string; reply: Reply }
  | { type: "ask_support"; targetId: string; kind: "loan" | "equipment" | "war"; warId?: string }
  | { type: "inquiry"; id: string; decision: InquiryAction }
  | { type: "mandate"; plan: "continuity" | "executive" | "oversight" }
  | { type: "order_group"; unitIds: string[]; locationId: string }
  | { type: "deploy_unit"; unitId: string; locationId: string }
  | { type: "recall_unit"; unitId: string }
  | { type: "recruit_unit"; unitType: UnitType }
  | { type: "set_defcon"; defcon: 1 | 2 | 3 | 4 | 5 }
  | { type: "assign_network"; targetId: string; agencyId: string }
  | { type: "covert_op"; targetId: string; op: CovertOp }
  | { type: "diplomacy"; targetId: string; move: DiplomacyMove }
  | { type: "declare_war"; targetId: string }
  | { type: "intervene_war"; warId: string; side: "attacker" | "defender" }
  | { type: "intervene_standoff"; standoffId: string; side: "aggressor" | "target" }
  | { type: "ceasefire"; warId: string }
  | { type: "power"; move: PowerMove }
  | { type: "clear_autopause" }
  | { type: "begin_launch"; targetId: string; retaliation?: boolean }
  | {
      type: "set_launch_draft";
      kind: StrikeKind;
      variant: StrikeVariant;
      targetId: string;
      targetClass: StrikeTargetClass;
      salvo: number;
    }
  | { type: "advance_launch" }
  | { type: "launch_raise_readiness" }
  | { type: "submit_launch_keys"; keyA: string; keyB: string }
  | { type: "confirm_launch_target" }
  | { type: "close_abort_window" }
  | { type: "commit_launch" }
  | { type: "abort_launch" }
  | { type: "decline_retaliation" }
  | { type: "negotiate_peace"; warId: string }
  | { type: "deescalate_war"; warId: string }
  | { type: "domestic_war_response"; warId: string }
  | { type: "open_peace_conference"; warId: string }
  | { type: "toggle_peace_demand"; demandId: string }
  | { type: "toggle_peace_district"; territoryId: string }
  | { type: "confirm_peace_conference" }
  | { type: "close_peace_conference" }
  | { type: "dismiss_post_war_tally" }
  | { type: "respond_rebellion"; rebellionId: string; response: RebellionResponse }
  | { type: "build_base"; hostId: string; kind: BaseKind }
  | { type: "close_base"; baseId: string }
  | { type: "set_funding_tier"; tier: FundingTier }
  | { type: "set_force_investment"; field: ForceInvestment; value: number }
  | { type: "set_tech_focus"; techId: TechId }
  | { type: "set_tech_funding"; value: number }
  | { type: "steal_blueprints"; targetId: string; techId?: TechId }
  | { type: "plan_false_flag"; attributedId: string; incident: FalseFlagIncident }
  | { type: "cyber_op"; targetId: string; op: TechnicalOp }
  | { type: "economic_warfare"; targetId: string; move: EconomicMove }
  | { type: "lift_embargo"; targetId: string; commodity: EmbargoCommodity }
  | { type: "fund_proxy"; warId: string; sideId: string }
  | { type: "halt_proxy"; warId: string }
  | { type: "issue_decree"; decreeId: string; targetId?: string }
  | { type: "begin_ideology_transition"; ideology: Ideology }
  | { type: "cancel_ideology_transition" }
  | { type: "reshuffle_cabinet"; post: CabinetPost }
  | { type: "start_focus"; focusId: string }
  | { type: "cancel_focus" }
  | { type: "hotline_choice"; choice: HotlineChoice }
  | { type: "open_hotline"; counterpartId?: string }
  | { type: "hotline_propose"; kind: HotlineProposalKind }
  | { type: "hotline_respond"; decision: HotlineDecision }
  | { type: "close_hotline" }
  | { type: "puppet_action"; targetId: string; action: PuppetAction; warId?: string }
  | {
      type: "propose_un_resolution";
      kind: UnResolutionKind;
      targetId: string;
      warId?: string;
      standoffId?: string;
    }
  | { type: "vote_un_resolution"; resolutionId: string; vote: UnVoteChoice }
  | { type: "lobby_un"; resolutionId: string; p5Id: string }
  | { type: "rally_un_assembly"; resolutionId: string }
) & { mandate?:Mandate };

export type CovertOp = "steal_intel" | "sabotage" | "influence" | "counterintel";
export type DiplomacyMove =
  | "improve"
  | "sanction"
  | "lift_sanction"
  | "alliance"
  | "break_alliance"
  | "ultimatum"
  | "insult"
  | "condemn"
  | "praise"
  | "non_aggression"
  | "break_non_aggression";
export type PowerMove =
  | "emergency_decree"
  | "weaken_courts"
  | "weaken_parliament"
  | "state_media"
  | "suspend_elections"
  | "restore_elections"
  | "consolidate_regime";

export interface DecisionDef {
  id: string;
  title: string;
  detail: string;
  category: "domestic" | "foreign" | "institution";
  cooldownDays: number;
  capitalCost: number;
  treasuryCost?: number;
  effects: StatEffects;
  available?: (state: GameState) => boolean;
}
