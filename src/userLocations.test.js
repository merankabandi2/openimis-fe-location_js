import { describe, expect, it } from "vitest";

import { userLocationsKey } from "./userLocations";

describe("userLocationsKey", () => {
  it("keeps regions at level 0 and districts at level 1 in the full tree", () => {
    expect(userLocationsKey(["R", "D", "W", "V"], 0)).toBe("userL0s");
    expect(userLocationsKey(["R", "D", "W", "V"], 1)).toBe("userL1s");
  });

  it("gives the districts to level 0 of a tree that starts at the district", () => {
    expect(userLocationsKey(["D", "W", "V"], 0)).toBe("userL1s");
    expect(userLocationsKey(["D", "W", "V"], 1)).toBeNull();
  });

  it("has no list below the district, and uses the full tree without a configured list", () => {
    expect(userLocationsKey(["R", "D", "W", "V"], 2)).toBeNull();
    expect(userLocationsKey(undefined, 1)).toBe("userL1s");
  });
});
