CREATE TABLE marks (
  id TEXT PRIMARY KEY, x INTEGER NOT NULL, y INTEGER NOT NULL,
  name TEXT NOT NULL, message TEXT NOT NULL, art TEXT NOT NULL,
  owner TEXT NOT NULL, created INTEGER NOT NULL,
  sample INTEGER NOT NULL DEFAULT 0, network TEXT NOT NULL DEFAULT '',
  UNIQUE(x,y), CHECK(x>=0 AND x<40 AND y>=0 AND y<30)
);
CREATE TABLE reports (
  mark TEXT NOT NULL REFERENCES marks(id) ON DELETE CASCADE,
  reporter TEXT NOT NULL, created INTEGER NOT NULL, PRIMARY KEY(mark,reporter)
);
CREATE TABLE limits (identity TEXT PRIMARY KEY, posted INTEGER NOT NULL);
CREATE INDEX limits_posted ON limits(posted);
CREATE INDEX marks_created ON marks(created,id);
CREATE TABLE wall_state (id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL);
INSERT INTO wall_state VALUES (1,0);

-- Both rate-limit checking and reservation happen atomically with insertion.
CREATE TRIGGER marks_cooldown BEFORE INSERT ON marks WHEN NEW.sample=0 BEGIN
  SELECT RAISE(ABORT, 'graffiti_cooldown') WHERE EXISTS (
    SELECT 1 FROM limits WHERE identity IN (NEW.owner, NEW.network) AND posted > NEW.created-30000
  );
END;
CREATE TRIGGER marks_posted AFTER INSERT ON marks BEGIN
  UPDATE wall_state SET revision=revision+1 WHERE id=1;
  INSERT INTO limits SELECT NEW.owner,NEW.created WHERE NEW.sample=0
    ON CONFLICT(identity) DO UPDATE SET posted=excluded.posted;
  INSERT INTO limits SELECT NEW.network,NEW.created WHERE NEW.sample=0
    ON CONFLICT(identity) DO UPDATE SET posted=excluded.posted;
  DELETE FROM limits WHERE posted < NEW.created-86400000;
END;
CREATE TRIGGER marks_removed AFTER DELETE ON marks BEGIN
  UPDATE wall_state SET revision=revision+1 WHERE id=1;
END;
