const express = require("express");

const { weatherController } = require("../controllers");

const router = express.Router();

router.get("/forecast", weatherController.getForecast);
router.get("/suggestions", weatherController.getSuggestions);

module.exports = router;
