import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createGame, loadGame, saveGame, type Era, type GameState, type PlayableId } from "./engine";
import { unlockSound } from "./ui/sound";
import { GameScreen } from "./ui/GameScreen";
import { StartScreen } from "./ui/StartScreen";

export default function App() {
  const [game, setGame] = useState<GameState | null>(null);
  const [saved, setSaved] = useState<GameState | null>(null);

  useEffect(() => {
    setSaved(loadGame());
  }, []);

  // Throttle during fast-forward. A debounce would never fire at high speed.
  const latest = useRef(game);
  useLayoutEffect(() => { latest.current = game; }, [game]);
  const playing = Boolean(game);
  useEffect(() => {
    if (!playing) return;
    let written: GameState | null = null;
    function flush() {
      const current = latest.current;
      if (current && current !== written) {
        saveGame(current);
        written = current;
      }
    }
    const handle = window.setInterval(flush, 1500);
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", flush);
    return () => {
      window.clearInterval(handle);
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", flush);
    };
  }, [playing]);

  function start(era: Era, nationId: PlayableId) {
    unlockSound();
    const next = createGame({ era, nationId, seed: Date.now() % 1_000_000_000 });
    setGame(next);
    saveGame(next);
    setSaved(next);
  }

  function resume() {
    unlockSound();
    const loaded = loadGame();
    if (loaded) setGame({ ...loaded, paused: true });
  }

  if (!game) {
    return <StartScreen saved={saved} onStart={start} onContinue={resume} />;
  }

  return (
    <GameScreen
      game={game}
      onChange={setGame}
      onExit={() => {
        saveGame(game);
        setSaved(game);
        setGame(null);
      }}
      onRestart={() => {
        setSaved(null);
        setGame(null);
      }}
    />
  );
}
