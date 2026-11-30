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
    const activities = await activityService.getActivitiesForOrganizer(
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
    const activity = await activityService.getActivityById(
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

module.exports = {
  createActivity,
  getActivities,
  getActivityById,
};
