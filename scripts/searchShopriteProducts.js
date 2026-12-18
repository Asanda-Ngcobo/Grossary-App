
async function searchReefProducts(
  query,
  {
    latitude,
    longitude,
    page = 1,
    pageSize = 20,
  } = {}
) {
  // Validate search query
  if (
    typeof query !== "string" ||
    !query.trim()
  ) {
    throw new Error(
      "A valid SPAR product search query is required."
    );
  }

  // Validate pagination
  if (
    !Number.isInteger(page) ||
    page < 1
  ) {
    throw new Error(
      "Page must be a positive integer."
    );
  }

  if (
    !Number.isInteger(pageSize) ||
    pageSize < 1
  ) {
    throw new Error(
      "Page size must be a positive integer."
    );
  }

  // Validate coordinates when supplied
  if (
    (latitude != null && !Number.isFinite(Number(latitude))) ||
    (longitude != null && !Number.isFinite(Number(longitude)))
  ) {
    throw new Error(
      "Latitude and longitude must be valid numbers."
    );
  }

  if (
    (latitude == null) !==
    (longitude == null)
  ) {
    throw new Error(
      "Both latitude and longitude must be provided together."
    );
  }

  const apiKey = process.env.REEF_API_KEY;

  if (!apiKey) {
    throw new Error(
      "REEF_API_KEY is missing."
    );
  }

  const response = await fetch(
    "https://api.reefapi.com/spar-za/v1/search",
    {
      method: "POST",

      headers: {
        "x-api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },

      body: JSON.stringify({
        query: query.trim(),

        page,

        page_size: pageSize,

        ...(latitude != null && longitude != null
          ? {
              latitude: Number(latitude),
              longitude: Number(longitude),
            }
          : {}),
      }),
    }
  );

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error(
      `SPAR search API returned an invalid JSON response. HTTP ${response.status}.`
    );
  }

  if (!response.ok || result?.ok !== true) {
    const errorMessage =
      typeof result?.error === "string"
        ? result.error
        : result?.error?.message;

    throw new Error(
      errorMessage ||
      `SPAR search API failed. HTTP ${response.status}.`
    );
  }

  return result;
}

module.exports = {
  searchReefProducts,
};
