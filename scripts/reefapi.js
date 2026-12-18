
const BASE_URL =
  "https://api.reefapi.com/spar-za/v1";

function getApiKey() {
  const apiKey = process.env.REEF_API_KEY;

  if (!apiKey) {
    throw new Error("REEF_API_KEY is missing.");
  }

  return apiKey;
}

async function makeRequest(endpoint, payload) {
  const response = await fetch(
    `${BASE_URL}/${endpoint}`,
    {
      method: "POST",
      headers: {
        "x-api-key": getApiKey(),
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(payload),
    }
  );

  let result;

  try {
    result = await response.json();
  } catch {
    throw new Error(
      `SPAR API returned invalid JSON. HTTP ${response.status}.`
    );
  }

  if (!response.ok || result?.ok !== true) {
    const message =
      typeof result?.error === "string"
        ? result.error
        : result?.error?.message;

    throw new Error(
      message ||
      `SPAR API request failed. HTTP ${response.status}.`
    );
  }

  return result;
}

/*
 * ----------------------------------------
 * SEARCH SPAR PRODUCTS
 * ----------------------------------------
 */

async function searchReefProducts(
  query,
  {
    latitude,
    longitude,
    page = 1,
    pageSize = 20,
  } = {}
) {
  if (
    typeof query !== "string" ||
    !query.trim()
  ) {
    throw new Error(
      "A valid SPAR product search query is required."
    );
  }

  if (!Number.isInteger(page) || page < 1) {
    throw new Error(
      "Page must be a positive integer."
    );
  }

  if (
    !Number.isInteger(pageSize) ||
    pageSize < 1 ||
    pageSize > 100
  ) {
    throw new Error(
      "Page size must be between 1 and 100."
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

  if (
    latitude != null &&
    (
      !Number.isFinite(Number(latitude)) ||
      !Number.isFinite(Number(longitude))
    )
  ) {
    throw new Error(
      "Invalid latitude or longitude."
    );
  }

  return makeRequest("search", {
    query: query.trim(),
    page,
    page_size: pageSize,

    ...(latitude != null
      ? {
          latitude: Number(latitude),
          longitude: Number(longitude),
        }
      : {}),
  });
}

/*
 * ----------------------------------------
 * GET SPAR PRODUCT DETAILS
 * ----------------------------------------
 */

async function getProduct({
  productId,
  latitude,
  longitude,
  storeId,
  chain,
}) {
  if (
    typeof productId !== "string" ||
    !productId.trim()
  ) {
    throw new Error(
      "A valid SPAR product ID is required."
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

  if (
    latitude != null &&
    (
      !Number.isFinite(Number(latitude)) ||
      !Number.isFinite(Number(longitude))
    )
  ) {
    throw new Error(
      "Invalid latitude or longitude."
    );
  }

  return makeRequest("product", {
    product_id: productId.trim(),

    ...(latitude != null
      ? {
          latitude: Number(latitude),
          longitude: Number(longitude),
        }
      : {}),

    ...(storeId ? { store_id: storeId } : {}),
    ...(chain ? { chain } : {}),
  });
}

module.exports = {
  searchReefProducts,
  getProduct,
};
