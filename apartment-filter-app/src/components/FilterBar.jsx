import React from "react";
import FilterChip from "./FilterChip";
import { filterKey } from "../utils/filters";
import "./FilterBar.css";

const GROUP_LABELS = {
  amenity: "Amenities",
  country: "Country",
  rating: "Rating",
};

/**
 * The cohesive filter bar. Chips are grouped logically (amenities, countries,
 * ratings) but read as one bar. "Clear All" only shows when a filter is active.
 */
function FilterBar({ chips, activeKeys, onToggle, onClearAll }) {
  const hasActive = activeKeys.size > 0;
  const order = ["amenity", "country", "rating"];

  return (
    <section
      className="filter-bar"
      aria-label="Filter apartments"
      data-testid="filter-bar"
    >
      <div className="filter-bar-head">
        <span className="title">Filter results</span>
        {hasActive && (
          <button
            type="button"
            className="clear-all"
            data-testid="clear-all"
            onClick={onClearAll}
          >
            Clear All
          </button>
        )}
      </div>

      <div className="filter-groups">
        {order.map((type) => {
          const group = chips[type];
          if (!group || group.length === 0) return null;
          return (
            <div className="filter-group" key={type}>
              <div className="group-label">{GROUP_LABELS[type]}</div>
              <div className="chip-row">
                {group.map((chip) => (
                  <FilterChip
                    key={filterKey(chip.type, chip.value)}
                    chip={chip}
                    active={activeKeys.has(filterKey(chip.type, chip.value))}
                    onToggle={onToggle}
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export default FilterBar;
