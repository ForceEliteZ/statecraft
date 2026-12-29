import { describe, expect, it } from "vitest";
import { applyAction } from "./actions";
import { createGame } from "./createGame";
import { declareWar } from "./military";
import {
  chinaSeatFor,
  isPermanentMember,
  permanentMembers,
  voteTally,
} from "./un";
import type { GameState } from "./types";

function cold(nationId: "usa" | "can" | "chn" = "usa"): GameState {
  return createGame({ era: "coldwar", nationId, seed: 1962 });
}

function modern(nationId: "usa" | "can" | "deu" = "usa"): GameState {
  return createGame({ era: "modern", nationId, seed: 2026 });
}

describe("UN Security Council membership", () => {
  it("seats the Republic of China in 1962 and the PRC in the modern era", () => {
    expect(chinaSeatFor("coldwar")).toBe("twn");
    expect(chinaSeatFor("modern")).toBe("chn");
    expect(permanentMembers("coldwar")).toEqual(["usa", "gbr", "rus", "fra", "twn"]);
    expect(permanentMembers("modern")).toEqual(["usa", "gbr", "rus", "fra", "chn"]);
    const state = cold();
    expect(state.un.electedIds).toContain("irl");
    expect(state.un.electedIds).toHaveLength(10);
    expect(isPermanentMember(state, "can")).toBe(false);
    expect(isPermanentMember(modern("deu"), "deu")).toBe(false);
  });
});

describe("UN votes and vetoes", () => {
  it("lets a P5 player sponsor a resolution and records live vote tallies with rationales", () => {
    const start = modern();
    start.player.politicalCapital = 40;
    const proposed = applyAction(start, {
      type: "propose_un_resolution",
      kind: "condemnation",
      targetId: "prk",
    });
    expect(proposed.error).toBeNull();
    const resolution = proposed.state.un.resolutions[0];
    expect(resolution).toBeTruthy();
    expect(resolution?.votes.some((vote) => vote.nationId === "usa" && vote.vote === "for")).toBe(true);
    expect(resolution?.votes.every((vote) => vote.rationale.length > 8)).toBe(true);
    const tally = voteTally(resolution!);
    expect(tally.for + tally.against + tally.abstain + tally.veto).toBe(resolution!.votes.length);
    expect(resolution!.status).toBe("open");
    expect(resolution!.votes.length).toBeGreaterThan(5);
  });

  it("lets a permanent member veto and blocks an otherwise passing draft", () => {
    const start = modern();
    start.player.politicalCapital = 40;
    const proposed = applyAction(start, {
      type: "propose_un_resolution",
      kind: "sanctions_package",
      targetId: "cub",
    });
    expect(proposed.error).toBeNull();
    const open = proposed.state.un.resolutions[0]!;
    if (open.status !== "open") {
      open.status = "open";
      open.pendingPlayerVote = true;
      open.votes = open.votes.filter((vote) => vote.nationId !== "usa");
    }
    open.pendingPlayerVote = true;
    open.votes = [
      { nationId: "usa", vote: "for", rationale: "Sponsor.", permanent: true },
      { nationId: "gbr", vote: "for", rationale: "Ally.", permanent: true },
      { nationId: "fra", vote: "for", rationale: "Support.", permanent: true },
      { nationId: "chn", vote: "for", rationale: "Support.", permanent: true },
      { nationId: "rus", vote: "veto", rationale: "Protect partner.", permanent: true },
      ...open.votes.filter((vote) => !["usa", "gbr", "fra", "chn", "rus"].includes(vote.nationId)).map((vote) => ({
        ...vote,
        vote: "for" as const,
      })),
    ];
    const vetoed = applyAction(proposed.state, {
      type: "vote_un_resolution",
      resolutionId: open.id,
      vote: "for",
    });
    expect(vetoed.error).toBeNull();
    const settled = vetoed.state.un.resolutions.find((item) => item.id === open.id);
    expect(settled?.status).toBe("vetoed");
    expect(settled?.vetoedBy).toContain("rus");
    expect(voteTally(settled!).veto).toBeGreaterThanOrEqual(1);
    expect(vetoed.state.un.reputation.rus).toBeLessThan(50);
  });

  it("adopts a ceasefire when nine votes land and no P5 veto is cast", () => {
    const start = modern();
    declareWar(start, "ind", "pak");
    const war = start.wars.find((item) => item.active && item.attackerId === "ind");
    expect(war).toBeTruthy();
    start.player.politicalCapital = 40;
    const proposed = applyAction(start, {
      type: "propose_un_resolution",
      kind: "ceasefire",
      targetId: "ind",
      warId: war!.id,
    });
    expect(proposed.error).toBeNull();
    const resolution = proposed.state.un.resolutions[0]!;
    resolution.status = "open";
    resolution.pendingPlayerVote = true;
    resolution.votes = proposed.state.un.permanentIds.concat(proposed.state.un.electedIds).map((nationId) => ({
      nationId,
      vote: nationId === "usa" ? ("abstain" as const) : ("for" as const),
      rationale: "Test vote.",
      permanent: proposed.state.un.permanentIds.includes(nationId),
    }));
    const voted = applyAction(proposed.state, {
      type: "vote_un_resolution",
      resolutionId: resolution.id,
      vote: "for",
    });
    expect(voted.error).toBeNull();
    const settled = voted.state.un.resolutions.find((item) => item.id === resolution.id);
    expect(settled?.status).toBe("passed");
    expect(voteTally(settled!).for).toBeGreaterThanOrEqual(9);
    const afterWar = voted.state.wars.find((item) => item.id === war!.id);
    expect((afterWar?.intensity ?? 0) < (war?.intensity ?? 40) || afterWar?.active === false).toBe(true);
  });

  it("lets Canada lobby a P5 ally and rally the General Assembly", () => {
    const start = modern("can");
    start.player.politicalCapital = 40;
    const proposed = applyAction(start, {
      type: "propose_un_resolution",
      kind: "peacekeeping",
      targetId: "ukr",
    });
    expect(proposed.error).toBeNull();
    const resolution = proposed.state.un.resolutions[0]!;
    if (resolution.status !== "open") {
      resolution.status = "open";
      resolution.pendingPlayerVote = false;
    }
    const before = proposed.state.player.politicalCapital;
    const lobbied = applyAction(proposed.state, { type: "lobby_un", resolutionId: resolution.id, p5Id: "usa" });
    expect(lobbied.error).toBeNull();
    expect(lobbied.state.player.politicalCapital).toBe(before - 4);
    expect(lobbied.state.un.resolutions[0]?.lobbying.usa).toBeGreaterThan(0);

    const rallied = applyAction(lobbied.state, { type: "rally_un_assembly", resolutionId: resolution.id });
    expect(rallied.error).toBeNull();
    expect(rallied.state.un.gaSentiment).toBeGreaterThan(lobbied.state.un.gaSentiment - 0.1);
  });

  it("blocks a non-P5 government from casting a veto", () => {
    const start = modern("can");
    start.player.politicalCapital = 30;
    const proposed = applyAction(start, {
      type: "propose_un_resolution",
      kind: "arms_embargo",
      targetId: "prk",
    });
    const resolution = proposed.state.un.resolutions[0]!;
    resolution.status = "open";
    const veto = applyAction(proposed.state, {
      type: "vote_un_resolution",
      resolutionId: resolution.id,
      vote: "veto",
    });
    expect(veto.error).toMatch(/Council seat|permanent/i);
  });

  it("uses correct articles in draft text and settles at once if a P5 veto is already cast", () => {
    const start = createGame({ era: "coldwar", nationId: "usa", seed: 1962 });
    start.player.politicalCapital = 40;
    const proposed = applyAction(start, {
      type: "propose_un_resolution",
      kind: "sanctions_package",
      targetId: "cub",
    });
    expect(proposed.error).toBeNull();
    expect(proposed.state.un.resolutions[0]?.body).toMatch(/tables an international sanctions package/i);
    const condemnation = applyAction(proposed.state, {
      type: "propose_un_resolution",
      kind: "condemnation",
      targetId: "prk",
    });
    const draft = condemnation.state.un.resolutions.find((item) => item.targetId === "prk");
    if (draft?.votes.some((vote) => vote.vote === "veto")) {
      expect(draft.status).toBe("vetoed");
      expect(draft.pendingPlayerVote).toBe(false);
    }
  });
});
