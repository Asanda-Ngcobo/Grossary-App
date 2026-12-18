
const BASE_URL =
  "https://api.parse.bot/scraper/b87810bc-903f-41b8-b38d-c5c911cab324";

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_RETRIES = 1;

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/*
 * ------------------------------------------------
 * Parse API request
 * ------------------------------------------------
 *
 * Timeout: 15 seconds
 * Retries: 1
 *
 * Retry only temporary failures:
 * - Network errors
 * - Timeouts
 * - HTTP 408
 * - HTTP 429
 * - HTTP 5xx
 *
 * Do not retry:
 * - HTTP 400
 * - HTTP 401
 * - HTTP 403
 * - Other permanent client errors
 * ------------------------------------------------
 */

async function parseRequest(
  endpoint,
  {
    params = {},
    retries = DEFAULT_RETRIES,
    timeout = DEFAULT_TIMEOUT_MS,
  } = {}
) {
  const apiKey =
    process.env.PARSE_API_KEY;

  if (!apiKey) {
    throw new Error(
      "PARSE_API_KEY is missing."
    );
  }

  const url = new URL(
    `${BASE_URL}/${endpoint}`
  );

  for (const [key, value] of Object.entries(params)) {
    if (
      value !== undefined &&
      value !== null &&
      value !== ""
    ) {
      url.searchParams.set(
        key,
        typeof value === "object"
          ? JSON.stringify(value)
          : String(value)
      );
    }
  }

  for (
    let attempt = 0;
    attempt <= retries;
    attempt++
  ) {
    try {
      console.log(
        `Parse PnP request: ${endpoint} (attempt ${attempt + 1}/${retries + 1})`
      );

      const response = await fetch(
        url.toString(),
        {
          method: "GET",

          headers: {
            "X-API-Key": apiKey,
            Accept: "application/json",
          },

          cache: "no-store",

          signal: AbortSignal.timeout(timeout),
        }
      );

      if (!response.ok) {
        const errorBody =
          await response.text();

        const error = new Error(
          `Parse PnP API ${response.status}: ${errorBody}`
        );

        error.status = response.status;

        throw error;
      }

      return await response.json();

    } catch (error) {
      const isTimeout =
        error.name === "TimeoutError" ||
        error.name === "AbortError";

      const isNetworkError =
        !error.status;

      const isTemporaryHttpError =
        error.status === 408 ||
        error.status === 429 ||
        error.status >= 500;

      const shouldRetry =
        attempt < retries &&
        (
          isTimeout ||
          isNetworkError ||
          isTemporaryHttpError
        );

      if (!shouldRetry) {
        console.error(
          `Parse PnP request failed: ${endpoint}`,
          {
            message: error.message,
            status: error.status || null,
            timeout: isTimeout,
          }
        );

        throw error;
      }

      const delay =
        1500 * (attempt + 1);

      console.warn(
        `Parse PnP request failed. Retrying ${attempt + 1}/${retries} in ${delay}ms...`,
        error.message
      );

      await sleep(delay);
    }
  }

  throw new Error(
    `Parse PnP request failed: ${endpoint}`
  );
}

/*
 * ------------------------------------------------
 * Generic product search
 * ------------------------------------------------
 */

async function searchPnpProducts(
  query,
  {
    page = 0,
    pageSize = 20,
    sort = "relevance",
    filters = null,
  } = {}
) {
  return parseRequest(
    "search_products",
    {
      params: {
        query,
        page,
        page_size: pageSize,
        sort,
        filters,
      },
    }
  );
}

/*
 * ------------------------------------------------
 * Store-specific product search
 * ------------------------------------------------
 */

async function searchPnpStoreProducts(
  query,
  storeId,
  {
    page = 0,
    pageSize = 20,
  } = {}
) {
  if (!query) {
    throw new Error(
      "PnP product query is required."
    );
  }

  if (!storeId) {
    throw new Error(
      "PnP storeId is required."
    );
  }

  return parseRequest(
    "search_store_products",
    {
      params: {
        query,
        store_id: storeId,
        page,
        page_size: pageSize,
      },
    }
  );
}

/*
 * ------------------------------------------------
 * Store search
 * ------------------------------------------------
 */

async function getPnpStores(query = null) {
  return parseRequest(
    "get_stores",
    {
      params: {
        query,
      },
    }
  );
}

/*
 * ------------------------------------------------
 * Exports
 * ------------------------------------------------
 */

module.exports = {
  parseRequest,
  searchPnpProducts,
  searchPnpStoreProducts,
  getPnpStores,
};
