import { DEFAULT_LOCATION_TYPES } from "./constants";

// Store keys of the user's own locations: regions under `userL0s`, districts under `userL1s`,
// whatever position those types have in the configured tree.
const USER_LOCATIONS_BY_TYPE = { R: "userL0s", D: "userL1s" };

// Key of `state.loc` holding the user's own locations for a picker level of a tree made of
// `locationTypes` (top first); null when the user's locations are not kept for that type.
export function userLocationsKey(locationTypes, locationLevel) {
  const types = Array.isArray(locationTypes) && locationTypes.length ? locationTypes : DEFAULT_LOCATION_TYPES;
  return USER_LOCATIONS_BY_TYPE[types[locationLevel]] ?? null;
}
