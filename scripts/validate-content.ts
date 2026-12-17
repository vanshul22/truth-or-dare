/**
 * Validates the authored prompt library: schema, placement of 18+ content, wording rules and duplicates.
 * Exit code 1 when anything is wrong, so CI fails on bad, duplicate or misplaced content.
 *
 *   pnpm content:check     structure and wording gates (runs inside `pnpm verify`)
 *   pnpm content:launch    also requires the launch volume, balance and coverage (turned on at M3b)
 */
import { checkLaunchReadiness, formatBalanceReport } from "../shared/content/balance";
import { SEVERITY, type Issue } from "../shared/content/issues";
import { lintLibrary } from "../shared/content/lint";
import { loadBlocklist, loadDeckFiles } from "../shared/content/library";
import { toEnginePrompt } from "../shared/content/schema";

const CLI_FLAG = { LAUNCH: "--launch" } as const;

function printIssues(issues: readonly Issue[]): void {
  for (const issue of issues) {
    const label = issue.severity === SEVERITY.ERROR ? "error  " : "warning";
    console.log(`  ${label} ${issue.code.padEnd(28)} ${issue.where}: ${issue.message}`);
  }
}

function main(): number {
  const launch = process.argv.includes(CLI_FLAG.LAUNCH);
  const files = loadDeckFiles();
  const prompts = files.flatMap((file) => file.prompts.map((prompt) => toEnginePrompt(file.deck, prompt)));

  console.log(formatBalanceReport(prompts));
  const issues = lintLibrary(files, loadBlocklist());
  if (launch) issues.push(...checkLaunchReadiness(prompts));

  const errors = issues.filter((issue) => issue.severity === SEVERITY.ERROR);
  if (issues.length > 0) {
    console.log(`\n${errors.length} error(s), ${issues.length - errors.length} warning(s):`);
    printIssues(issues);
  }
  console.log(errors.length === 0 ? `\nContent OK${launch ? " (launch gates)" : ""}.` : "\nContent check FAILED.");
  return errors.length === 0 ? 0 : 1;
}

process.exitCode = main();
