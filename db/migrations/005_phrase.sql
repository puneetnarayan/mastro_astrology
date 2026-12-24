-- The owner's own interpretation texts and keywords, which replace the standard ones.
CREATE TABLE phrase (
  -- See standard() in lib/interpret/engine.ts
  key text NOT NULL,
  lang text NOT NULL,
  body text NOT NULL,
  words jsonb NOT NULL,
  PRIMARY KEY (key, lang)
);
