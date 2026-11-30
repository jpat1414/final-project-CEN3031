const { activityService } = require("../services");

function isValidCoordinate(value, minimum, maximum) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= minimum &&
    value <= maximum
  );
}

function normalizeScheduledAt(value) {
  if (value === undefined || value === null) {
    return { valid: true, value: null };
  }

  if (typeof value !== "string" || value.trim() === "") {
    return { valid: false };
  }

  const timestamp = Date.parse(value);
  if (!Number.isFinite(timestamp)) {
    return { valid: false };
  }

  return {
    valid: true,
    value: new Date(timestamp).toISOString().slice(0, 19).replace("T", " "),
  };
}

function validateCreateActivity(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { error: "A JSON request body is required" };
  }

  const requiredStringFields = ["name", "goal", "location"];
  for (const field of requiredStringFields) {
    if (typeof body[field] !== "string" || body[field].trim() === "") {
      return { error: `${field} is required and must be a non-empty string` };
    }
  }

  if (
    body.description !== undefined &&
    body.description !== null &&
    typeof body.description !== "string"
  ) {
    return { error: "description must be a string or null" };
  }

  if (!isValidCoordinate(body.latitude, -90, 90)) {
    return { error: "latitude must be a number between -90 and 90" };
  }

  if (!isValidCoordinate(body.longitude, -180, 180)) {
    return { error: "longitude must be a number between -180 and 180" };
  }

  const scheduledAt = normalizeScheduledAt(body.scheduled_at);
  if (!scheduledAt.valid) {
    return { error: "scheduled_at must be a valid date-time string or null" };
  }

  return {
    activity: {
      name: body.name.trim(),
      description: body.description ? body.description.trim() : null,
      goal: body.goal.trim(),
      location: body.location.trim(),
      latitude: body.latitude,
      longitude: body.longitude,
      scheduledAt: scheduledAt.value,
      status: scheduledAt.value ? "scheduled" : "pending",
    },
  };
}

async function createActivity(req, res) {
  const validation = validateCreateActivity(req.body);
  if (validation.error) {
    return res.status(400).json({ message: validation.error });
  }

  try {
    const activity = await activityService.createActivity(
      req.user.userId,
      validation.activity
    );

    return res.status(201).json({ activity });
  } catch (err) {
    console.error("Create activity error:", err);

    return res.status(500).json({
      message: "Unable to create activity",
    });
  }
}

async function getActivities(req, res) {
  try {
    const activities = await activityService.getActivitiesForUser(
      req.user.userId
    );

    return res.status(200).json({ activities });
  } catch (err) {
    console.error("Get activities error:", err);

    return res.status(500).json({
      message: "Unable to retrieve activities",
    });
  }
}

async function getActivityById(req, res) {
  const activityId = Number(req.params.id);
  if (!Number.isSafeInteger(activityId) || activityId <= 0) {
    return res.status(400).json({
      message: "Activity ID must be a positive integer",
    });
  }

  try {
    const activity = await activityService.getAccessibleActivityById(
      req.user.userId,
      activityId
    );

    if (!activity) {
      return res.status(404).json({
        message: "Activity not found",
      });
    }

    return res.status(200).json({ activity });
  } catch (err) {
    console.error("Get activity error:", err);

    return res.status(500).json({
      message: "Unable to retrieve activity",
    });
  }
}

async function inviteUser(req, res) {
  const activityId = Number(req.params.id);
  const userId = Number(req.body && req.body.user_id);

  if (!Number.isSafeInteger(activityId) || activityId <= 0) {
    return res.status(400).json({
      message: "Activity ID must be a positive integer",
    });
  }

  if (!Number.isSafeInteger(userId) || userId <= 0) {
    return res.status(400).json({
      message: "user_id must be a positive integer",
    });
  }

  if (userId === Number(req.user.userId)) {
    return res.status(400).json({
      message: "You cannot invite yourself",
    });
  }

  try {
    const result = await activityService.inviteUser(
      req.user.userId,
      activityId,
      userId
    );

    if (result.notFound) {
      return res.status(404).json({
        message: "Activity not found",
      });
    }

    if (result.forbidden) {
      return res.status(403).json({
        message: "Only the activity organizer can invite participants",
      });
    }

    if (result.notFriend) {
      return res.status(403).json({
        message: "Only accepted friends can be invited",
      });
    }

    return res.status(201).json({ invitation: result.invitation });
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "This user has already been invited to the activity",
      });
    }

    if (err.code === "ER_NO_REFERENCED_ROW_2") {
      return res.status(404).json({
        message: "User not found",
      });
    }

    console.error("Invite activity participant error:", err);

    return res.status(500).json({
      message: "Unable to invite participant",
    });
  }
}

async function getInvitations(req, res) {
  try {
    const invitations = await activityService.getPendingInvitations(
      req.user.userId
    );

    return res.status(200).json({ invitations });
  } catch (err) {
    console.error("Get activity invitations error:", err);

    return res.status(500).json({
      message: "Unable to retrieve invitations",
    });
  }
}

async function respondToInvitation(req, res) {
  const invitationId = Number(req.params.id);
  if (!Number.isSafeInteger(invitationId) || invitationId <= 0) {
    return res.status(400).json({
      message: "Invitation ID must be a positive integer",
    });
  }

  const { status } = req.body || {};
  if (status !== "accepted" && status !== "declined") {
    return res.status(400).json({
      message: "status must be either accepted or declined",
    });
  }

  try {
    const result = await activityService.respondToInvitation(
      invitationId,
      req.user.userId,
      status
    );

    if (result.notFound) {
      return res.status(404).json({
        message: "Invitation not found",
      });
    }

    if (result.conflict) {
      return res.status(409).json({
        message: "Only pending invitations can be responded to",
      });
    }

    return res.status(200).json({ invitation: result.invitation });
  } catch (err) {
    console.error("Respond to activity invitation error:", err);

    return res.status(500).json({
      message: "Unable to update invitation",
    });
  }
}

async function completeActivity(req, res) {
  const activityId = Number(req.params.id);
  if (!Number.isSafeInteger(activityId) || activityId <= 0) {
    return res.status(400).json({
      message: "Activity ID must be a positive integer",
    });
  }

  try {
    const result = await activityService.completeActivity(
      req.user.userId,
      activityId
    );

    if (result.notFound) {
      return res.status(404).json({
        message: "Activity not found",
      });
    }

    if (result.forbidden) {
      return res.status(403).json({
        message: "Only the organizer or an accepted participant can complete this activity",
      });
    }

    return res.status(200).json({ completion: result.completion });
  } catch (err) {
    console.error("Complete activity error:", err);

    return res.status(500).json({
      message: "Unable to record activity completion",
    });
  }
}

async function scheduleActivity(req, res) {
  const activityId = Number(req.params.id);
  if (!Number.isSafeInteger(activityId) || activityId <= 0) {
    return res.status(400).json({
      message: "Activity ID must be a positive integer",
    });
  }

  if (
    !req.body ||
    typeof req.body.scheduled_at !== "string" ||
    req.body.scheduled_at.trim() === ""
  ) {
    return res.status(400).json({
      message: "scheduled_at is required and must be a valid date-time string",
    });
  }

  const scheduledAt = normalizeScheduledAt(req.body.scheduled_at);
  if (!scheduledAt.valid || scheduledAt.value === null) {
    return res.status(400).json({
      message: "scheduled_at is required and must be a valid date-time string",
    });
  }

  try {
    const result = await activityService.scheduleActivity(
      req.user.userId,
      activityId,
      scheduledAt.value
    );

    if (result.notFound) {
      return res.status(404).json({
        message: "Activity not found",
      });
    }

    if (result.forbidden) {
      return res.status(403).json({
        message: "Only the activity organizer can schedule it",
      });
    }

    if (result.completed) {
      return res.status(409).json({
        message: "Completed activities cannot be rescheduled",
      });
    }

    return res.status(200).json({ activity: result.activity });
  } catch (err) {
    console.error("Schedule activity error:", err);

    return res.status(500).json({
      message: "Unable to schedule activity",
    });
  }
}

async function getActivityParticipants(req, res) {
  const activityId = Number(req.params.id);
  if (!Number.isSafeInteger(activityId) || activityId <= 0) {
    return res.status(400).json({
      message: "Activity ID must be a positive integer",
    });
  }

  try {
    const result = await activityService.getActivityParticipants(
      activityId,
      req.user.userId
    );

    if (result.notFound) {
      return res.status(404).json({
        message: "Activity not found",
      });
    }

    if (result.forbidden) {
      return res.status(403).json({
        message: "Only the organizer or accepted participants can view participants",
      });
    }

    return res.status(200).json({ participants: result.participants });
  } catch (err) {
    console.error("Get activity participants error:", err);

    return res.status(500).json({
      message: "Unable to retrieve participants",
    });
  }
}

function getActivityId(req, res) {
  const activityId = Number(req.params.id);
  if (!Number.isSafeInteger(activityId) || activityId <= 0) {
    res.status(400).json({
      message: "Activity ID must be a positive integer",
    });
    return null;
  }

  return activityId;
}

function sendVotingError(
  res,
  result,
  allowCompleted = false,
  allowFinalized = false
) {
  if (result.notFound || result.optionNotFound) {
    return res.status(404).json({
      message: result.optionNotFound ? "Voting option not found" : "Activity not found",
    });
  }

  if (result.forbidden) {
    return res.status(403).json({
      message: "Only the organizer or an accepted participant can access voting",
    });
  }

  if (result.completed && !allowCompleted) {
    return res.status(409).json({
      message: "Voting is unavailable for completed activities",
    });
  }

  if (result.finalized && !allowFinalized) {
    return res.status(409).json({
      message: "Voting has already been finalized",
    });
  }

  if (result.tooManyOptions) {
    return res.status(409).json({
      message: "An activity can have no more than three voting options",
    });
  }

  return null;
}

async function publishVotingOptions(req, res) {
  const activityId = getActivityId(req, res);
  if (activityId === null) {
    return;
  }

  const { options } = req.body || {};
  if (!Array.isArray(options) || options.length === 0 || options.length > 3) {
    return res.status(400).json({
      message: "options must contain between one and three date-time strings",
    });
  }

  const scheduledTimes = [];
  for (const option of options) {
    if (typeof option !== "string" || option.trim() === "") {
      return res.status(400).json({
        message: "Each option must be a valid date-time string",
      });
    }

    const scheduledAt = normalizeScheduledAt(option);
    if (!scheduledAt.valid || scheduledAt.value === null) {
      return res.status(400).json({
        message: "Each option must be a valid date-time string",
      });
    }

    scheduledTimes.push(scheduledAt.value);
  }

  if (new Set(scheduledTimes).size !== scheduledTimes.length) {
    return res.status(400).json({
      message: "Voting options must have different scheduled times",
    });
  }

  try {
    const result = await activityService.publishVotingOptions(
      req.user.userId,
      activityId,
      scheduledTimes
    );
    const errorResponse = sendVotingError(res, result);
    if (errorResponse) {
      return errorResponse;
    }

    return res.status(201).json(result);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") {
      return res.status(409).json({
        message: "A voting option with that time already exists",
      });
    }

    console.error("Publish activity voting options error:", err);

    return res.status(500).json({
      message: "Unable to publish voting options",
    });
  }
}

async function getVotingOptions(req, res) {
  const activityId = getActivityId(req, res);
  if (activityId === null) {
    return;
  }

  try {
    const result = await activityService.getVotingOptions(
      activityId,
      req.user.userId
    );
    const errorResponse = sendVotingError(res, result, true, true);
    if (errorResponse) {
      return errorResponse;
    }

    return res.status(200).json(result);
  } catch (err) {
    console.error("Get activity voting options error:", err);

    return res.status(500).json({
      message: "Unable to retrieve voting options",
    });
  }
}

async function castActivityVote(req, res) {
  const activityId = getActivityId(req, res);
  if (activityId === null) {
    return;
  }

  const optionId = Number(req.body && req.body.option_id);
  if (!Number.isSafeInteger(optionId) || optionId <= 0) {
    return res.status(400).json({
      message: "option_id must be a positive integer",
    });
  }

  try {
    const result = await activityService.castActivityVote(
      req.user.userId,
      activityId,
      optionId
    );
    const errorResponse = sendVotingError(res, result);
    if (errorResponse) {
      return errorResponse;
    }

    return res.status(200).json({ vote: result.vote });
  } catch (err) {
    console.error("Cast activity vote error:", err);

    return res.status(500).json({
      message: "Unable to record vote",
    });
  }
}

async function finalizeVotingOption(req, res) {
  const activityId = getActivityId(req, res);
  if (activityId === null) {
    return;
  }

  const optionId = Number(req.body && req.body.option_id);
  if (!Number.isSafeInteger(optionId) || optionId <= 0) {
    return res.status(400).json({
      message: "option_id must be a positive integer",
    });
  }

  try {
    const result = await activityService.finalizeVotingOption(
      req.user.userId,
      activityId,
      optionId
    );
    const errorResponse = sendVotingError(res, result);
    if (errorResponse) {
      return errorResponse;
    }

    return res.status(200).json({
      activity: result.activity,
      selected_option: result.selected_option,
    });
  } catch (err) {
    console.error("Finalize activity voting error:", err);

    return res.status(500).json({
      message: "Unable to finalize activity time",
    });
  }
}

module.exports = {
  createActivity,
  getActivities,
  getActivityById,
  inviteUser,
  getInvitations,
  respondToInvitation,
  completeActivity,
  scheduleActivity,
  getActivityParticipants,
  publishVotingOptions,
  getVotingOptions,
  castActivityVote,
  finalizeVotingOption,
};
