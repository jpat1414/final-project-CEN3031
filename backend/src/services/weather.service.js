const NWS_BASE_URL = "https://api.weather.gov";
const NWS_HEADERS = {
  Accept: "application/geo+json",
  "User-Agent": "WeatherWindow/1.0 (weather forecast integration)",
};

async function getForecast(latitude, longitude) {
  const pointsResponse = await fetch(
    `${NWS_BASE_URL}/points/${latitude},${longitude}`,
    { headers: NWS_HEADERS }
  );

  if (!pointsResponse.ok) {
    throw new Error(`NWS points request failed with status ${pointsResponse.status}`);
  }

  const pointsData = await pointsResponse.json();
  const forecastUrl =
    pointsData.properties && pointsData.properties.forecastHourly;

  if (!forecastUrl) {
    throw new Error("NWS points response did not include an hourly forecast URL");
  }

  const forecastResponse = await fetch(forecastUrl, { headers: NWS_HEADERS });

  if (!forecastResponse.ok) {
    throw new Error(
      `NWS forecast request failed with status ${forecastResponse.status}`
    );
  }

  const forecastData = await forecastResponse.json();
  const periods =
    forecastData.properties && forecastData.properties.periods;

  if (!Array.isArray(periods)) {
    throw new Error("NWS forecast response did not include forecast periods");
  }

  return periods.map((period) => {
    const simplifiedPeriod = {
      name: period.name,
      startTime: period.startTime,
      endTime: period.endTime,
      isDaytime: period.isDaytime,
      temperature: period.temperature,
      temperatureUnit: period.temperatureUnit,
      windSpeed: period.windSpeed,
      windDirection: period.windDirection,
      shortForecast: period.shortForecast,
      detailedForecast: period.detailedForecast,
    };
    const precipitation = period.probabilityOfPrecipitation;

    if (precipitation && precipitation.value !== null &&
        precipitation.value !== undefined) {
      simplifiedPeriod.probabilityOfPrecipitation = precipitation.value;
    }

    return simplifiedPeriod;
  });
}

module.exports = {
  getForecast,
};
