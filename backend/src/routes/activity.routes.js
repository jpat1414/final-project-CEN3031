const express = require("express");

const { activityController } = require("../controllers");
const { authMiddleware } = require("../middleware");

const router = express.Router();

router.use(authMiddleware.authenticateToken);

router.post("/", activityController.createActivity);
router.get("/", activityController.getActivities);
router.get("/:id", activityController.getActivityById);

module.exports = router;
