"use client";

import React, { useMemo, useState } from "react";

type StopRule = "winner" | "all";

type Player = {
  id: string;
  name: string;
  remaining: number;
  finishedAtTurn?: number;
};

type TurnRecord = {
  playerId: string;
  prevRemaining: number;
  newRemaining: number;
  darts: string[];
  turnScore: number;
  bust: boolean;
};

const uid = () => Math.random().toString(36).slice(2, 10);
const START_SCORES = [301, 401, 501, 601, 701];

/** --- UI components (IMPORTANT: outside Page to avoid focus loss) --- */
const Card = ({ children }: { children: React.ReactNode }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    {children}
  </div>
);

const Button = ({
  children,
  onClick,
  disabled,
  variant = "primary",
  type = "button",
}: {
  children: React.ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: "primary" | "ghost" | "danger";
  type?: "button" | "submit";
}) => {
  const base =
    "inline-flex items-center justify-center rounded-xl px-4 py-2 font-semibold transition " +
    "focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

  const variants: Record<string, string> = {
    primary: "bg-slate-900 text-white hover:bg-slate-800 focus:ring-slate-400",
    ghost:
      "bg-white text-slate-900 border border-slate-200 hover:bg-slate-50 focus:ring-slate-300",
    danger: "bg-red-600 text-white hover:bg-red-500 focus:ring-red-300",
  };

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`${base} ${variants[variant]}`}
    >
      {children}
    </button>
  );
};

const TextInput = ({
  value,
  onChange,
  placeholder,
  uppercase,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  uppercase?: boolean;
}) => (
  <input
    value={value}
    placeholder={placeholder}
    onChange={(e) => onChange(e.target.value)}
    className={[
      "w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-lg font-extrabold text-slate-900 shadow-sm outline-none",
      "focus:border-slate-900 focus:ring-2 focus:ring-slate-300",
      uppercase ? "uppercase" : "",
    ].join(" ")}
  />
);

function parseDart(input: string): number | null {
  const s = input.trim().toUpperCase();
  if (!s) return 0;

  if (s === "BULL") return 50;
  if (s === "SBULL" || s === "S25") return 25;

  if (/^\d+$/.test(s)) {
    const n = Number(s);
    if (Number.isFinite(n) && n >= 0 && n <= 60) return n;
    return null;
  }

  const m = s.match(/^([TD])(\d{1,2})$/);
  if (!m) return null;
  const mult = m[1] === "T" ? 3 : 2;
  const base = Number(m[2]);
  if (!Number.isFinite(base) || base < 0 || base > 20) return null;
  return mult * base;
}

function calcTurnScore(darts: string[]): { score: number; invalidIndex: number | null } {
  let sum = 0;
  for (let i = 0; i < darts.length; i++) {
    const v = parseDart(darts[i]);
    if (v === null) return { score: 0, invalidIndex: i };
    sum += v;
  }
  return { score: sum, invalidIndex: null };
}

export default function Page() {
  // --- Setup
  const [step, setStep] = useState<"points" | "count" | "names" | "play" | "end">("points");
  const [startScore, setStartScore] = useState<number>(501);
  const [playerCount, setPlayerCount] = useState<number>(2);
  const [nameDrafts, setNameDrafts] = useState<string[]>(["Joueur 1", "Joueur 2"]);

  // --- Game
  const [players, setPlayers] = useState<Player[]>([]);
  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [turnNumber, setTurnNumber] = useState<number>(1);

  const [d1, setD1] = useState<string>("20");
  const [d2, setD2] = useState<string>("20");
  const [d3, setD3] = useState<string>("20");

  const [history, setHistory] = useState<TurnRecord[]>([]);
  const [stopRule, setStopRule] = useState<StopRule | null>(null);
  const [winnerPromptOpen, setWinnerPromptOpen] = useState<boolean>(false);

  const currentPlayer = players[currentIdx];

  const alivePlayers = useMemo(() => players.filter((p) => p.remaining > 0), [players]);

  const leaderboard = useMemo(() => {
    return [...players].sort((a, b) => {
      const af = a.finishedAtTurn ?? Number.POSITIVE_INFINITY;
      const bf = b.finishedAtTurn ?? Number.POSITIVE_INFINITY;
      if (af !== bf) return af - bf;
      return a.remaining - b.remaining;
    });
  }, [players]);

  function goNextPlayer(updatedPlayers?: Player[]) {
    const list = updatedPlayers ?? players;
    if (list.length === 0) return;

    const aliveIdxs = list
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.remaining > 0)
      .map(({ i }) => i);

    if (aliveIdxs.length === 0) {
      setStep("end");
      return;
    }

    let next = currentIdx;
    for (let k = 0; k < list.length; k++) {
      next = (next + 1) % list.length;
      if (list[next].remaining > 0) break;
    }

    if (next <= currentIdx) setTurnNumber((t) => t + 1);
    setCurrentIdx(next);
  }

  function startGame() {
    const created: Player[] = nameDrafts.slice(0, playerCount).map((name, idx) => ({
      id: uid(),
      name: (name?.trim() || `Joueur ${idx + 1}`),
      remaining: startScore,
    }));

    setPlayers(created);
    setCurrentIdx(0);
    setTurnNumber(1);
    setHistory([]);
    setStopRule(null);
    setWinnerPromptOpen(false);
    setD1("20");
    setD2("20");
    setD3("20");
    setStep("play");
  }

  function submitTurn() {
    if (!currentPlayer) return;

    const darts = [d1, d2, d3];
    const { score, invalidIndex } = calcTurnScore(darts);
    if (invalidIndex !== null) {
      alert(
        `Entrée invalide sur la fléchette ${invalidIndex + 1} : "${darts[invalidIndex]}"\n\nExemples: 20, T20, D18, 0, 25, BULL`
      );
      return;
    }

    const prev = currentPlayer.remaining;
    const next = prev - score;

    const bust = next < 0; // simple bust
    const newRemaining = bust ? prev : next;

    let updated: Player[] = [];
    setPlayers((prevPlayers) => {
      updated = prevPlayers.map((p, i) => {
        if (i !== currentIdx) return p;

        if (!bust && newRemaining === 0 && p.finishedAtTurn === undefined) {
          return { ...p, remaining: 0, finishedAtTurn: history.length + 1 };
        }
        return { ...p, remaining: newRemaining };
      });
      return updated;
    });

    setHistory((h) => [
      ...h,
      { playerId: currentPlayer.id, prevRemaining: prev, newRemaining, darts, turnScore: score, bust },
    ]);

    const isFinish = !bust && newRemaining === 0;

    if (isFinish && stopRule === null) {
      setWinnerPromptOpen(true);
      return;
    }

    if (isFinish && stopRule === "winner") {
      setStep("end");
      return;
    }

    goNextPlayer(updated.length ? updated : undefined);
  }

  function undo() {
    setHistory((h) => {
      if (h.length === 0) return h;
      const last = h[h.length - 1];

      setPlayers((prevPlayers) =>
        prevPlayers.map((p) => {
          if (p.id !== last.playerId) return p;

          const wasFinished = p.remaining === 0 && last.newRemaining === 0 && last.prevRemaining > 0;
          return {
            ...p,
            remaining: last.prevRemaining,
            finishedAtTurn: wasFinished ? undefined : p.finishedAtTurn,
          };
        })
      );

      if (step === "end") setStep("play");
      return h.slice(0, -1);
    });
  }

  function endNow() {
    setStep("end");
  }

  function newGameSameParams() {
    const resetPlayers = players.map((p) => ({
      ...p,
      remaining: startScore,
      finishedAtTurn: undefined,
    }));
    setPlayers(resetPlayers);
    setCurrentIdx(0);
    setTurnNumber(1);
    setHistory([]);
    setStopRule(null);
    setWinnerPromptOpen(false);
    setStep("play");
  }

  function changeParams() {
    setPlayers([]);
    setHistory([]);
    setStopRule(null);
    setWinnerPromptOpen(false);
    setStep("points");
  }

  return (
    <main className="min-h-screen bg-slate-50 p-4">
      <div className="mx-auto max-w-5xl font-sans">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-600">🎯 Jeu de fléchettes</h1>

          <div className="flex flex-wrap items-center gap-2 ">
            {step === "play" && (
              <>
                <Button onClick={undo} disabled={history.length === 0} variant="ghost">
                  Annuler
                </Button>
                <Button onClick={endNow} variant="danger">
                  Finir la partie
                </Button>
              </>
            )}

            {step !== "play" && step !== "end" && (
              <Button onClick={changeParams} variant="ghost">
                Revenir au début
              </Button>
            )}
          </div>
        </header>

        <div className="h-4" />

        {step === "points" && (
          <Card>
            <h2 className="mb-3 text-lg font-bold text-slate-600">Choisir le score de départ</h2>
            <div className="flex flex-wrap gap-2">
              {START_SCORES.map((s) => (
                <Button key={s} onClick={() => setStartScore(s)} variant={startScore === s ? "primary" : "ghost"}>
                  {s}
                </Button>
              ))}
            </div>

            <div className="h-4" />

            <Button onClick={() => setStep("count")}>Continuer</Button>
          </Card>
        )}

        {step === "count" && (
          <Card>
            <h2 className="mb-3 text-lg font-bold text-slate-600">Nombre de joueurs</h2>

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="ghost"
                onClick={() => {
                  const next = Math.max(2, playerCount - 1);
                  setPlayerCount(next);
                  setNameDrafts((prev) => prev.slice(0, next));
                }}
              >
                -
              </Button>

              <div className="text-2xl font-extrabold tabular-nums text-slate-600">{playerCount}</div>

              <Button
                variant="ghost"
                onClick={() => {
                  const next = Math.min(8, playerCount + 1);
                  setPlayerCount(next);
                  setNameDrafts((prev) => {
                    const copy = [...prev];
                    while (copy.length < next) copy.push(`Joueur ${copy.length + 1}`);
                    return copy;
                  });
                }}
              >
                +
              </Button>

              <span className="text-sm text-slate-600">(2 à 8)</span>
            </div>

            <div className="h-4" />

            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => setStep("points")}>
                Retour
              </Button>
              <Button
                onClick={() => {
                  setNameDrafts((prev) => {
                    const copy = [...prev];
                    while (copy.length < playerCount) copy.push(`Joueur ${copy.length + 1}`);
                    return copy.slice(0, playerCount);
                  });
                  setStep("names");
                }}
              >
                Continuer
              </Button>
            </div>
          </Card>
        )}

        {step === "names" && (
          <Card>
            <h2 className="mb-3 text-lg font-bold text-slate-600">Noms des joueurs</h2>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {Array.from({ length: playerCount }).map((_, i) => (
                <div key={i}>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Joueur {i + 1}</label>
                  <input
                    value={nameDrafts[i] ?? `Joueur ${i + 1}`}
                    onChange={(e) =>
                      setNameDrafts((prev) => {
                        const copy = [...prev];
                        copy[i] = e.target.value;
                        return copy;
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-semibold text-slate-900 shadow-sm outline-none focus:border-slate-900 focus:ring-2 focus:ring-slate-300"
                  />
                </div>
              ))}
            </div>

            <div className="h-4" />

            <div className="flex flex-wrap gap-2">
              <Button variant="ghost" onClick={() => setStep("count")}>
                Retour
              </Button>
              <Button onClick={startGame}>Démarrer la partie ({startScore})</Button>
            </div>
          </Card>
        )}

        {step === "play" && players.length > 0 && (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-5">
            <div className="lg:col-span-3">
              <Card>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-600">
                      Tour {turnNumber} —{" "}
                      <span className="decoration-slate-400">{currentPlayer?.name}</span>
                    </h2>
                    <div className="mt-1 text-sm text-slate-600">
                      Score restant:{" "}
                      <span className="text-xl font-extrabold tabular-nums text-slate-900">
                        {currentPlayer?.remaining}
                      </span>{" "}
                      / {startScore}
                    </div>
                  </div>

                  <div className="text-sm text-slate-600">
                    Entrées:{" "}
                    <span className="rounded-lg border border-slate-200 bg-white px-2 py-1 font-mono text-xs text-slate-700">
                      20 · T20 · D18 · 0 · 25 · BULL
                    </span>
                  </div>
                </div>

                <div className="h-4" />

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submitTurn();
                  }}
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Fléchette 1</label>
                      <TextInput value={d1} onChange={setD1} uppercase />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Fléchette 2</label>
                      <TextInput value={d2} onChange={setD2} uppercase />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">Fléchette 3</label>
                      <TextInput value={d3} onChange={setD3} uppercase />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="submit">Valider le tour</Button>
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => {
                        setD1("0");
                        setD2("0");
                        setD3("0");
                      }}
                    >
                      Mettre 0-0-0
                    </Button>

                    <div className="ml-auto text-sm text-slate-600">
                      Joueurs encore en jeu:{" "}
                      <span className="font-extrabold tabular-nums text-slate-900">{alivePlayers.length}</span> /{" "}
                      {players.length}
                    </div>
                  </div>

                </form>
              </Card>
            </div>

            <div className="lg:col-span-2">
              <Card>
                <h3 className="text-base font-extrabold text-slate-600">Scoreboard</h3>

                <div className="mt-3 grid gap-2">
                  {leaderboard.map((p, i) => (
                    <div
                      key={p.id}
                      className={[
                        "flex items-center justify-between rounded-2xl border p-3",
                        "border-slate-200 bg-white",
                        p.remaining === 0 ? "bg-emerald-50 border-emerald-200" : "",
                        p.id === currentPlayer?.id ? "bg-slate-100 border-slate-300" : "",
                      ].join(" ")}
                    >
                      <div className="font-semibold text-slate-900">
                        {i + 1}. {p.name} {p.remaining === 0 ? "✅" : ""}
                      </div>
                      <div className="font-extrabold tabular-nums text-slate-900">{p.remaining}</div>
                    </div>
                  ))}
                </div>

                <div className="mt-4">
                  <h4 className="mb-2 text-sm font-bold text-slate-800">Historique (dernier)</h4>
                  <div className="grid max-h-56 gap-1 overflow-auto text-sm">
                    {[...history].slice(-10).reverse().map((h, idx) => {
                      const p = players.find((x) => x.id === h.playerId);
                      return (
                        <div key={idx} className="text-slate-700">
                          <span className="font-semibold">{p?.name}</span> :{" "}
                          <span className="font-mono text-xs">[{h.darts.join(", ")}]</span> ={" "}
                          <span className="font-semibold tabular-nums">{h.turnScore}</span> →{" "}
                          {h.bust ? (
                            <span>🎈 bust (reste {h.prevRemaining})</span>
                          ) : (
                            <span>reste {h.newRemaining}</span>
                          )}
                        </div>
                      );
                    })}
                    {history.length === 0 && <div className="text-slate-500">Aucun tour encore.</div>}
                  </div>
                </div>
              </Card>
            </div>

            {winnerPromptOpen && (
              <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
                <div className="w-full max-w-lg">
                  <Card>
                    <h2 className="text-lg font-extrabold">🏁 Quel mode de fin ?</h2>
                    <p className="mt-2 text-sm text-slate-600">
                      Un joueur vient d’arriver à <span className="font-bold text-slate-900">0</span>. Tu veux :
                    </p>

                    <div className="mt-4 grid gap-2">
                      <Button
                        onClick={() => {
                          setStopRule("winner");
                          setWinnerPromptOpen(false);
                          setStep("end");
                        }}
                      >
                        S’arrêter au gagnant (fin immédiate)
                      </Button>

                      <Button
                        variant="ghost"
                        onClick={() => {
                          setStopRule("all");
                          setWinnerPromptOpen(false);
                          goNextPlayer();
                        }}
                      >
                        Continuer (scoreboard total) — les joueurs à 0 ne jouent plus
                      </Button>
                    </div>
                  </Card>
                </div>
              </div>
            )}
          </div>
        )}

        {step === "end" && (
          <Card>
            <h2 className="text-lg font-extrabold text-slate-600">Résultat</h2>

            <div className="mt-3 grid gap-2">
              {leaderboard.map((p, i) => (
                <div
                  key={p.id}
                  className={[
                    "flex items-center justify-between rounded-2xl border p-3",
                    "border-slate-200 bg-white",
                    i === 0 ? "bg-amber-50 border-amber-200" : "",
                  ].join(" ")}
                >
                  <div className="font-semibold text-slate-900">
                    {i + 1}. {p.name} {p.remaining === 0 ? "✅" : ""}
                  </div>
                  <div className="font-extrabold tabular-nums text-slate-900">{p.remaining}</div>
                </div>
              ))}
            </div>

            <p className="mt-4 text-sm text-slate-600">Tu veux relancer une partie :</p>

            <div className="mt-2 flex flex-wrap gap-2">
              <Button onClick={newGameSameParams}>Nouvelle partie (mêmes paramètres)</Button>
              <Button onClick={changeParams} variant="ghost">
                Changer points / joueurs / noms
              </Button>
            </div>
          </Card>
        )}
      </div>
    </main>
  );
}
