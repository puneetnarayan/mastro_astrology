-- The app has one language, so a text is found by its key alone. Dropping the column also drops the old primary key.
ALTER TABLE phrase DROP COLUMN lang;
ALTER TABLE phrase ADD PRIMARY KEY (key);
