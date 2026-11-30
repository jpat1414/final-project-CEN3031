const { weatherService, weatherSuggestionService } = require("../services");

async function getForecast(req, res) {
  const { lat, lon } = req.query;
  const latitude = typeof lat === "string" && lat.trim() !== "" ? Number(lat) : NaN;
  const longitude =
    typeof lon === "string" && lon.trim() !== "" ? Number(lon) : NaN;

  if (
    
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return res.status(400).json({
      message: "Valid latitude and longitude coordinates are required",
    });
  }

  try {
    const periods = await weatherService.getForecast(latitude, longitude);

    return res.status(200).json({
      location: {
        latitude,
        longitude,
      },
      periods,
    });
  } catch (err) {
    console.error("Weather forecast error:", err);

    return res.status(502).json({
      message: "Unable to retrieve the NWS forecast",
    });
  }
}

async function getSuggestions(req, res) {
  const { lat, lon } = req.query;
  const latitude = typeof lat === "string" && lat.trim() !== "" ? Number(lat) : NaN;
  const longitude =
    typeof lon === "string" && lon.trim() !== "" ? Number(lon) : NaN;

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return res.status(400).json({
      message: "Valid latitude and longitude coordinates are required",
    });
  }

  try {
    const periods = await weatherService.getForecast(latitude, longitude);
    const suggestions = weatherSuggestionService.getSuggestions(periods);

    return res.status(200).json({
      location: {
        latitude,
        longitude,
      },
      suggestions,
    });
  } catch (err) {
    console.error("Weather suggestions error:", err);

    return res.status(502).json({
      message: "Unable to generate weather suggestions",
    });
  }
}

module.exports = {
  getForecast,
  getSuggestions,
};
