const { db } = require("../config");
const friendService = require("./friend.service");

function formatActivity(activity) {
  if (!activity) {
    return null;
  }

  return {
    ...activity,
    latitude: Number(activity.latitude),
    longitude: Number(activity.longitude),
  };
}

async function createActivity(organizerId, activity) {
  const [result] = await db.execute(
    `
      INSERT INTO activities (
        organizer_id,
        name,
        description,
        goal,
        location,
        latitude,
        longitude,
        scheduled_at,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      organizerId,
      activity.name,
      activity.description,
      activity.goal,
      activity.location,
      activity.latitude,
      activity.longitude,
      activity.scheduledAt,
      activity.status,
    ]
  );

  return getActivityById(organizerId, result.insertId);
}

async function getActivitiesForUser(userId) {
  const [rows] = await db.execute(
    `
      SELECT
        a.id,
        a.organizer_id,
        a.name,
        a.description,
        a.goal,
        a.location,
        a.latitude,
        a.longitude,
        a.scheduled_at,
        a.status,
        a.created_at,
        CASE WHEN a.organizer_id = ? THEN 'organizer' ELSE 'participant' END AS role,
        p.status AS participant_status,
        p.completed_at AS participant_completed_at
      FROM activities a
      LEFT JOIN activity_participants p
        ON p.activity_id = a.id
        AND p.user_id = ?
        AND p.status = 'accepted'
      WHERE a.organizer_id = ?
        OR p.user_id = ?
      ORDER BY a.created_at DESC, a.id DESC
    `,
    [userId, userId, userId, userId]
  );

  return rows.map(formatActivity);
}

async function getAccessibleActivityById(userId, activityId) {
  const [rows] = await db.execute(
    `
      SELECT
        a.id,
        a.organizer_id,
        a.name,
        a.description,
        a.goal,
        a.location,
        a.latitude,
        a.longitude,
        a.scheduled_at,
        a.status,
        a.created_at,
        CASE WHEN a.organizer_id = ? THEN 'organizer' ELSE 'participant' END AS role,
        p.status AS participant_status,
        p.completed_at AS participant_completed_at
      FROM activities a
      LEFT JOIN activity_participants p
        ON p.activity_id = a.id
        AND p.user_id = ?
        AND p.status = 'accepted'
      WHERE a.id = ?
        AND (a.organizer_id = ? OR p.user_id = ?)
      LIMIT 1
    `,
    [userId, userId, activityId, userId, userId]
  );

  return formatActivity(rows[0] || null);
}

async function getActivityById(organizerId, activityId) {
  return getAccessibleActivityById(organizerId, activityId);
}

async function inviteUser(organizerId, activityId, inviteeId) {
  const [activities] = await db.execute(
    "SELECT id, organizer_id FROM activities WHERE id = ? LIMIT 1",
    [activityId]
  );

  if (activities.length === 0) {
    return { notFound: true };
  }

  if (Number(activities[0].organizer_id) !== Number(organizerId)) {
    return { forbidden: true };
  }

  if (!(await friendService.areAcceptedFriends(organizerId, inviteeId))) {
    return { notFriend: true };
  }

  const [result] = await db.execute(
    `
      INSERT INTO activity_participants (activity_id, user_id, status)
      VALUES (?, ?, 'pending')
    `,
    [activityId, inviteeId]
  );

  const [participants] = await db.execute(
    `
      SELECT id, activity_id, user_id, status, completed_at, created_at
      FROM activity_participants
      WHERE id = ?
      LIMIT 1
    `,
    [result.insertId]
  );

  return { invitation: participants[0] || null };
}

async function getPendingInvitations(userId) {
  const [rows] = await db.execute(
    `
      SELECT
        p.id AS invitation_id,
        p.status AS invitation_status,
        p.completed_at,
        p.created_at AS invitation_created_at,
        a.id AS activity_id,
        a.name AS activity_name,
        a.description AS activity_description,
        a.goal AS activity_goal,
        a.location AS activity_location,
        a.latitude AS activity_latitude,
        a.longitude AS activity_longitude,
        a.scheduled_at,
        a.status AS activity_status,
        a.organizer_id,
        u.name AS organizer_name,
        u.email AS organizer_email
      FROM activity_participants p
      JOIN activities a ON a.id = p.activity_id
      JOIN users u ON u.id = a.organizer_id
      WHERE p.user_id = ?
        AND p.status = 'pending'
      ORDER BY p.created_at DESC, p.id DESC
    `,
    [userId]
  );

  return rows.map((row) => ({
    id: row.invitation_id,
    status: row.invitation_status,
    completed_at: row.completed_at,
    created_at: row.invitation_created_at,
    activity: {
      id: row.activity_id,
      name: row.activity_name,
      description: row.activity_description,
      goal: row.activity_goal,
      location: row.activity_location,
      latitude: Number(row.activity_latitude),
      longitude: Number(row.activity_longitude),
      scheduled_at: row.scheduled_at,
      status: row.activity_status,
      organizer_id: row.organizer_id,
    },
    organizer: {
      id: row.organizer_id,
      name: row.organizer_name,
      email: row.organizer_email,
    },
  }));
}

async function respondToInvitation(invitationId, userId, status) {
  const [result] = await db.execute(
    `
      UPDATE activity_participants
      SET status = ?
      WHERE id = ?
        AND user_id = ?
        AND status = 'pending'
    `,
    [status, invitationId, userId]
  );

  if (result.affectedRows === 0) {
    const [rows] = await db.execute(
      `
        SELECT id, activity_id, user_id, status, completed_at, created_at
        FROM activity_participants
        WHERE id = ? AND user_id = ?
        LIMIT 1
      `,
      [invitationId, userId]
    );

    return rows.length === 0 ? { notFound: true } : { conflict: true };
  }

  const [rows] = await db.execute(
    `
      SELECT id, activity_id, user_id, status, completed_at, created_at
      FROM activity_participants
      WHERE id = ? AND user_id = ?
      LIMIT 1
    `,
    [invitationId, userId]
  );

  return { invitation: rows[0] || null };
}

async function completeActivity(userId, activityId) {
  const [activities] = await db.execute(
    "SELECT id, organizer_id FROM activities WHERE id = ? LIMIT 1",
    [activityId]
  );

  if (activities.length === 0) {
    return { notFound: true };
  }

  if (Number(activities[0].organizer_id) === Number(userId)) {
    await db.execute(
      "UPDATE activities SET status = 'completed' WHERE id = ?",
      [activityId]
    );

    return {
      completion: {
        activity_id: activityId,
        role: "organizer",
        status: "completed",
      },
    };
  }

  const [participants] = await db.execute(
    `
      SELECT id
      FROM activity_participants
      WHERE activity_id = ?
        AND user_id = ?
        AND status = 'accepted'
      LIMIT 1
    `,
    [activityId, userId]
  );

  if (participants.length === 0) {
    return { forbidden: true };
  }

  await db.execute(
    `
      UPDATE activity_participants
      SET completed_at = COALESCE(completed_at, CURRENT_TIMESTAMP)
      WHERE activity_id = ? AND user_id = ? AND status = 'accepted'
    `,
    [activityId, userId]
  );

  const [completedParticipants] = await db.execute(
    `
      SELECT completed_at
      FROM activity_participants
      WHERE activity_id = ? AND user_id = ?
      LIMIT 1
    `,
    [activityId, userId]
  );

  return {
    completion: {
      activity_id: activityId,
      role: "participant",
      completed_at: completedParticipants[0].completed_at,
    },
  };
}

async function scheduleActivity(organizerId, activityId, scheduledAt, executor = db) {
  const [result] = await executor.execute(
    `
      UPDATE activities
      SET scheduled_at = ?, status = 'scheduled'
      WHERE id = ?
        AND organizer_id = ?
        AND status <> 'completed'
    `,
    [scheduledAt, activityId, organizerId]
  );

  const [rows] = await executor.execute(
    `
      SELECT
        id,
        organizer_id,
        name,
        description,
        goal,
        location,
        latitude,
        longitude,
        scheduled_at,
        status,
        created_at
      FROM activities
      WHERE id = ?
      LIMIT 1
    `,
    [activityId]
  );

  if (rows.length === 0) {
    return { notFound: true };
  }

  if (Number(rows[0].organizer_id) !== Number(organizerId)) {
    return { forbidden: true };
  }

  if (rows[0].status === "completed") {
    return { completed: true };
  }

  return {
    activity: formatActivity(rows[0]),
    updated: result.affectedRows > 0,
  };
}

async function withTransaction(callback) {
  const connection = await db.getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const result = await callback(connection);
    await connection.commit();
    transactionStarted = false;
    return result;
  } catch (err) {
    if (transactionStarted) {
      await connection.rollback();
    }
    throw err;
  } finally {
    connection.release();
  }
}

async function getVotingAccess(
  executor,
  activityId,
  userId,
  organizerOnly,
  allowCompleted = false
) {
  const [activities] = await executor.execute(
    `
      SELECT id, organizer_id, status
      FROM activities
      WHERE id = ?
      ${executor === db ? "" : "FOR UPDATE"}
    `,
    [activityId]
  );

  if (activities.length === 0) {
    return { notFound: true };
  }

  const activity = activities[0];
  const isOrganizer = Number(activity.organizer_id) === Number(userId);

  if (organizerOnly && !isOrganizer) {
    return { forbidden: true };
  }

  if (!organizerOnly && !isOrganizer) {
    const [participants] = await executor.execute(
      `
        SELECT id
        FROM activity_participants
        WHERE activity_id = ?
          AND user_id = ?
          AND status = 'accepted'
        LIMIT 1
      `,
      [activityId, userId]
    );

    if (participants.length === 0) {
      return { forbidden: true };
    }
  }

  if (activity.status === "completed" && !allowCompleted) {
    return { completed: true };
  }

  return {
    activity,
    isOrganizer,
    completed: activity.status === "completed",
  };
}

async function hasFinalizedOption(executor, activityId) {
  const [options] = await executor.execute(
    `
      SELECT id
      FROM activity_time_options
      WHERE activity_id = ?
        AND finalized_at IS NOT NULL
      LIMIT 1
    `,
    [activityId]
  );

  return options.length > 0;
}

async function publishVotingOptions(organizerId, activityId, scheduledTimes) {
  const result = await withTransaction(async (connection) => {
    const access = await getVotingAccess(
      connection,
      activityId,
      organizerId,
      true
    );

    if (access.notFound || access.forbidden || access.completed) {
      return access;
    }

    if (await hasFinalizedOption(connection, activityId)) {
      return { finalized: true };
    }

    const [existingOptions] = await connection.execute(
      `
        SELECT COUNT(*) AS option_count
        FROM activity_time_options
        WHERE activity_id = ?
      `,
      [activityId]
    );

    if (Number(existingOptions[0].option_count) + scheduledTimes.length > 3) {
      return { tooManyOptions: true };
    }

    for (const scheduledAt of scheduledTimes) {
      await connection.execute(
        `
          INSERT INTO activity_time_options (activity_id, scheduled_at)
          VALUES (?, ?)
        `,
        [activityId, scheduledAt]
      );
    }

    return { published: true };
  });

  if (!result.published) {
    return result;
  }

  return getVotingOptions(activityId, organizerId);
}

async function getVotingOptions(activityId, userId) {
  const access = await getVotingAccess(db, activityId, userId, false, true);
  if (access.notFound || access.forbidden) {
    return access;
  }

  const [options] = await db.execute(
    `
      SELECT
        o.id,
        o.scheduled_at,
        o.finalized_at,
        COUNT(v.id) AS vote_count
      FROM activity_time_options o
      LEFT JOIN activity_time_votes v
        ON v.activity_id = o.activity_id
        AND v.option_id = o.id
      WHERE o.activity_id = ?
      GROUP BY o.id, o.scheduled_at, o.finalized_at
      ORDER BY o.scheduled_at ASC, o.id ASC
    `,
    [activityId]
  );

  const [votes] = await db.execute(
    `
      SELECT id, option_id, created_at, updated_at
      FROM activity_time_votes
      WHERE activity_id = ? AND user_id = ?
      LIMIT 1
    `,
    [activityId, userId]
  );

  return {
    options: options.map((option) => ({
      id: option.id,
      scheduled_at: option.scheduled_at,
      vote_count: Number(option.vote_count),
      finalized: option.finalized_at !== null,
    })),
    current_vote: votes[0] || null,
    finalized: options.some((option) => option.finalized_at !== null),
  };
}

async function castActivityVote(userId, activityId, optionId) {
  return withTransaction(async (connection) => {
    const access = await getVotingAccess(
      connection,
      activityId,
      userId,
      false
    );

    if (access.notFound || access.forbidden || access.completed) {
      return access;
    }

    if (await hasFinalizedOption(connection, activityId)) {
      return { finalized: true };
    }

    const [options] = await connection.execute(
      `
        SELECT id
        FROM activity_time_options
        WHERE id = ? AND activity_id = ?
        LIMIT 1
      `,
      [optionId, activityId]
    );

    if (options.length === 0) {
      return { optionNotFound: true };
    }

    const [existingVotes] = await connection.execute(
      `
        SELECT id
        FROM activity_time_votes
        WHERE activity_id = ? AND user_id = ?
        LIMIT 1
      `,
      [activityId, userId]
    );

    if (existingVotes.length > 0) {
      await connection.execute(
        `
          UPDATE activity_time_votes
          SET option_id = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ?
        `,
        [optionId, existingVotes[0].id]
      );
    } else {
      await connection.execute(
        `
          INSERT INTO activity_time_votes (activity_id, option_id, user_id)
          VALUES (?, ?, ?)
        `,
        [activityId, optionId, userId]
      );
    }

    const [votes] = await connection.execute(
      `
        SELECT id, activity_id, option_id, user_id, created_at, updated_at
        FROM activity_time_votes
        WHERE activity_id = ? AND user_id = ?
        LIMIT 1
      `,
      [activityId, userId]
    );

    return { vote: votes[0] || null };
  });
}

async function finalizeVotingOption(organizerId, activityId, optionId) {
  return withTransaction(async (connection) => {
    const access = await getVotingAccess(
      connection,
      activityId,
      organizerId,
      true
    );

    if (access.notFound || access.forbidden || access.completed) {
      return access;
    }

    if (await hasFinalizedOption(connection, activityId)) {
      return { finalized: true };
    }

    const [options] = await connection.execute(
      `
        SELECT id, scheduled_at
        FROM activity_time_options
        WHERE id = ? AND activity_id = ?
        LIMIT 1
      `,
      [optionId, activityId]
    );

    if (options.length === 0) {
      return { optionNotFound: true };
    }

    const scheduleResult = await scheduleActivity(
      organizerId,
      activityId,
      options[0].scheduled_at,
      connection
    );

    if (scheduleResult.notFound || scheduleResult.forbidden || scheduleResult.completed) {
      return scheduleResult;
    }

    await connection.execute(
      `
        UPDATE activity_time_options
        SET finalized_at = CURRENT_TIMESTAMP,
            finalized_activity_id = ?
        WHERE id = ? AND activity_id = ? AND finalized_at IS NULL
      `,
        [activityId, optionId, activityId]
    );

    return {
      activity: scheduleResult.activity,
      selected_option: {
        id: options[0].id,
        scheduled_at: options[0].scheduled_at,
      },
    };
  });
}

async function getActivityParticipants(activityId, userId) {
  const [activities] = await db.execute(
    "SELECT organizer_id FROM activities WHERE id = ? LIMIT 1",
    [activityId]
  );

  if (activities.length === 0) {
    return { notFound: true };
  }

  const isOrganizer =
    Number(activities[0].organizer_id) === Number(userId);

  if (!isOrganizer) {
    const [acceptedParticipants] = await db.execute(
      `
        SELECT id
        FROM activity_participants
        WHERE activity_id = ?
          AND user_id = ?
          AND status = 'accepted'
        LIMIT 1
      `,
      [activityId, userId]
    );

    if (acceptedParticipants.length === 0) {
      return { forbidden: true };
    }
  }

  const [participants] = await db.execute(
    `
      SELECT
        p.id,
        p.user_id,
        u.name,
        p.status,
        p.completed_at,
        p.created_at
      FROM activity_participants p
      JOIN users u ON u.id = p.user_id
      WHERE p.activity_id = ?
      ORDER BY p.created_at ASC, p.id ASC
    `,
    [activityId]
  );

  return { participants };
}

module.exports = {
  createActivity,
  getActivitiesForUser,
  getActivityById,
  getAccessibleActivityById,
  inviteUser,
  getPendingInvitations,
  respondToInvitation,
  completeActivity,
  scheduleActivity,
  getActivityParticipants,
  publishVotingOptions,
  getVotingOptions,
  castActivityVote,
  finalizeVotingOption,
};
