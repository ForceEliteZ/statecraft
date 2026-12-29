import { chooseStory } from "./stories";
import { orderPlot, withdrawPlot } from "./plots";
import { decideWar, warIntent } from "./warPowers";
import { industryAction } from "./industry";
import { battleOrder } from "./fronts";
import { respondExposure } from "./exposure";
import { makePledge } from "./pledges";
import { easePressure } from "./institutions";
import { decideBill, lobbyBill, proposePolicy } from "./legislation";
import { buildBase, closeBase } from "./bases";
import {
  fundProxy,
  haltProxy,
  liftEmbargo,
  planFalseFlag,
  runCyberOp,
  runEconomicWarfare,
} from "./black-ops";
import { interveneInStandoff, interveneInWar } from "./conflicts";
import { decisionById } from "./data/decisions";
import { resolveCrisis } from "./crises";
import { runDiplomacy } from "./diplomacy";
import { assignNetwork, runCovertOp } from "./intel";
import { setForceInvestment, setFundingTier } from "./modernization";
import { setTechFocus, setTechFunding, stealBlueprints } from "./tech-espionage";
import {
  declareWar,
  deescalateWar,
  deployUnit,
  domesticWarResponse,
  negotiatePeace,
  proposeCeasefire,
  recallUnit,
  recruitUnit,
  setDefcon,
} from "./military";
import { respondToRebellion } from "./occupation";
import {
  closePeaceConference,
  concludeCeasefireWithTally,
  confirmPeaceConference,
  dismissPostWarTally,
  openPeaceConference,
  togglePeaceDemand,
  togglePeaceDistrict,
} from "./peace-conference";
import {
  abortLaunch,
  reviseLaunch,
  advanceLaunch,
  beginLaunch,
  closeAbortWindow,
  commitLaunch,
  confirmLaunchTarget,
  declineRetaliation,
  raiseLaunchReadiness,
  setLaunchDraft,
  submitLaunchKeys,
} from "./strikes";
import { reshuffleCabinet } from "./cabinet";
import { issueDecree } from "./decrees";
import { cancelFocus, startFocus } from "./focus-trees";
import { closeHotlineChannel, openHotline, proposeHotline, resolveHotline, respondHotline } from "./hotline";
import { applyPuppetAction } from "./puppets";
import { beginIdeologyTransition, cancelIdeologyTransition } from "./ideology";
import { handleInquiry } from "./leadership";
import { answerRequest, askSupport } from "./foreignOffice";
import { applyMandate, applyPowerMove } from "./politics";
import { applyEffects, cloneState, pushNews } from "./state";
import { lobbyPermanentMember, proposeUnResolution, rallyGeneralAssembly, voteUnResolution } from "./un";
import type { Budget, GameAction, GameState } from "./types";

function budgetTotal(budget: Budget): number {
  return budget.defense + budget.intelligence + budget.social + budget.infrastructure + budget.diplomacy;
}

export function applyAction(state: GameState, action: GameAction): { state: GameState; error: string | null } {
  if (state.gameOver && action.type !== "clear_autopause") {
    return { state, error: "The campaign has ended." };
  }
  const next = cloneState(state);
  let error: string | null = null;

  switch (action.type) {
    case "leadership_plot":
      error = orderPlot(next,action.targetId);
      break;
    case "withdraw_plot":
      error = withdrawPlot(next);
      break;
    case "choose_story":
      error = chooseStory(next,action.id,action.choice);
      break;
    case "construct":
    case "project":
    case "industrial_order":
      error = industryAction(next,action);
      break;
    case "battle_order":
      error = battleOrder(next,action.warId,action.order);
      break;
    case "respond_exposure":
      error = respondExposure(next,action.id,action.response);
      break;
    case "propose_policy":
      error = proposePolicy(next, action.reform);
      break;
    case "pledge":
      error = makePledge(next, action.goal);
      break;
    case "consult":
      error = easePressure(next);
      break;
    case "lobby_bill":
      error = lobbyBill(next, action.id, action.stance);
      break;
    case "decide_bill":
      error = decideBill(next, action.id, action.decision);
      break;
    case "revise_launch":
      error = reviseLaunch(next);
      break;
    case "resolve_crisis":
      error = resolveCrisis(next, action.crisisId, action.optionId, action.relief);
      break;
    case "enact_decision": {
      const decision = decisionById(next, action.decisionId);
      if (!decision) {
        error = "Unknown decision.";
        break;
      }
      if ((next.player.cooldowns[decision.id] ?? 0) > 0) {
        error = "Decision is on cooldown.";
        break;
      }
      if (next.player.politicalCapital < decision.capitalCost) {
        error = "Insufficient political capital.";
        break;
      }
      const nation = next.nations[next.player.nationId];
      if (decision.treasuryCost && nation && nation.treasury < decision.treasuryCost) {
        error = "Insufficient treasury.";
        break;
      }
      applyEffects(next, next.player.nationId, decision.effects, true);
      next.player.politicalCapital = Math.max(0, next.player.politicalCapital - decision.capitalCost);
      next.player.cooldowns[decision.id] = decision.cooldownDays;
      next.player.decisionsTaken += 1;
      pushNews(next, `Policy enacted: ${decision.title}.`, "info");
      break;
    }
    case "set_budget": {
      const total = budgetTotal(action.budget);
      if (total <= 0) {
        error = "Budget shares must be positive.";
        break;
      }
      next.player.budget = {
        defense: (action.budget.defense / total) * 100,
        intelligence: (action.budget.intelligence / total) * 100,
        social: (action.budget.social / total) * 100,
        infrastructure: (action.budget.infrastructure / total) * 100,
        diplomacy: (action.budget.diplomacy / total) * 100,
      };
      break;
    }
    case "set_tax":
      next.player.taxRate = Math.max(10, Math.min(60, Math.round(action.taxRate)));
      break;
    case "inquiry":
      error = handleInquiry(next, action.id, action.decision);
      break;
    case "reply":
      error = answerRequest(next, action.id, action.reply);
      break;
    case "ask_support":
      error = askSupport(next, action);
      break;
    case "mandate":
      error = applyMandate(next, action.plan);
      break;
    case "order_group": {
      const ids = new Set(action.unitIds);
      if (!ids.size) return { state, error: "Select a formation." };
      for (const id of ids) {
        error = action.locationId === next.player.nationId
          ? recallUnit(next, id) : deployUnit(next, id, action.locationId);
        if (error) return { state, error };
      }
      break;
    }
    case "deploy_unit":
      error = deployUnit(next, action.unitId, action.locationId);
      break;
    case "recall_unit":
      error = recallUnit(next, action.unitId);
      break;
    case "recruit_unit":
      error = recruitUnit(next, action.unitType);
      break;
    case "set_defcon":
      error = setDefcon(next, action.defcon);
      break;
    case "assign_network":
      error = assignNetwork(next, action.targetId, action.agencyId);
      break;
    case "covert_op":
      error = runCovertOp(next, action.targetId, action.op);
      break;
    case "diplomacy":
      error = runDiplomacy(next, action.targetId, action.move);
      break;
    case "declare_war": {
      if (action.targetId === next.player.nationId) {
        error = "Cannot declare war on yourself.";
        break;
      }
      const truce = next.wars.find(
        (item) =>
          !item.active &&
          (item.truceUntilDay ?? 0) > next.dayIndex &&
          ((item.attackerId === next.player.nationId && item.defenderId === action.targetId) ||
            (item.defenderId === next.player.nationId && item.attackerId === action.targetId)),
      );
      if (truce) {
        error = "A truce is still in force.";
        break;
      }
      if (next.puppets[action.targetId]?.overlordId === next.player.nationId) {
        error = "You cannot declare war on your own puppet.";
        break;
      }
      const war = declareWar(next, next.player.nationId, action.targetId);
      if (!war) error = "War could not be declared.";
      break;
    }
    case "intervene_war":
      error = interveneInWar(next, action.warId, action.side);
      break;
    case "intervene_standoff":
      error = interveneInStandoff(next, action.standoffId, action.side);
      break;
    case "ceasefire": {
      const war = next.wars.find((item) => item.id === action.warId);
      error = proposeCeasefire(next, action.warId);
      if (!error && war) concludeCeasefireWithTally(next, war);
      break;
    }
    case "power":
      error = applyPowerMove(next, action.move);
      break;
    case "clear_autopause":
      next.pendingAutoPause = null;
      break;
    case "begin_launch":
      error = beginLaunch(next, action.targetId, action.retaliation);
      break;
    case "set_launch_draft":
      error = setLaunchDraft(next, action);
      break;
    case "advance_launch":
      error = advanceLaunch(next);
      break;
    case "launch_raise_readiness":
      error = raiseLaunchReadiness(next);
      break;
    case "submit_launch_keys":
      error = submitLaunchKeys(next, action.keyA, action.keyB);
      break;
    case "confirm_launch_target":
      error = confirmLaunchTarget(next);
      break;
    case "close_abort_window":
      error = closeAbortWindow(next);
      break;
    case "commit_launch":
      error = commitLaunch(next);
      break;
    case "abort_launch":
      error = abortLaunch(next);
      break;
    case "decline_retaliation":
      error = declineRetaliation(next);
      break;
    case "negotiate_peace":
      error = negotiatePeace(next, action.warId);
      if (!error) error = openPeaceConference(next, action.warId, "negotiated");
      break;
    case "open_peace_conference":
      error = openPeaceConference(next, action.warId, "player_open");
      break;
    case "toggle_peace_demand":
      error = togglePeaceDemand(next, action.demandId);
      break;
    case "toggle_peace_district":
      error = togglePeaceDistrict(next, action.territoryId);
      break;
    case "confirm_peace_conference":
      error = confirmPeaceConference(next);
      break;
    case "close_peace_conference":
      error = closePeaceConference(next);
      break;
    case "dismiss_post_war_tally":
      error = dismissPostWarTally(next);
      break;
    case "respond_rebellion":
      error = respondToRebellion(next, action.rebellionId, action.response);
      break;
    case "deescalate_war":
      error = deescalateWar(next, action.warId);
      break;
    case "domestic_war_response":
      error = domesticWarResponse(next, action.warId);
      break;
    case "build_base":
      error = buildBase(next, action.hostId, action.kind);
      break;
    case "close_base":
      error = closeBase(next, action.baseId);
      break;
    case "set_funding_tier":
      error = setFundingTier(next, action.tier);
      break;
    case "set_force_investment":
      error = setForceInvestment(next, action.field, action.value);
      break;
    case "set_tech_focus":
      error = setTechFocus(next, action.techId);
      break;
    case "set_tech_funding":
      error = setTechFunding(next, action.value);
      break;
    case "steal_blueprints":
      error = stealBlueprints(next, action.targetId, action.techId);
      break;
    case "plan_false_flag":
      error = planFalseFlag(next, action.attributedId, action.incident);
      break;
    case "cyber_op":
      error = runCyberOp(next, action.targetId, action.op);
      break;
    case "economic_warfare":
      error = runEconomicWarfare(next, action.targetId, action.move);
      break;
    case "lift_embargo":
      error = liftEmbargo(next, action.targetId, action.commodity);
      break;
    case "fund_proxy":
      error = fundProxy(next, action.warId, action.sideId);
      break;
    case "halt_proxy":
      error = haltProxy(next, action.warId);
      break;
    case "issue_decree":
      error = issueDecree(next, action.decreeId, action.targetId);
      break;
    case "begin_ideology_transition":
      error = beginIdeologyTransition(next, action.ideology);
      break;
    case "cancel_ideology_transition":
      error = cancelIdeologyTransition(next);
      break;
    case "reshuffle_cabinet":
      error = reshuffleCabinet(next, action.post);
      break;
    case "start_focus":
      error = startFocus(next, action.focusId);
      break;
    case "cancel_focus":
      error = cancelFocus(next);
      break;
    case "hotline_choice":
      error = resolveHotline(next, action.choice);
      break;
    case "open_hotline":
      error = openHotline(next, action.counterpartId);
      break;
    case "hotline_propose":
      error = proposeHotline(next, action.kind);
      break;
    case "hotline_respond":
      error = respondHotline(next, action.decision);
      break;
    case "close_hotline":
      error = closeHotlineChannel(next);
      break;
    case "puppet_action":
      error = applyPuppetAction(next, action.targetId, action.action, action.warId);
      break;
    case "propose_un_resolution":
      error = proposeUnResolution(next, next.player.nationId, action.kind, action.targetId, action.warId, action.standoffId);
      break;
    case "vote_un_resolution":
      error = voteUnResolution(next, action.resolutionId, action.vote);
      break;
    case "lobby_un":
      error = lobbyPermanentMember(next, action.resolutionId, action.p5Id);
      break;
    case "rally_un_assembly":
      error = rallyGeneralAssembly(next, action.resolutionId);
      break;
    default:
      error = "Unknown action.";
  }

  if (error) return { state, error };
  // Validate every original action on a private copy. Rejection never commits its effects.
  const intent=warIntent(state,action);
  if(intent) return decideWar(state,next,intent,action.mandate);
  return { state: next, error: null };
}
