import { useEffect, useRef, useState } from "react";
import type { GameState } from "../engine/types";

export type Cue = "war" | "crisis" | "missile" | "nuclear";

export function eventCue(before: GameState, after: GameState): Cue | null {
  const strikes = after.strikes.filter(s => !before.strikes.some(old => old.id === s.id));
  if (strikes.some(s => s.kind === "nuclear")) return "nuclear";
  if (strikes.some(s => s.kind === "missile")) return "missile";
  if (after.wars.some(w => w.active && !before.wars.some(old => old.id === w.id && old.active))) return "war";
  if (after.chronicle.active && after.chronicle.active.id!==before.chronicle.active?.id) return "crisis";
  if (after.chronicle.plot?.phase==="inquiry" && before.chronicle.plot?.phase==="ordered") return "crisis";
  if (after.leadership.active && after.leadership.active.id !== before.leadership.active?.id) return "crisis";
  if (after.crises.some(c => c.playerFacing && !c.resolved && !before.crises.some(old => old.id === c.id))) return "crisis";
  return null;
}

const preference = "statecraft-sound";
let context: AudioContext | undefined;
let volume: GainNode | undefined;

// A player gesture unlocks audio. Keep failures isolated from the game clock.
export function unlockSound() {
  if (localStorage.getItem(preference) === "off" || !window.AudioContext) return;
  try {
    if (!context) {
      context = new AudioContext();
      volume = context.createGain();
      volume.connect(context.destination);
    }
    volume!.gain.value = 0.32;
    if (context.state === "suspended") void context.resume().catch(() => {});
  } catch { /* Audio may be unavailable in an embedded browser. */ }
}

function play(cue: Cue) {
  if (!context || !volume || context.state !== "running") return;
  const ctx = context;
  const output = volume;
  const now = ctx.currentTime;
  // Short filtered noise bursts for mechanical clicks, ignition and distant blasts.
  function burst(delay: number, duration: number, start: number, end: number, gain: number) {
    const t = now + delay;
    const source = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * duration), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(start, t);
    filter.frequency.exponentialRampToValueAtTime(end, t + duration);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(gain, t + 0.008);
    env.gain.exponentialRampToValueAtTime(0.001, t + duration);
    source.connect(filter).connect(env).connect(output);
    source.start(t);
  }
  function alarm(delay: number, duration: number, from: number, to: number) {
    const t = now + delay;
    const source = ctx.createOscillator();
    source.type = "sawtooth";
    source.frequency.setValueAtTime(from, t);
    source.frequency.exponentialRampToValueAtTime(to, t + duration);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.17, t + 0.025);
    env.gain.linearRampToValueAtTime(0, t + duration);
    source.connect(env).connect(output);
    source.start(t);
    source.stop(t + duration);
  }
  switch (cue) {
    case "crisis":
      for (const t of [0, 0.046, 0.11, 0.18]) burst(t, 0.08, 6200, 900, 0.64);
      alarm(0.22, 0.14, 1030, 970);
      break;
    case "war":
      burst(0, 1.9, 470, 70, 2);
      alarm(0.08, 1.55, 160, 540);
      break;
    case "missile":
      burst(0, 0.09, 6400, 900, 0.8);
      burst(0.09, 1.45, 2600, 120, 1.3);
      break;
    case "nuclear":
      alarm(0, 0.42, 330, 265);
      alarm(0.48, 0.42, 330, 265);
      burst(0.87, 1.7, 1140, 60, 1.8);
  }
}

export function useAlerts(game: GameState) {
  const [enabled, setEnabled] = useState(() => localStorage.getItem(preference) !== "off");
  const previous = useRef(game);
  useEffect(() => {
    const cue = eventCue(previous.current, game);
    previous.current = game;
    if (enabled && cue) play(cue);
  }, [game, enabled]);
  function toggle() {
    localStorage.setItem(preference, enabled ? "off" : "on");
    if (enabled && volume) volume.gain.value = 0;
    if (!enabled) { unlockSound(); play("crisis"); }
    setEnabled(!enabled);
  }
  return { enabled, toggle };
}
