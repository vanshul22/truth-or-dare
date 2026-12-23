"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { TextField } from "@/components/ui/Field";
import { publicEnv } from "@/config/env";
import type { StatsReport } from "../../../shared/protocol/stats";
import { STATS_DEFAULT_DAYS } from "../../../shared/protocol/stats";
import { fetchStats } from "./statsApi";

const WINDOWS = [7, STATS_DEFAULT_DAYS, 30, 90] as const;

/** The owner's numbers: players and games per day, and which emoji are used. The token is kept in this page's memory only. */
export function AdminStats() {
  const [token, setToken] = useState("");
  const [days, setDays] = useState<number>(STATS_DEFAULT_DAYS);
  const [report, setReport] = useState<StatsReport | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load(nextDays: number) {
    setBusy(true);
    const result = await fetchStats(publicEnv.realtimeUrl, token, nextDays);
    setBusy(false);
    if (result.ok) {
      setReport(result.report);
      setProblem(null);
    } else {
      setReport(null);
      setProblem(result.message);
    }
  }

  return (
    <div className="grid gap-6">
      <form
        className="grid"
        onSubmit={(event) => {
          event.preventDefault();
          void load(days);
        }}
      >
        <TextField label="Owner token" type="password" autoComplete="off" value={token} onValueChange={setToken} hint="Not stored. You type it each time."
          action={
            <Button type="submit" disabled={busy || token.trim() === ""}>
              Show the numbers
            </Button>
          }
        />
      </form>
      <p role="alert" className="text-sm font-semibold empty:hidden">
        {problem}
      </p>

      {report === null ? null : (
        <>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="How many days">
            {WINDOWS.map((count) => (
              <button
                key={count}
                type="button"
                aria-pressed={count === days}
                onClick={() => {
                  setDays(count);
                  void load(count);
                }}
                className="btn min-h-11 border border-border bg-surface px-4 text-sm font-semibold aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:text-on-primary"
              >
                {count} days
              </button>
            ))}
          </div>

          <section className="grid gap-2">
            <h2 className="font-display text-xl font-bold">Per day (India time)</h2>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[34rem] text-sm">
                <thead>
                  <tr className="border-b border-border text-left">
                    <th className="py-2 pr-3">Day</th>
                    <th className="px-2">Rooms</th>
                    <th className="px-2">Players joined</th>
                    <th className="px-2">Games started</th>
                    <th className="px-2">Players in games</th>
                    <th className="px-2">Games ended</th>
                    <th className="px-2">Chat messages</th>
                    <th className="px-2">Reactions</th>
                  </tr>
                </thead>
                <tbody>
                  {report.days.map((day) => (
                    <tr key={day.day} className="border-b border-border">
                      <td className="whitespace-nowrap py-2 pr-3 font-semibold">{day.day}</td>
                      <td className="px-2 tabular-nums">{day.rooms}</td>
                      <td className="px-2 tabular-nums">{day.joins}</td>
                      <td className="px-2 tabular-nums">{day.gamesStarted}</td>
                      <td className="px-2 tabular-nums">{day.playersInGames}</td>
                      <td className="px-2 tabular-nums">{day.gamesEnded}</td>
                      <td className="px-2 tabular-nums">{day.chatMessages}</td>
                      <td className="px-2 tabular-nums">{day.reactions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="grid gap-2">
            <h2 className="font-display text-xl font-bold">Emoji in the last {report.windowDays} days</h2>
            <table className="w-full max-w-md text-sm">
              <thead>
                <tr className="border-b border-border text-left">
                  <th className="py-2">Emoji</th>
                  <th>As a reaction</th>
                  <th>In chat</th>
                </tr>
              </thead>
              <tbody>
                {report.emoji.map((entry) => (
                  <tr key={entry.emoji} className="border-b border-border">
                    <td className="py-2 text-xl">{entry.emoji}</td>
                    <td className="tabular-nums">{entry.reactions}</td>
                    <td className="tabular-nums">{entry.inChat}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-sm">
              <strong>Reaction emoji nobody used:</strong> {report.unusedReactions.length === 0 ? "none, every one was used." : report.unusedReactions.join(" ")}
            </p>
          </section>
          <p className="text-xs text-muted">Counts only. Chat words, names and room codes are never recorded.</p>
        </>
      )}
    </div>
  );
}
