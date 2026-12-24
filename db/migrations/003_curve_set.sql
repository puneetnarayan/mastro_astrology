-- A set of forecast curves: what to calculate, with the birth data and settings used. The curves are calculated again when opened.
CREATE TABLE curve_set (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chart_id uuid NOT NULL REFERENCES chart(id) ON DELETE CASCADE,
  name text NOT NULL,
  -- See curveRunSchema in lib/astro/curves.ts
  run jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX curve_set_chart_id ON curve_set (chart_id, created_at);
