-- PostgreSQL 18 + PostGIS 3.7 schema for TorobVilla spatial & multi-platform catalog
CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS canonical_villas (
  id UUID PRIMARY KEY DEFAULT uuidv7(),
  public_id TEXT UNIQUE NOT NULL,
  canonical_title TEXT NOT NULL,
  subregion TEXT NOT NULL,
  micro_location TEXT NOT NULL,
  bedrooms SMALLINT NOT NULL,
  building_area_sqm INTEGER NOT NULL,
  land_area_sqm INTEGER NOT NULL,
  bayesian_rating NUMERIC(4, 3) NOT NULL,
  merged_reviews_count INTEGER NOT NULL DEFAULT 0,
  dino_match_score NUMERIC(4, 3) NOT NULL DEFAULT 1.0,
  double_booking_risk BOOLEAN NOT NULL DEFAULT FALSE,
  centroid GEOGRAPHY(Point, 4326) NOT NULL,
  estimated_footprint GEOGRAPHY(Geometry, 4326) NOT NULL,
  footprint_area_sqm DOUBLE PRECISION NOT NULL,
  uncertainty_reduction_pct NUMERIC(5, 2) NOT NULL,
  distance_to_freeway_m INTEGER NOT NULL,
  intersects_unpaved_osm_way BOOLEAN NOT NULL DEFAULT FALSE,
  claims_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  home_truths_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  photos_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_canonical_villas_centroid_gist
  ON canonical_villas USING GIST (centroid);

CREATE INDEX IF NOT EXISTS idx_canonical_villas_footprint_gist
  ON canonical_villas USING GIST (estimated_footprint);

CREATE TABLE IF NOT EXISTS platform_offers (
  id UUID PRIMARY KEY DEFAULT uuidv7(),
  canonical_villa_id UUID NOT NULL REFERENCES canonical_villas(id) ON DELETE CASCADE,
  platform TEXT NOT NULL CHECK (platform IN ('jajiga', 'otaghak', 'jabama', 'shab')),
  platform_offer_id TEXT UNIQUE NOT NULL,
  raw_title TEXT NOT NULL,
  source_url TEXT NOT NULL,
  advertised_base_night_toman BIGINT NOT NULL,
  weekday_night_toman BIGINT NOT NULL,
  weekend_night_toman BIGINT NOT NULL,
  multi_night_discount_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  base_capacity SMALLINT NOT NULL,
  max_capacity SMALLINT NOT NULL,
  extra_guest_fee_toman BIGINT NOT NULL DEFAULT 0,
  guest_fee_pct NUMERIC(5, 2) NOT NULL DEFAULT 0,
  complaint_window_hours SMALLINT NOT NULL,
  weekend_available BOOLEAN NOT NULL DEFAULT TRUE,
  obfuscated_point GEOGRAPHY(Point, 4326) NOT NULL,
  obfuscation_radius_m INTEGER NOT NULL,
  uncertainty_circle GEOGRAPHY(Polygon, 4326) GENERATED ALWAYS AS (
    ST_Buffer(obfuscated_point, obfuscation_radius_m)::geography
  ) STORED,
  UNIQUE (canonical_villa_id, platform)
);

CREATE INDEX IF NOT EXISTS idx_platform_offers_circle_gist
  ON platform_offers USING GIST (uncertainty_circle);
