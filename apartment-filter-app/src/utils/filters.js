/**
 * Pure helpers for the smart filter-chip system.
 *
 * All of this runs on the frontend against the already-loaded list — nothing
 * here makes network calls. Chips are generated from what's actually present in
 * the results, and applying filters just narrows the in-memory list.
 */

export const FILTER_TYPES = {
  AMENITY: "amenity",
  COUNTRY: "country",
  RATING: "rating",
};

const RATING_THRESHOLDS = [3, 4, 5];

/** Country is always the last comma-separated segment of the address. */
export function countryOf(apartment) {
  const parts = String(apartment.address).split(",");
  return parts[parts.length - 1].trim();
}

/**
 * data-testid slug: lowercase, trimmed, spaces collapsed to single hyphens.
 * e.g. "Central Location" -> "central-location", "WiFi" -> "wifi".
 */
export function slugify(label) {
  return String(label).toLowerCase().trim().replace(/\s+/g, "-");
}

/** A filter is uniquely identified by "<type>:<value>". */
export function filterKey(type, value) {
  return `${type}:${value}`;
}

function uniqueSorted(values) {
  return Array.from(new Set(values)).sort((a, b) =>
    String(a).localeCompare(String(b))
  );
}

/**
 * Build the chip groups relevant to the loaded apartments.
 * - amenity: every amenity present on at least one listing
 * - country: every unique country present
 * - rating: an "N+" threshold only if at least one listing meets it
 *
 * Each chip: { type, value, label, display, testId }.
 * `label` drives the data-testid; `display` is what the user reads.
 */
export function buildChips(apartments) {
  const amenities = uniqueSorted(
    apartments.flatMap((apt) => apt.amenities || [])
  ).map((amenity) => ({
    type: FILTER_TYPES.AMENITY,
    value: amenity,
    label: amenity,
    display: amenity,
    testId: `filter-chip-${slugify(amenity)}`,
  }));

  const countries = uniqueSorted(apartments.map(countryOf)).map((country) => ({
    type: FILTER_TYPES.COUNTRY,
    value: country,
    label: country,
    display: country,
    testId: `filter-chip-${slugify(country)}`,
  }));

  const ratings = RATING_THRESHOLDS.filter((threshold) =>
    apartments.some((apt) => apt.rating >= threshold)
  ).map((threshold) => ({
    type: FILTER_TYPES.RATING,
    value: threshold,
    // Display shows "Rating 3+"; the data-testid uses just the number -> filter-chip-3.
    label: String(threshold),
    display: `Rating ${threshold}+`,
    testId: `filter-chip-${slugify(String(threshold))}`,
  }));

  return { amenity: amenities, country: countries, rating: ratings };
}

/** Does a single apartment satisfy one filter? */
export function matchesFilter(apartment, type, value) {
  switch (type) {
    case FILTER_TYPES.AMENITY:
      return (apartment.amenities || []).includes(value);
    case FILTER_TYPES.COUNTRY:
      return countryOf(apartment) === value;
    case FILTER_TYPES.RATING:
      return apartment.rating >= Number(value);
    default:
      return true;
  }
}

/**
 * Narrow the list to apartments matching EVERY active filter (AND semantics).
 * `activeKeys` is a Set of "<type>:<value>" strings.
 */
export function applyFilters(apartments, activeKeys) {
  if (!activeKeys || activeKeys.size === 0) return apartments;
  return apartments.filter((apt) =>
    Array.from(activeKeys).every((key) => {
      const sep = key.indexOf(":");
      const type = key.slice(0, sep);
      const value = key.slice(sep + 1);
      return matchesFilter(apt, type, value);
    })
  );
}
