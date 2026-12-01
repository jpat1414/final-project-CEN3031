const { db } = require("../config");

const ACTIVITY_COLUMNS = `
  id,
  organizer_id,
  name,
  description,
  goal,
  location,
  latitude,
  longitude,
  DATE_FORMAT(scheduled_at, '%Y-%m-%dT%H:%i:%sZ') AS scheduled_at,
  status,
  created_at
`;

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

async function getActivitiesForOrganizer(organizerId) {
  const [rows] = await db.execute(
    `
      SELECT ${ACTIVITY_COLUMNS}
      FROM activities
      WHERE organizer_id = ?
      ORDER BY created_at DESC, id DESC
    `,
    [organizerId]
  );

  return rows.map(formatActivity);
}

async function getActivityById(organizerId, activityId) {
  const [rows] = await db.execute(
    `
      SELECT ${ACTIVITY_COLUMNS}
      FROM activities
      WHERE id = ? AND organizer_id = ?
      LIMIT 1
    `,
    [activityId, organizerId]
  );

  return formatActivity(rows[0] || null);
}

module.exports = {
  createActivity,
  getActivitiesForOrganizer,
  getActivityById,
};
