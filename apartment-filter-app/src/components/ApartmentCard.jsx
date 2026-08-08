import React from "react";
import { countryOf } from "../utils/filters";
import "./ApartmentCard.css";

/** A single apartment listing card. */
function ApartmentCard({ apartment }) {
  const country = countryOf(apartment);
  const street = apartment.address
    .slice(0, apartment.address.length - country.length)
    .replace(/,\s*$/, "");

  return (
    <article className="card" data-testid={`apartment-card-${apartment.id}`}>
      <div
        className="card-photo"
        style={{
          background: `linear-gradient(135deg, ${apartment.accent.from}, ${apartment.accent.to})`,
        }}
        aria-hidden="true"
      >
        {apartment.accent.emoji}
      </div>
      <div className="card-body">
        <div className="card-title-row">
          <h3 className="card-title">{apartment.name}</h3>
          <span className="rating">★ {apartment.rating.toFixed(1)}</span>
        </div>
        <p className="card-address">
          <span className="pin" aria-hidden="true">
            📍
          </span>
          {street}, <span className="card-country">{country}</span>
        </p>
        <div className="amenity-tags">
          {apartment.amenities.map((amenity) => (
            <span className="amenity-tag" key={amenity}>
              {amenity}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}

export default ApartmentCard;
