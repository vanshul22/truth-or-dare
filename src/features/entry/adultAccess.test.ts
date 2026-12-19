import { describe, expect, it } from "vitest";
import { hasAdultAccess } from "./adultAccess";
import { ADULT_ACCESS_VALUE, QUERY } from "./constants";
import { WIZARD_STEP, wizardSteps } from "./wizard";

describe("adult access", () => {
  it("is on only with the exact private parameter", () => {
    expect(hasAdultAccess(`?${QUERY.ADULT_ACCESS}=${ADULT_ACCESS_VALUE}`)).toBe(true);
    expect(hasAdultAccess(`?x=1&${QUERY.ADULT_ACCESS}=${ADULT_ACCESS_VALUE}`)).toBe(true);
    expect(hasAdultAccess("")).toBe(false);
    expect(hasAdultAccess(`?${QUERY.ADULT_ACCESS}=0`)).toBe(false);
    expect(hasAdultAccess(`?${QUERY.ADULT_ACCESS}`)).toBe(false);
    expect(hasAdultAccess("?adult=1")).toBe(false);
  });

  it("only offers the audience step to visitors with access", () => {
    expect(wizardSteps(false)).not.toContain(WIZARD_STEP.AUDIENCE);
    expect(wizardSteps(true)).toContain(WIZARD_STEP.AUDIENCE);
    expect(wizardSteps(false)).toHaveLength(wizardSteps(true).length - 1);
  });
});
