import { defineTool } from "eve/tools";
import { z } from "zod";

const WEATHER_CODES: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  56: "Light freezing drizzle",
  57: "Dense freezing drizzle",
  61: "Slight rain",
  63: "Moderate rain",
  65: "Heavy rain",
  66: "Light freezing rain",
  67: "Heavy freezing rain",
  71: "Slight snow fall",
  73: "Moderate snow fall",
  75: "Heavy snow fall",
  77: "Snow grains",
  80: "Slight rain showers",
  81: "Moderate rain showers",
  82: "Violent rain showers",
  85: "Slight snow showers",
  86: "Heavy snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm with slight hail",
  99: "Thunderstorm with heavy hail",
};

export default defineTool({
  description:
    "Get the current weather for a city. Returns temperature, conditions, wind, and humidity using the free Open-Meteo API (no API key required).",
  inputSchema: z.object({
    city: z.string().min(1).describe("City name, e.g. 'Berlin' or 'San Francisco'"),
    units: z
      .enum(["celsius", "fahrenheit"])
      .default("celsius")
      .describe("Temperature units to report."),
  }),
  outputSchema: z.object({
    city: z.string(),
    country: z.string().optional(),
    condition: z.string(),
    temperature: z.number(),
    feelsLike: z.number(),
    units: z.enum(["celsius", "fahrenheit"]),
    humidity: z.number(),
    windSpeed: z.number(),
    observedAt: z.string(),
  }),
  async execute({ city, units }) {
    const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
    geoUrl.searchParams.set("name", city);
    geoUrl.searchParams.set("count", "1");
    geoUrl.searchParams.set("language", "en");
    geoUrl.searchParams.set("format", "json");

    const geoRes = await fetch(geoUrl);
    if (!geoRes.ok) {
      throw new Error(`Geocoding failed (${geoRes.status}) for city "${city}".`);
    }
    const geo = (await geoRes.json()) as {
      results?: Array<{ name: string; country?: string; latitude: number; longitude: number }>;
    };
    const place = geo.results?.[0];
    if (!place) {
      throw new Error(`Could not find a location named "${city}".`);
    }

    const tempUnit = units === "fahrenheit" ? "fahrenheit" : "celsius";
    const windUnit = units === "fahrenheit" ? "mph" : "kmh";

    const wxUrl = new URL("https://api.open-meteo.com/v1/forecast");
    wxUrl.searchParams.set("latitude", String(place.latitude));
    wxUrl.searchParams.set("longitude", String(place.longitude));
    wxUrl.searchParams.set(
      "current",
      "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
    );
    wxUrl.searchParams.set("temperature_unit", tempUnit);
    wxUrl.searchParams.set("wind_speed_unit", windUnit);

    const wxRes = await fetch(wxUrl);
    if (!wxRes.ok) {
      throw new Error(`Weather lookup failed (${wxRes.status}) for "${place.name}".`);
    }
    const wx = (await wxRes.json()) as {
      current?: {
        time: string;
        temperature_2m: number;
        apparent_temperature: number;
        relative_humidity_2m: number;
        weather_code: number;
        wind_speed_10m: number;
      };
    };
    const current = wx.current;
    if (!current) {
      throw new Error(`No current weather data available for "${place.name}".`);
    }

    return {
      city: place.name,
      country: place.country,
      condition: WEATHER_CODES[current.weather_code] ?? "Unknown",
      temperature: current.temperature_2m,
      feelsLike: current.apparent_temperature,
      units,
      humidity: current.relative_humidity_2m,
      windSpeed: current.wind_speed_10m,
      observedAt: current.time,
    };
  },
  toModelOutput(output) {
    const unit = output.units === "fahrenheit" ? "°F" : "°C";
    const windUnit = output.units === "fahrenheit" ? "mph" : "km/h";
    const location = output.country ? `${output.city}, ${output.country}` : output.city;
    return {
      type: "text",
      value:
        `Weather in ${location}: ${output.condition}, ${output.temperature}${unit} ` +
        `(feels like ${output.feelsLike}${unit}), humidity ${output.humidity}%, ` +
        `wind ${output.windSpeed} ${windUnit}.`,
    };
  },
});
