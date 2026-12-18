
/*
 * ------------------------------------------------
 * ReefAPI SPAR Provider
 * ------------------------------------------------
 */

const REEF_SPAR_BASE_URL =
  "https://api.reefapi.com/spar-za/v1";

const DEFAULT_TIMEOUT_MS = 12000;

function getErrorMessage(value) {
  if (typeof value === "string") return value;

  if (value instanceof Error) return value.message;

  if (value && typeof value === "object") {
    return (
      value.message ||
      value.description ||
      value.code ||
      JSON.stringify(value)
    );
  }

  return String(value);
}

async function reefSparRequest(
  endpoint,
  body = {},
  {
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = {}
) {
  const apiKey = process.env.REEF_API_KEY;

  if (!apiKey) {
    throw new Error("REEF_API_KEY is not configured.");
  }

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, timeoutMs);

  const startedAt = Date.now();

  try {
    const response = await fetch(
      `${REEF_SPAR_BASE_URL}${endpoint}`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": apiKey,
        },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: controller.signal,
      }
    );

    let result;

    try {
      result = await response.json();
    } catch {
      throw new Error(
        `SPAR API returned invalid JSON. HTTP ${response.status}`
      );
    }

    if (!response.ok || result?.ok === false) {
      const providerError =
        result?.error || result?.message;

      const error = new Error(
        getErrorMessage(providerError) ||
        `SPAR API request failed. HTTP ${response.status}`
      );

      error.status = response.status;
      error.code =
        result?.error?.code ||
        result?.code ||
        "SPAR_API_ERROR";
      error.response = result;

      throw error;
    }

    return result;

  } catch (error) {
    if (
      error.name === "AbortError" ||
      controller.signal.aborted
    ) {
      const timeoutError = new Error(
        `SPAR ${endpoint} request timed out after ${timeoutMs}ms.`
      );

      timeoutError.code = "SPAR_REQUEST_TIMEOUT";
      timeoutError.status = 0;
      timeoutError.timeoutMs = timeoutMs;
      timeoutError.endpoint = endpoint;

      console.error("SPAR REQUEST TIMEOUT:", {
        endpoint,
        timeoutMs,
        durationMs: Date.now() - startedAt,
      });

      throw timeoutError;
    }

    console.error("SPAR REQUEST FAILED:", {
      endpoint,
      durationMs: Date.now() - startedAt,
      code: error.code || null,
      status: error.status || null,
      message: getErrorMessage(error),
    });

    throw error;

  } finally {
    clearTimeout(timeout);
  }
}

/*
 * ------------------------------------------------
 * SEARCH SPAR PRODUCTS
 * ------------------------------------------------
 */

async function searchReefSparProducts(
  query,
  {
    latitude,
    longitude,
    page = 1,
    pageSize = 20,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = {}
) {
  if (!query || typeof query !== "string") {
    throw new Error("A valid SPAR search query is required.");
  }

  const hasLatitude =
    latitude !== undefined && latitude !== null;

  const hasLongitude =
    longitude !== undefined && longitude !== null;

  if (hasLatitude !== hasLongitude) {
    throw new Error(
      "Both latitude and longitude must be provided."
    );
  }

  if (
    hasLatitude &&
    (
      !Number.isFinite(Number(latitude)) ||
      !Number.isFinite(Number(longitude))
    )
  ) {
    throw new Error("Invalid SPAR coordinates.");
  }

  if (!Number.isInteger(Number(page)) || Number(page) < 1) {
    throw new Error("Page must be a positive integer.");
  }

  if (
    !Number.isInteger(Number(pageSize)) ||
    Number(pageSize) < 1
  ) {
    throw new Error("Page size must be a positive integer.");
  }

  const body = {
    query: query.trim(),
    page: Number(page),
    page_size: Number(pageSize),
  };

  if (hasLatitude) {
    body.latitude = Number(latitude);
    body.longitude = Number(longitude);
  }

  return reefSparRequest("/search", body, {
    timeoutMs,
  });
}

/*
 * ------------------------------------------------
 * GET FULL PRODUCT DETAILS
 * ------------------------------------------------
 */

async function getReefSparProductDetails(
  productId,
  {
    latitude,
    longitude,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = {}
) {
  if (!productId) {
    throw new Error("A SPAR product_id is required.");
  }

  const hasLatitude =
    latitude !== undefined && latitude !== null;

  const hasLongitude =
    longitude !== undefined && longitude !== null;

  if (hasLatitude !== hasLongitude) {
    throw new Error(
      "Both latitude and longitude must be provided."
    );
  }

  if (
    hasLatitude &&
    (
      !Number.isFinite(Number(latitude)) ||
      !Number.isFinite(Number(longitude))
    )
  ) {
    throw new Error("Invalid SPAR coordinates.");
  }

  const body = {
    product_id: String(productId),
  };

  if (hasLatitude) {
    body.latitude = Number(latitude);
    body.longitude = Number(longitude);
  }

  return reefSparRequest("/product", body, {
    timeoutMs,
  });
}

module.exports = {
  reefSparRequest,
  searchReefSparProducts,
  getReefSparProductDetails,
};
