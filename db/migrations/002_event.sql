-- An event: the wheels, date and place compared with a saved chart.
CREATE TABLE event (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chart_id uuid NOT NULL REFERENCES chart(id) ON DELETE CASCADE,
  name text NOT NULL,
  -- See setupSchema in lib/server/store.ts
  setup jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX event_chart_id ON event (chart_id, created_at);
