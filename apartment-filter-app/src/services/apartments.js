/**
 * Apartment listings data (stands in for the listings API response).
 *
 * Each apartment has:
 *   - id          stable key
 *   - name        display title
 *   - address     free-form; the COUNTRY is always the last comma-separated part
 *   - rating      numeric guest rating (0–5)
 *   - amenities   amenity labels present at the property
 *   - accent      gradient + emoji used for the placeholder photo
 *
 * The filter chips are generated dynamically from whatever is present here, so
 * editing this list automatically changes which chips appear.
 */
const APARTMENTS = [
  {
    id: 1,
    name: "Ski-in/Ski-out Chalet",
    address: "12 Alpine Way, Zermatt, Switzerland",
    rating: 4.8,
    amenities: ["WiFi", "Fireplace", "Ski Access", "Kitchen", "Parking"],
    accent: { from: "#e0eafc", to: "#cfdef3", emoji: "🏔️" },
  },
  {
    id: 2,
    name: "Secluded Beach Bungalow",
    address: "8 Palm Grove, Nusa Dua, Indonesia",
    rating: 4.9,
    amenities: ["WiFi", "Pool", "Beach Access", "Air Conditioning"],
    accent: { from: "#f6d365", to: "#fda085", emoji: "🏝️" },
  },
  {
    id: 3,
    name: "Sunny Seaside Apartment",
    address: "27 Promenade des Anglais, Nice, France",
    rating: 4.2,
    amenities: ["WiFi", "Balcony", "Kitchen", "Central Location"],
    accent: { from: "#fddb92", to: "#d1fdff", emoji: "🌅" },
  },
  {
    id: 4,
    name: "Rustic Mountain Cabin",
    address: "5 Pine Ridge Rd, Aspen, United States",
    rating: 3.6,
    amenities: ["Fireplace", "Parking", "Hot Tub", "Pet Friendly"],
    accent: { from: "#c1dfc4", to: "#deecdd", emoji: "🌲" },
  },
  {
    id: 5,
    name: "Modern City Loft",
    address: "44 Kreuzberg Strasse, Berlin, Germany",
    rating: 4.5,
    amenities: ["WiFi", "Gym", "Central Location", "Kitchen"],
    accent: { from: "#a1c4fd", to: "#c2e9fb", emoji: "🏙️" },
  },
  {
    id: 6,
    name: "Cozy Lakeview Cottage",
    address: "3 Frankton Rd, Queenstown, New Zealand",
    rating: 5.0,
    amenities: ["WiFi", "Fireplace", "Beach Access", "Parking"],
    accent: { from: "#84fab0", to: "#8fd3f4", emoji: "🛶" },
  },
  {
    id: 7,
    name: "Downtown Studio",
    address: "101 Mitte Platz, Berlin, Germany",
    rating: 3.9,
    amenities: ["WiFi", "Central Location", "Washer"],
    accent: { from: "#e2d1c3", to: "#fdfcfb", emoji: "🚪" },
  },
  {
    id: 8,
    name: "Tropical Villa",
    address: "19 Lagoon Drive, Nusa Dua, Indonesia",
    rating: 4.7,
    amenities: ["Pool", "WiFi", "Air Conditioning", "Beach Access", "Pet Friendly"],
    accent: { from: "#f093fb", to: "#f5576c", emoji: "🌴" },
  },
  {
    id: 9,
    name: "Alpine Retreat",
    address: "77 Gornergrat Path, Zermatt, Switzerland",
    rating: 4.1,
    amenities: ["Ski Access", "Fireplace", "Hot Tub", "Kitchen"],
    accent: { from: "#c9d6ff", to: "#e2e2e2", emoji: "⛷️" },
  },
  {
    id: 10,
    name: "Riverside Flat",
    address: "6 Quai des Deux Emmanuel, Nice, France",
    rating: 3.4,
    amenities: ["WiFi", "Balcony", "Central Location"],
    accent: { from: "#a8edea", to: "#fed6e3", emoji: "🌊" },
  },
  {
    id: 11,
    name: "Luxury Penthouse",
    address: "1 Summit Blvd, Aspen, United States",
    rating: 4.9,
    amenities: ["WiFi", "Pool", "Gym", "Hot Tub", "Parking", "Central Location"],
    accent: { from: "#fbc2eb", to: "#a6c1ee", emoji: "✨" },
  },
  {
    id: 12,
    name: "Garden Guesthouse",
    address: "22 Shotover St, Queenstown, New Zealand",
    rating: 4.3,
    amenities: ["WiFi", "Pet Friendly", "Kitchen", "Washer", "Parking"],
    accent: { from: "#d4fc79", to: "#96e6a1", emoji: "🌿" },
  },
];

/** Simulates fetching the listings. Returns a copy so callers can't mutate the source. */
export function getApartments() {
  return APARTMENTS.map((apt) => ({ ...apt, amenities: [...apt.amenities] }));
}

export default APARTMENTS;
