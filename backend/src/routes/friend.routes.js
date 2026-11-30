const express = require("express");

const { friendController } = require("../controllers");
const { authMiddleware } = require("../middleware");

const router = express.Router();

router.use(authMiddleware.authenticateToken);

router.get("/search", friendController.searchUsers);
router.post("/request", friendController.createFriendRequest);
router.get("/requests", friendController.getPendingRequests);
router.patch("/requests/:id", friendController.respondToFriendRequest);
router.get("/:id/activities", friendController.getFriendActivities);
router.get("/", friendController.getFriends);
router.delete("/:id", friendController.deleteFriendship);

module.exports = router;
