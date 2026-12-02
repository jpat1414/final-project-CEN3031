const { friendService } = require("../services");

function parsePositiveInteger(value) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

async function searchUsers(req, res) {
  const searchTerm = typeof req.query.q === "string" ? req.query.q.trim() : "";

  if (!searchTerm) {
    return res.status(400).json({
      message: "A non-empty search query is required",
    });
  }

  try {
    const users = await friendService.searchUsers(req.user.userId, searchTerm);

    return res.status(200).json({ users });
  } catch (err) {
    console.error("Search friends error:", err);

    return res.status(500).json({
      message: "Unable to search users",
    });
  }
}

async function createFriendRequest(req, res) {
  const receiverId = parsePositiveInteger(req.body && req.body.receiver_id);

  if (receiverId === null) {
    return res.status(400).json({
      message: "receiver_id must be a positive integer",
    });
  }

  if (receiverId === Number(req.user.userId)) {
    return res.status(400).json({
      message: "You cannot send a friend request to yourself",
    });
  }

  try {
    const request = await friendService.createFriendRequest(
      req.user.userId,
      receiverId
    );

    if (!request) {
      return res.status(404).json({
        message: "User not found",
      });
    }

    return res.status(201).json({ request });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "A friendship or friend request already exists",
      });
    }

    if (err.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(404).json({
        message: "User not found",
      });
    }

    console.error("Create friend request error:", err);

    return res.status(500).json({
      message: "Unable to create friend request",
    });
  }
}

async function getPendingRequests(req, res) {
  try {
    const requests = await friendService.getPendingRequests(req.user.userId);

    return res.status(200).json({ requests });
  } catch (err) {
    console.error("Get friend requests error:", err);

    return res.status(500).json({
      message: "Unable to retrieve friend requests",
    });
  }
}

async function respondToFriendRequest(req, res) {
  const requestId = parsePositiveInteger(req.params.id);
  if (requestId === null) {
    return res.status(400).json({
      message: "Request ID must be a positive integer",
    });
  }

  const { status } = req.body || {};
  if (status !== "accepted" && status !== "declined") {
    return res.status(400).json({
      message: "status must be either accepted or declined",
    });
  }

  try {
    const result = await friendService.updateRequestStatus(
      requestId,
      req.user.userId,
      status
    );

    if (result.notFound) {
      return res.status(404).json({
        message: "Friend request not found",
      });
    }

    if (result.conflict) {
      return res.status(409).json({
        message: "Only pending friend requests can be updated",
      });
    }

    return res.status(200).json({ request: result.request });
  } catch (err) {
    console.error("Respond to friend request error:", err);

    return res.status(500).json({
      message: "Unable to update friend request",
    });
  }
}

async function getFriends(req, res) {
  try {
    const friends = await friendService.getFriends(req.user.userId);

    return res.status(200).json({ friends });
  } catch (err) {
    console.error("Get friends error:", err);

    return res.status(500).json({
      message: "Unable to retrieve friends",
    });
  }
}

async function getFriendActivities(req, res) {
  const friendId = parsePositiveInteger(req.params.id);
  if (friendId === null) {
    return res.status(400).json({
      message: "User ID must be a positive integer",
    });
  }

  if (friendId === Number(req.user.userId)) {
    return res.status(400).json({
      message: "Use your own activities endpoint to view your activities",
    });
  }

  try {
    const result = await friendService.getShareableActivities(
      req.user.userId,
      friendId
    );

    if (result.notFriend) {
      return res.status(404).json({
        message: "Accepted friend not found",
      });
    }

    return res.status(200).json({ activities: result.activities });
  } catch (err) {
    console.error("Get friend activities error:", err);

    return res.status(500).json({
      message: "Unable to retrieve friend activities",
    });
  }
}

async function deleteFriendship(req, res) {
  const friendshipId = parsePositiveInteger(req.params.id);
  if (friendshipId === null) {
    return res.status(400).json({
      message: "Friendship ID must be a positive integer",
    });
  }

  try {
    const deleted = await friendService.deleteFriendship(
      friendshipId,
      req.user.userId
    );

    if (!deleted) {
      return res.status(404).json({
        message: "Accepted friendship not found",
      });
    }

    return res.status(200).json({
      message: "Friendship removed",
    });
  } catch (err) {
    console.error("Delete friendship error:", err);

    return res.status(500).json({
      message: "Unable to remove friendship",
    });
  }
}

module.exports = {
  searchUsers,
  createFriendRequest,
  getPendingRequests,
  respondToFriendRequest,
  getFriends,
  getFriendActivities,
  deleteFriendship,
};
