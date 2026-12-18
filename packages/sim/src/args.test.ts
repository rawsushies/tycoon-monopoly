import { describe, expect, it } from "vitest";
import { parseCliArgs } from "./args";
import { DEFAULT_MAX_STEPS } from "./match";

describe("parseCliArgs", () => {
  it("has sensible defaults", () => {
    expect(parseCliArgs([])).toEqual({
      games: 200,
      players: 4,
      levels: ["normal"],
      seed: 1,
      maxSteps: DEFAULT_MAX_STEPS,
      json: false,
      rotate: undefined,
      compare: false,
      set: [],
      help: false,
    });
  });

  it("accepts a known --map id and rejects unknown ones", () => {
    expect(parseCliArgs(["--map", "sunny-metro"]).map).toBe("sunny-metro");
    expect(() => parseCliArgs(["--map", "nowhere"])).toThrow(/unknown map/);
  });

  it("parses every option and drops pnpm's literal --", () => {
    const o = parseCliArgs([
      "--",
      "--games",
      "1000",
      "--players",
      "4",
      "--levels",
      "normal, normal,HARD,easy",
      "--seed",
      "7",
      "--max-steps",
      "500",
      "--json",
      "--no-rotate",
    ]);
    expect(o).toMatchObject({
      games: 1000,
      players: 4,
      levels: ["normal", "normal", "hard", "easy"],
      seed: 7,
      maxSteps: 500,
      json: true,
      rotate: false,
    });
    expect(parseCliArgs(["--rotate"]).rotate).toBe(true);
    expect(parseCliArgs(["-h"]).help).toBe(true);
    expect(parseCliArgs(["--compare", "--set", "a=1", "--set", "2.b=2"])).toMatchObject({ compare: true, set: ["a=1", "2.b=2"] });
    // In compare mode a 4-level list is fine even though the default is checked per player count.
    expect(parseCliArgs(["--compare", "--players", "2", "--levels", "easy,normal,hard"]).compare).toBe(true);
  });

  it("rejects bad input", () => {
    expect(() => parseCliArgs(["--games", "0"])).toThrow(/games/);
    expect(() => parseCliArgs(["--games", "abc"])).toThrow(/games/);
    expect(() => parseCliArgs(["--players", "5"])).toThrow(/players/);
    expect(() => parseCliArgs(["--levels", "normal,godlike"])).toThrow(/godlike/);
    expect(() => parseCliArgs(["--players", "2", "--levels", "easy,normal,hard"])).toThrow(
      /levels/,
    );
    expect(() => parseCliArgs(["--bogus"])).toThrow();
    expect(() => parseCliArgs(["--force-zone", "farm"])).toThrow(/farm/);
  });

  it("parses --force-zone", () => {
    expect(parseCliArgs(["--force-zone", "industrial"]).forceZone).toBe("industrial");
    expect(parseCliArgs([]).forceZone).toBeUndefined();
  });
});
