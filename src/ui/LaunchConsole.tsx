import { useEffect, useRef, useState } from "react";
import {
  canReachTarget, isNuclearPower, labelFor, launchBlock, nationName, variantsFor,
  type GameAction, type GameState, type StrikeKind, type StrikeTargetClass, type StrikeVariant,
} from "../engine";
import { CommandDisplay, DefconLights, DeliveryIcon } from "./CommandDisplay";

function GuardedRelease({ disabled, label, onCommit }: {
  disabled: boolean; label: string; onCommit: () => void;
}) {
  const [open, setOpen] = useState(false);
  return <div className="release-panel">
    <button className="safety-cover" aria-expanded={open} disabled={disabled}
      onClick={() => setOpen(!open)}>{open ? "Close safety cover" : "Lift safety cover"}</button>
    {open ? <button className="release" disabled={disabled} onClick={onCommit}>{label}</button>
      : <span className="release-interlock">Release locked</span>}
  </div>;
}

const TARGETS: [StrikeTargetClass, string][] = [
  ["bases", "Military bases"], ["air_defense", "Air defenses"],
  ["infrastructure", "Infrastructure"], ["frontline", "Frontline forces"],
];
const KINDS: [StrikeKind, string][] = [["air", "Aircraft"], ["missile", "Missile"], ["nuclear", "Nuclear"]];
const stages = {
  configure: "Plan", confirm: "Review", defcon_check: "Readiness", two_key: "Keys",
  target_confirm: "Target", abort_window: "Release", committed: "Released", aborted: "Aborted",
};

export function LaunchConsole({ game, onAct, onClose, visible }: {
  game: GameState;
  onAct: (action: GameAction) => void;
  onClose: () => void;
  visible: boolean;
}) {
  const launch = game.launch;
  const [keyA, setKeyA] = useState("");
  const [keyB, setKeyB] = useState("");
  const [abortLeft, setAbortLeft] = useState(6);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = dialog.current;
    if (!panel) return;
    panel.showModal();
    return () => panel.close();
  }, [visible]);

  const actRef = useRef(onAct);
  actRef.current = onAct;

  useEffect(() => {
    if (!launch?.abortWindowOpen) return;
    setAbortLeft(6);
    const deadline = performance.now() + 6000;
    const handle = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
      setAbortLeft(left);
      if (!left) {
        window.clearInterval(handle);
        actRef.current({ type: "close_abort_window" });
      }
    }, 100);
    return () => window.clearInterval(handle);
  }, [launch?.abortWindowOpen]);

  if (!launch || !visible) return null;
  const { kind, variant, phase, targetId, targetClass, salvo } = launch;
  const nuclear = kind === "nuclear";
  const target = nationName(game, targetId);
  const blocked = launchBlock(game, launch);
  const steps = nuclear
    ? [stages.configure, stages.defcon_check, stages.two_key, stages.target_confirm, stages.abort_window]
    : [stages.configure, stages.confirm];
  function reachable(type: StrikeKind, option: StrikeVariant) {
    return canReachTarget(game, game.player.nationId, targetId, type, option);
  }
  function draft(changes: Partial<Pick<NonNullable<GameState["launch"]>, "kind" | "variant" | "targetClass" | "salvo">>) {
    onAct({ type: "set_launch_draft", kind, variant, targetId, targetClass, salvo, ...changes });
  }
  const advance = () => onAct({ type: "advance_launch" });
  const complete = keyA.length === 4 && keyB.length === 4;
  const matches = keyA === launch.keyA && keyB === launch.keyB;
  return (
    <dialog className="modal launch-console" aria-label="Strike authorization" ref={dialog}
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <header className="console-heading">
        <div>
          <p className="eyebrow">{launch.retaliation ? "Retaliation" : "Situation room"} · Clock held</p>
          <h2>Strike order · {target}</h2>
        </div>
        <DefconLights level={game.player.defcon}/>
      </header>
      <div className="console-body">
        <CommandDisplay game={game} objective={TARGETS.find(([id]) => id === targetClass)![1]} blocked={!!blocked}/>
        <section className="switchboard">
          <ol className="progress-steps">
            {steps.map((step,i) => <li key={step} aria-current={step === stages[phase] ? "step" : undefined}
              className={i <= steps.indexOf(stages[phase]) ? "done" : ""}>{step}</li>)}
          </ol>
          {launch.response && <small className="muted">This crisis stays open until release. Abort to choose another response.</small>}
          {phase === "configure" && <>
            <div className="segments weapon-keys">{KINDS.map(([type, title]) => {
              const match = variantsFor(type).find(v => reachable(type, v));
              const unavailable = type === "nuclear" && !isNuclearPower(game, game.player.nationId);
              return <button key={type} aria-pressed={type === kind}
                disabled={unavailable || !match || (Boolean(launch.retaliation || launch.response) && type !== kind)}
                onClick={() => match && draft({kind:type, variant:match})}><DeliveryIcon kind={type}/><span>{title}
                {unavailable ? " · locked" : !match ? " · out of range" : ""}</span></button>;
            })}</div>
            <p className="section-label">Delivery</p>
            <div className="segments">{variantsFor(kind).map(v => (
              <button key={v} aria-pressed={variant === v} disabled={!reachable(kind, v)}
                onClick={() => draft({variant:v})}>{labelFor({ kind, variant:v })}{!reachable(kind,v) && " · out of range"}</button>
            ))}</div>
            <p className="section-label">Objective</p>
            <div className="segments objectives">{TARGETS.map(([id, title]) => (
              <button key={id} aria-pressed={targetClass === id} onClick={() => draft({targetClass:id})}>{title}</button>
            ))}</div>
            <p className="section-label">Salvo size</p>
            <div className="segments salvo-keys">{Array.from({length:nuclear ? 2 : 6}, (_,i) => (
              <button key={i} aria-pressed={salvo === i + 1} onClick={() => draft({salvo:i+1})}>{i+1}</button>
            ))}</div>
            <button className="primary" disabled={!!blocked} onClick={advance}>Review order →</button>
          </>}
          {blocked && <p role="alert" className="warn-text">{blocked}</p>}
          {phase === "confirm" && <>
            <p>A successful strike may start a war. Funds are deducted when you release this order.</p>
            <GuardedRelease disabled={!!blocked} label={"Commit launch against " + target}
              onCommit={() => onAct({type:"commit_launch"})}/>
          </>}
          {phase === "defcon_check" && <>
            <p>DEFCON {game.player.defcon} · Nuclear release requires DEFCON 2 or 1.</p>
            <small className="muted">Aborting leaves readiness and tension where they are. At DEFCON 2 or 1, your rival may call the hotline when time resumes.</small>
            {game.player.defcon > 2
              ? <button className="readiness" onClick={() => onAct({type:"launch_raise_readiness"})}>Raise to DEFCON 2 · Tension +6</button>
              : <button className="primary" onClick={advance}>Confirm readiness</button>}
          </>}
          {phase === "two_key" && <>
            <p>Enter both four-digit authorization keys.</p>
            <div className="key-grid" data-accepted={launch.keysAccepted}>
              <label data-fit={keyA === launch.keyA || launch.keysAccepted}>Key A · {launch.keyA}<input inputMode="numeric" maxLength={4} disabled={launch.keysAccepted} value={keyA} onChange={e => setKeyA(e.target.value.replace(/\D/g,""))}/></label>
              <label data-fit={keyB === launch.keyB || launch.keysAccepted}>Key B · {launch.keyB}<input inputMode="numeric" maxLength={4} disabled={launch.keysAccepted} value={keyB} onChange={e => setKeyB(e.target.value.replace(/\D/g,""))}/></label>
            </div>
            {complete && !matches && <span role="alert" className="warn-text">Check the keys marked in amber. Both numbers must match.</span>}
            {launch.keysAccepted ? <button className="primary" onClick={advance}>Review target</button>
              : <button disabled={!matches} onClick={() => onAct({type:"submit_launch_keys", keyA, keyB})}>Verify both keys</button>}
          </>}
          {phase === "target_confirm" && <>
            <p className="warn-text">Nuclear release risks retaliation and the end of your campaign.</p>
            {launch.targetConfirmed ? <button className="primary" onClick={advance}>Start six-second hold</button>
              : <button onClick={() => onAct({type:"confirm_launch_target"})}>Confirm target · {target}</button>}
          </>}
          {phase === "abort_window" && <>
            <p role="status" className="hold-status">{launch.abortWindowOpen ? `Release locked for ${abortLeft}s. You can still abort.` : "Hold complete. A final decision is required."}</p>
            <progress value={launch.abortWindowOpen ? 6 - abortLeft : 6} max={6}/>
            <GuardedRelease disabled={launch.abortWindowOpen || !!blocked} label="Commit nuclear launch"
              onCommit={() => onAct({type:"commit_launch"})}/>
          </>}
        </section>
      </div>
      <footer className="row wrap console-footer">
        <button className="danger" onClick={() => onAct({type:"abort_launch"})}>Abort sequence</button>
        {phase !== "configure" && <button onClick={() => {
          setKeyA(""); setKeyB(""); setAbortLeft(6);
          onAct({type:"revise_launch"});
        }}>Edit order</button>}
        <button className="ghost" onClick={onClose}>Minimize</button>
      </footer>
    </dialog>
  );
}
