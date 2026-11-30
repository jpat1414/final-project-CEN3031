const { db } = require("../config");

async function searchUsers(userId, searchTerm) {
  const [rows] = await db.execute(
    `
      SELECT
        u.id,
        u.name,
        u.email,
        f.status AS friendship_status
      FROM users u
      LEFT JOIN friendships f
        ON (
          (f.requester_id = ? AND f.receiver_id = u.id)
          OR (f.requester_id = u.id AND f.receiver_id = ?)
        )
      WHERE u.id <> ?
        AND (u.name LIKE ? OR u.email LIKE ?)
      ORDER BY u.name ASC
      LIMIT 20
    `,
    [userId, userId, userId, `%${searchTerm}%`, `%${searchTerm}%`]
  );

  return rows;
}

async function createFriendRequest(requesterId, receiverId) {
  const [users] = await db.execute(
    "SELECT id FROM users WHERE id = ? LIMIT 1",
    [receiverId]
  );

  if (users.length === 0) {
    return null;
  }

  const [result] = await db.execute(
    `
      INSERT INTO friendships (
        requester_id,
        receiver_id,
        pair_low_id,
        pair_high_id,
        status
      )
      VALUES (?, ?, ?, ?, 'pending')
    `,
    [
      requesterId,
      receiverId,
      Math.min(Number(requesterId), Number(receiverId)),
      Math.max(Number(requesterId), Number(receiverId)),
    ]
  );

  const [requests] = await db.execute(
    `
      SELECT id, requester_id, receiver_id, status, created_at, updated_at
      FROM friendships
      WHERE id = ?
      LIMIT 1
    `,
    [result.insertId]
  );

  return requests[0] || null;
}

async function getPendingRequests(receiverId) {
  const [rows] = await db.execute(
    `
      SELECT
        f.id,
        f.requester_id,
        f.receiver_id,
        f.status,
        f.created_at,
        u.id AS sender_id,
        u.name AS sender_name,
        u.email AS sender_email
      FROM friendships f
      JOIN users u ON u.id = f.requester_id
      WHERE f.receiver_id = ?
        AND f.status = 'pending'
      ORDER BY f.created_at DESC, f.id DESC
    `,
    [receiverId]
  );

  return rows.map((request) => ({
    id: request.id,
    requester_id: request.requester_id,
    receiver_id: request.receiver_id,
    status: request.status,
    created_at: request.created_at,
    sender: {
      id: request.sender_id,
      name: request.sender_name,
      email: request.sender_email,
    },
  }));
}

async function updateRequestStatus(requestId, receiverId, status) {
  const [result] = await db.execute(
    `
      UPDATE friendships
      SET status = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND receiver_id = ?
        AND status = 'pending'
    `,
    [status, requestId, receiverId]
  );

  if (result.affectedRows === 0) {
    const [requests] = await db.execute(
      `
        SELECT id, requester_id, receiver_id, status, created_at, updated_at
        FROM friendships
        WHERE id = ? AND receiver_id = ?
        LIMIT 1
      `,
      [requestId, receiverId]
    );

    if (requests.length === 0) {
      return { notFound: true };
    }

    return { conflict: true };
  }

  const [requests] = await db.execute(
    `
      SELECT id, requester_id, receiver_id, status, created_at, updated_at
      FROM friendships
      WHERE id = ? AND receiver_id = ?
      LIMIT 1
    `,
    [requestId, receiverId]
  );

  return { request: requests[0] || null };
}

async function getFriends(userId) {
  const [rows] = await db.execute(
    `
      SELECT
        f.id AS friendship_id,
        u.id,
        u.name,
        u.email,
        f.created_at
      FROM friendships f
      JOIN users u
        ON u.id = CASE
          WHEN f.requester_id = ? THEN f.receiver_id
          ELSE f.requester_id
        END
      WHERE (f.requester_id = ? OR f.receiver_id = ?)
        AND f.status = 'accepted'
      ORDER BY u.name ASC
    `,
    [userId, userId, userId]
  );

  return rows;
}

async function areAcceptedFriends(firstUserId, secondUserId) {
  const [rows] = await db.execute(
    `
      SELECT id
      FROM friendships
      WHERE status = 'accepted'
        AND (
          (requester_id = ? AND receiver_id = ?)
          OR (requester_id = ? AND receiver_id = ?)
        )
      LIMIT 1
    `,
    [firstUserId, secondUserId, secondUserId, firstUserId]
  );

  return rows.length > 0;
}

async function getShareableActivities(viewerId, friendId) {
  if (!(await areAcceptedFriends(viewerId, friendId))) {
    return { notFriend: true };
  }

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
        CASE
          WHEN a.organizer_id = ? THEN 'organizer'
          ELSE 'participant'
        END AS role,
        friend_participant.status AS participant_status,
        friend_participant.completed_at AS participant_completed_at
      FROM activities a
      LEFT JOIN activity_participants friend_participant
        ON friend_participant.activity_id = a.id
        AND friend_participant.user_id = ?
        AND friend_participant.status = 'accepted'
      WHERE a.organizer_id = ?
        OR (
          friend_participant.user_id IS NOT NULL
          AND (
            a.organizer_id = ?
            OR EXISTS (
              SELECT 1
              FROM activity_participants viewer_participant
              WHERE viewer_participant.activity_id = a.id
                AND viewer_participant.user_id = ?
                AND viewer_participant.status = 'accepted'
            )
          )
        )
      ORDER BY a.created_at DESC, a.id DESC
    `,
    [friendId, friendId, friendId, viewerId, viewerId]
  );

  return {
    activities: rows.map((activity) => ({
      ...activity,
      latitude: Number(activity.latitude),
      longitude: Number(activity.longitude),
    })),
  };
}

async function deleteFriendship(friendshipId, userId) {
  const [result] = await db.execute(
    `
      DELETE FROM friendships
      WHERE id = ?
        AND status = 'accepted'
        AND (requester_id = ? OR receiver_id = ?)
    `,
    [friendshipId, userId, userId]
  );

  return result.affectedRows > 0;
}

module.exports = {
  searchUsers,
  createFriendRequest,
  getPendingRequests,
  updateRequestStatus,
  getFriends,
  areAcceptedFriends,
  getShareableActivities,
  deleteFriendship,
};
