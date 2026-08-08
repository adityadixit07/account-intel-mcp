import React from "react";

/**
 * A single toggleable filter chip.
 *
 * `data-testid` is mandatory for automated tests and follows the
 * `filter-chip-{label}` convention (label lowercased, spaces -> hyphens),
 * e.g. filter-chip-wifi, filter-chip-central-location, filter-chip-3.
 */
function FilterChip({ chip, active, onToggle }) {
  return (
    <button
      type="button"
      className={`chip${active ? " chip--active" : ""}`}
      aria-pressed={active}
      data-testid={chip.testId}
      onClick={() => onToggle(chip)}
    >
      {chip.display}
    </button>
  );
}

export default FilterChip;
