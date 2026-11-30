require("dotenv").config();

const { db } = require("../src/config");

async function getTableColumns(tableName) {
  const [columns] = await db.execute(
    `
      SELECT COLUMN_NAME, EXTRA
      FROM information_schema.columns
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = ?
    `,
    [tableName]
  );

  return new Map(columns.map((column) => [column.COLUMN_NAME, column.EXTRA]));
}

async function hasIndex(tableName, indexName) {
  const [indexes] = await db.execute(
    `
      SELECT INDEX_NAME
      FROM information_schema.statistics
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = ?
        AND INDEX_NAME = ?
      LIMIT 1
    `,
    [tableName, indexName]
  );

  return indexes.length > 0;
}

async function hasConstraint(tableName, constraintName) {
  const [constraints] = await db.execute(
    `
      SELECT CONSTRAINT_NAME
      FROM information_schema.table_constraints
      WHERE CONSTRAINT_SCHEMA = DATABASE()
        AND TABLE_NAME = ?
        AND CONSTRAINT_NAME = ?
      LIMIT 1
    `,
    [tableName, constraintName]
  );

  return constraints.length > 0;
}

async function ensureFriendshipPairSchema() {
  let columns = await getTableColumns("friendships");

  if (
    (columns.get("pair_low_id") || "").includes("GENERATED") ||
    (columns.get("pair_high_id") || "").includes("GENERATED")
  ) {
    throw new Error(
      "Friendship pair columns use unsupported generated columns; migrate them to regular columns before initialization"
    );
  }

  if (!columns.has("pair_low_id")) {
    await db.execute(
      "ALTER TABLE friendships ADD COLUMN pair_low_id INT NULL"
    );
  }

  if (!columns.has("pair_high_id")) {
    await db.execute(
      "ALTER TABLE friendships ADD COLUMN pair_high_id INT NULL"
    );
  }

  await db.execute(`
    UPDATE friendships
    SET pair_low_id = LEAST(requester_id, receiver_id),
        pair_high_id = GREATEST(requester_id, receiver_id)
    WHERE pair_low_id IS NULL OR pair_high_id IS NULL
  `);
  await db.execute(
    "ALTER TABLE friendships MODIFY COLUMN pair_low_id INT NOT NULL"
  );
  await db.execute(
    "ALTER TABLE friendships MODIFY COLUMN pair_high_id INT NOT NULL"
  );

  if (!(await hasIndex("friendships", "uq_friendships_user_pair"))) {
    await db.execute(
      "ALTER TABLE friendships ADD UNIQUE KEY uq_friendships_user_pair (pair_low_id, pair_high_id)"
    );
  }

  if (!(await hasConstraint("friendships", "chk_friendships_distinct_users"))) {
    await db.execute(`
      ALTER TABLE friendships
      ADD CONSTRAINT chk_friendships_distinct_users
      CHECK (requester_id <> receiver_id)
    `);
  }

  if (!(await hasConstraint("friendships", "chk_friendships_canonical_pair"))) {
    await db.execute(`
      ALTER TABLE friendships
      ADD CONSTRAINT chk_friendships_canonical_pair
      CHECK (
        pair_low_id = LEAST(requester_id, receiver_id)
        AND pair_high_id = GREATEST(requester_id, receiver_id)
      )
    `);
  }
}

async function ensureVotingOptionFinalizationSchema() {
  const columns = await getTableColumns("activity_time_options");
  const finalizationColumnExtra = columns.get("finalized_activity_id") || "";

  if (finalizationColumnExtra.includes("GENERATED")) {
    throw new Error(
      "Voting finalization uses an unsupported generated column; migrate finalized_activity_id to a regular column before initialization"
    );
  }

  if (!columns.has("finalized_activity_id")) {
    await db.execute(
      "ALTER TABLE activity_time_options ADD COLUMN finalized_activity_id INT NULL"
    );
    await db.execute(`
      UPDATE activity_time_options
      SET finalized_activity_id =
        CASE WHEN finalized_at IS NULL THEN NULL ELSE activity_id END
    `);
  }

  if (!(await hasIndex(
    "activity_time_options",
    "uq_activity_time_finalized_activity"
  ))) {
    await db.execute(
      "ALTER TABLE activity_time_options ADD UNIQUE KEY uq_activity_time_finalized_activity (finalized_activity_id)"
    );
  }

  if (
    !(await hasConstraint(
      "activity_time_options",
      "chk_activity_time_finalization"
    ))
  ) {
    await db.execute(`
      ALTER TABLE activity_time_options
      ADD CONSTRAINT chk_activity_time_finalization
      CHECK (
        (finalized_at IS NULL AND finalized_activity_id IS NULL)
        OR
        (finalized_at IS NOT NULL AND finalized_activity_id = activity_id)
      )
    `);
  }
}

async function createUsrTbl() {
  try {
    await db.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password_hash VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS activities (
        id INT AUTO_INCREMENT PRIMARY KEY,
        organizer_id INT NOT NULL,
        name VARCHAR(255) NOT NULL,
        description TEXT NULL,
        goal TEXT NOT NULL,
        location VARCHAR(255) NOT NULL,
        latitude DECIMAL(10, 7) NOT NULL,
        longitude DECIMAL(10, 7) NOT NULL,
        scheduled_at DATETIME NULL,
        status ENUM('pending', 'scheduled', 'completed') NOT NULL DEFAULT 'pending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_activities_organizer
          FOREIGN KEY (organizer_id) REFERENCES users(id)
          ON DELETE CASCADE
      )
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS friendships (
        id INT AUTO_INCREMENT PRIMARY KEY,
        requester_id INT NOT NULL,
        receiver_id INT NOT NULL,
        status ENUM('pending', 'accepted', 'declined') NOT NULL DEFAULT 'pending',
        pair_low_id INT NOT NULL,
        pair_high_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_friendships_requester
          FOREIGN KEY (requester_id) REFERENCES users(id)
          ON DELETE CASCADE,
        CONSTRAINT fk_friendships_receiver
          FOREIGN KEY (receiver_id) REFERENCES users(id)
          ON DELETE CASCADE,
        UNIQUE KEY uq_friendships_user_pair (pair_low_id, pair_high_id),
        KEY idx_friendships_receiver_status (receiver_id, status),
        CONSTRAINT chk_friendships_distinct_users
          CHECK (requester_id <> receiver_id),
        CONSTRAINT chk_friendships_canonical_pair
          CHECK (
            pair_low_id = LEAST(requester_id, receiver_id)
            AND pair_high_id = GREATEST(requester_id, receiver_id)
          )
      )
    `);

    await ensureFriendshipPairSchema();

    await db.execute(`
      CREATE TABLE IF NOT EXISTS activity_participants (
        id INT AUTO_INCREMENT PRIMARY KEY,
        activity_id INT NOT NULL,
        user_id INT NOT NULL,
        status ENUM('pending', 'accepted', 'declined') NOT NULL DEFAULT 'pending',
        completed_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_activity_participants_activity
          FOREIGN KEY (activity_id) REFERENCES activities(id)
          ON DELETE CASCADE,
        CONSTRAINT fk_activity_participants_user
          FOREIGN KEY (user_id) REFERENCES users(id)
          ON DELETE CASCADE,
        UNIQUE KEY uq_activity_participants_activity_user (activity_id, user_id),
        KEY idx_activity_participants_user_status (user_id, status)
      )
    `);

    await db.execute(`
      CREATE TABLE IF NOT EXISTS activity_time_options (
        id INT AUTO_INCREMENT PRIMARY KEY,
        activity_id INT NOT NULL,
        scheduled_at DATETIME NOT NULL,
        finalized_at DATETIME NULL,
        finalized_activity_id INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_activity_time_options_activity
          FOREIGN KEY (activity_id) REFERENCES activities(id)
          ON DELETE CASCADE,
        UNIQUE KEY uq_activity_time_option_time (activity_id, scheduled_at),
        UNIQUE KEY uq_activity_time_finalized_activity (finalized_activity_id),
        UNIQUE KEY uq_activity_time_option_activity_id (activity_id, id),
        CONSTRAINT chk_activity_time_finalization
          CHECK (
            (finalized_at IS NULL AND finalized_activity_id IS NULL)
            OR
            (finalized_at IS NOT NULL AND finalized_activity_id = activity_id)
          )
      )
    `);

    await ensureVotingOptionFinalizationSchema();

    await db.execute(`
      CREATE TABLE IF NOT EXISTS activity_time_votes (
        id INT AUTO_INCREMENT PRIMARY KEY,
        activity_id INT NOT NULL,
        option_id INT NOT NULL,
        user_id INT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_activity_time_votes_option
          FOREIGN KEY (activity_id, option_id)
          REFERENCES activity_time_options(activity_id, id)
          ON DELETE CASCADE,
        CONSTRAINT fk_activity_time_votes_user
          FOREIGN KEY (user_id) REFERENCES users(id)
          ON DELETE CASCADE,
        UNIQUE KEY uq_activity_time_vote_user (activity_id, user_id),
        KEY idx_activity_time_votes_option (option_id)
      )
    `);

    console.log("Users, activities, friendships, participants, and voting tables ready");

  } catch (err) {

    console.error("Failed to initialize database tables:", err);
    process.exitCode = 1;
  } finally {
    
    await db.end();
  }
}

createUsrTbl();