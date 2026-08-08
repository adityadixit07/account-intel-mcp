import React, { useMemo, useState } from "react";
import { getApartments } from "../services/apartments";
import { buildChips, applyFilters, filterKey } from "../utils/filters";
import FilterBar from "../components/FilterBar";
import ApartmentCard from "../components/ApartmentCard";
import "./HomePage.css";

function HomePage() {
  // The already-loaded listings. Filtering happens entirely on the frontend
  // against this list — toggling chips never triggers a new API call.
  const apartments = useMemo(() => getApartments(), []);

  // Chips are generated once from what's actually available in the results.
  const chips = useMemo(() => buildChips(apartments), [apartments]);

  // Active filters as a Set of "<type>:<value>" keys.
  const [activeKeys, setActiveKeys] = useState(() => new Set());

  const visible = useMemo(
    () => applyFilters(apartments, activeKeys),
    [apartments, activeKeys]
  );

  function toggleChip(chip) {
    const key = filterKey(chip.type, chip.value);
    setActiveKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  function clearAll() {
    setActiveKeys(new Set());
  }

  return (
    <>
      <section className="hero">
        <h1 className="hero-title">Find Your Perfect Stay</h1>
        <p className="hero-subtitle">
          Book unique homes and experiences all over the world
        </p>
      </section>

      <main className="container">
        <h2 className="section-title">Featured Apartments</h2>
        <p className="section-subtitle">Handpicked accommodations, just for you</p>

        <FilterBar
          chips={chips}
          activeKeys={activeKeys}
          onToggle={toggleChip}
          onClearAll={clearAll}
        />

        <p className="result-meta" data-testid="result-count">
          Showing {visible.length} of {apartments.length} apartments
        </p>

        {visible.length > 0 ? (
          <div className="grid">
            {visible.map((apartment) => (
              <ApartmentCard key={apartment.id} apartment={apartment} />
            ))}
          </div>
        ) : (
          <div className="empty-state" data-testid="empty-state">
            <div className="emoji" aria-hidden="true">
              🔍
            </div>
            <p>No apartments match your filters. Try removing a few.</p>
          </div>
        )}
      </main>
    </>
  );
}

export default HomePage;
