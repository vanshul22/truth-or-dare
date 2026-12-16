"use client";

import { useState } from "react";
import { publicEnv } from "@/config/env";
import { CHECK_STATUS, runChecks, type CheckResult, type CheckStatus } from "./checks";

const STATUS_ICON: Record<CheckStatus, string> = {
  [CHECK_STATUS.PASS]: "✅",
  [CHECK_STATUS.FAIL]: "❌",
  [CHECK_STATUS.SKIPPED]: "➖",
};

export function StatusCheck() {
  const [results, setResults] = useState<CheckResult[]>([]);
  const [running, setRunning] = useState(false);

  async function onRun() {
    setRunning(true);
    setResults([]);
    try {
      setResults(await runChecks(publicEnv.realtimeUrl));
    } finally {
      setRunning(false);
    }
  }

  return (
    <section aria-live="polite" className="space-y-4">
      <p className="text-sm opacity-70">
        Realtime server: <code>{publicEnv.realtimeUrl}</code>
      </p>
      <button
        type="button"
        onClick={onRun}
        disabled={running}
        className="min-h-11 rounded-full bg-foreground px-6 font-semibold text-background disabled:opacity-50"
      >
        {running ? "Checking…" : "Run checks"}
      </button>
      <ul className="space-y-2">
        {results.map((result) => (
          <li key={result.name} className="rounded-lg border border-current/20 p-3">
            <span className="font-medium">
              {STATUS_ICON[result.status]} {result.name}
            </span>
            <span className="block text-sm opacity-70">{result.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
