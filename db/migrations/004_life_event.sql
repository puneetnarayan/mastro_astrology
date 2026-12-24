-- Past events of a person, used to test the event questions against chance.
CREATE TABLE life_event (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  chart_id uuid NOT NULL REFERENCES chart(id) ON DELETE CASCADE,
  -- See QUESTIONS in lib/astro/questions.ts
  question text NOT NULL,
  on_date date NOT NULL,
  note text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX life_event_chart_id ON life_event (chart_id, on_date);
