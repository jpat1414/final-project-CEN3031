const MAX_SUGGESTIONS = 3;
const SEVERE_FORECAST_PATTERN =
  /\b(thunderstorms?|tornado|hurricane|blizzard|hail|ice storm|freezing rain)\b/i;
const POOR_FORECAST_PATTERN =
  /\b(heavy rain|heavy snow|sleet|freezing|fog|smoke|dust)\b/i;
const RAIN_FORECAST_PATTERN = /\b(rain|showers?)\b/i;

function getTemperatureFahrenheit(temperature, temperatureUnit) {
  if (!Number.isFinite(temperature)) {
    return null;
  }

  if (temperatureUnit === "C") {
    return (temperature * 9) / 5 + 32;
  }

  return temperature;
}

function getWindSpeedMph(windSpeed) {
  if (typeof windSpeed !== "string") {
    return null;
  }

  const speeds = windSpeed.match(/\d+(?:\.\d+)?/g);
  if (!speeds) {
    return /\bcalm\b/i.test(windSpeed) ? 0 : null;
  }

  const highestSpeed = Math.max(...speeds.map(Number));
  if (/\bkm\/h\b/i.test(windSpeed)) {
    return highestSpeed * 0.621371;
  }
  if (/\bknots?\b/i.test(windSpeed)) {
    return highestSpeed * 1.15078;
  }

  return highestSpeed;
}

function scorePeriod(period) {
  const temperatureFahrenheit = getTemperatureFahrenheit(
    period.temperature,
    period.temperatureUnit
  );
  const precipitation = period.probabilityOfPrecipitation;
  const precipitationChance = Number.isFinite(precipitation)
    ? Math.max(0, Math.min(100, precipitation))
    : null;
  const windSpeedMph = getWindSpeedMph(period.windSpeed);
  const forecast = typeof period.shortForecast === "string"
    ? period.shortForecast
    : "";

  if (
    SEVERE_FORECAST_PATTERN.test(forecast) ||
    (precipitationChance !== null && precipitationChance >= 60) ||
    (temperatureFahrenheit !== null &&
      (temperatureFahrenheit < 35 || temperatureFahrenheit > 100)) ||
    (windSpeedMph !== null && windSpeedMph >= 35)
  ) {
    return null;
  }

  const daytimeScore = period.isDaytime === true ? 20 : 0;
  const precipitationScore =
    precipitationChance === null ? 15 : ((100 - precipitationChance) / 100) * 30;
  let temperatureScore = 12.5;

  if (temperatureFahrenheit !== null) {
    const distanceFromComfortRange =
      temperatureFahrenheit < 60
        ? 60 - temperatureFahrenheit
        : temperatureFahrenheit > 85
          ? temperatureFahrenheit - 85
          : 0;
    temperatureScore = Math.max(0, 25 - distanceFromComfortRange * 1.25);
  }

  let windScore = 7.5;
  if (windSpeedMph !== null) {
    windScore =
      windSpeedMph <= 10
        ? 15
        : Math.max(0, 15 - (windSpeedMph - 10) * 0.75);
  }

  let conditionsScore = 10;
  if (
    POOR_FORECAST_PATTERN.test(forecast) ||
    RAIN_FORECAST_PATTERN.test(forecast)
  ) {
    conditionsScore = 0;
  }

  const weatherScore = Math.round(
    daytimeScore +
      precipitationScore +
      temperatureScore +
      windScore +
      conditionsScore
  );

  return {
    startTime: period.startTime,
    temperature: period.temperature ?? null,
    temperatureUnit: period.temperatureUnit ?? null,
    probabilityOfPrecipitation: precipitationChance,
    shortForecast: period.shortForecast ?? "",
    windSpeed: period.windSpeed ?? null,
    weatherScore,
    reason: getReason({
      precipitationChance,
      temperatureFahrenheit,
      windSpeedMph,
      isDaytime: period.isDaytime === true,
    }),
  };
}

function getReason({
  precipitationChance,
  temperatureFahrenheit,
  windSpeedMph,
  isDaytime,
}) {
  const mildTemperature =
    temperatureFahrenheit !== null &&
    temperatureFahrenheit >= 60 &&
    temperatureFahrenheit <= 85;

  if (precipitationChance !== null && precipitationChance <= 20 && mildTemperature) {
    return "Low rain chance and mild temperature";
  }
  if (precipitationChance !== null && precipitationChance <= 20) {
    return "Low rain chance and favorable outdoor conditions";
  }
  if (mildTemperature && isDaytime) {
    return "Mild temperature during daytime";
  }
  if (windSpeedMph !== null && windSpeedMph <= 10 && isDaytime) {
    return "Daytime with light winds";
  }
  return "Best available conditions in the forecast";
}

function getSuggestions(periods) {
  return periods
    .map(scorePeriod)
    .filter((suggestion) => suggestion !== null)
    .sort((first, second) => {
      if (second.weatherScore !== first.weatherScore) {
        return second.weatherScore - first.weatherScore;
      }

      return Date.parse(first.startTime) - Date.parse(second.startTime);
    })
    .slice(0, MAX_SUGGESTIONS);
}

module.exports = {
  getSuggestions,
};
