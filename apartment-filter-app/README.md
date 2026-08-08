# Apartment Filter App

A small React (Create React App) project that renders a **Featured Apartments**
home page with a bar of **smart filter chips** above the listing cards.

This is a self-contained frontend project living in its own folder inside the
repository. It is independent of the MCP server in `src/`.

## Run it

```bash
cd apartment-filter-app
npm install
npm start        # dev server at http://localhost:3000
npm run build    # production build
```

## What it does

When the apartment list loads, the app analyzes what's available and generates
filter chips automatically — you only see chips that are relevant to the current
results:

- **Amenities** — one chip per amenity present on at least one listing
  (WiFi, Pool, Central Location, …).
- **Country** — one chip per unique country, extracted as the **last**
  comma-separated segment of each address.
- **Rating** — `Rating 3+`, `Rating 4+`, `Rating 5+`, but a threshold only
  appears if at least one listing actually meets it.

Chips are grouped logically (amenities, countries, ratings) but read as one
cohesive bar. Each chip is a toggle: click to apply, click again to remove.
Selecting several chips narrows the results with **AND** semantics — a listing
must match *every* active filter. A **Clear All** button appears only while at
least one filter is active.

All filtering happens on the frontend against the already-loaded list — changing
filters never triggers a new API call; cards are just shown or hidden.

## Automated-test hooks

Every chip carries a `data-testid` of the form `filter-chip-{label}`, where
`label` is the chip's label lowercased with spaces converted to hyphens:

| Chip | `data-testid` |
| --- | --- |
| WiFi | `filter-chip-wifi` |
| Central Location | `filter-chip-central-location` |
| Rating 3+ | `filter-chip-3` |

## Structure

```
src/
  App.js / App.css          app shell + header
  pages/
    HomePage.jsx / .css     hero, chip bar, and listing grid; owns filter state
  components/
    FilterBar.jsx / .css    grouped chip bar + "Clear All"
    FilterChip.jsx          a single toggleable chip (data-testid lives here)
    ApartmentCard.jsx / .css a listing card
  services/
    apartments.js           listing data (stands in for the API)
  utils/
    filters.js              pure chip-generation + filtering logic
```
