const express = require("express");

const { activityController } = require("../controllers");
const { authMiddleware } = require("../middleware");

const router = express.Router();

router.use(authMiddleware.authenticateToken);

router.get("/invitations", activityController.getInvitations);
router.patch("/invitations/:id", activityController.respondToInvitation);
router.get("/:id/voting-options", activityController.getVotingOptions);
router.post("/:id/voting-options", activityController.publishVotingOptions);
router.post("/:id/votes", activityController.castActivityVote);
router.patch("/:id/voting/finalize", activityController.finalizeVotingOption);
router.post("/:id/invite", activityController.inviteUser);
router.patch("/:id/schedule", activityController.scheduleActivity);
router.patch("/:id/complete", activityController.completeActivity);
router.get("/:id/participants", activityController.getActivityParticipants);
router.post("/", activityController.createActivity);
router.get("/", activityController.getActivities);
router.get("/:id", activityController.getActivityById);

module.exports = router;
