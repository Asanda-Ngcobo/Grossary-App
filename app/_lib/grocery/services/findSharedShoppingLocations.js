
const {
  findCheckersStores,
} = require("../providers/checkers");

const {
  getPnpStores,
} = require("../providers/pnp");

const {
  reefSparRequest,
} = require("../providers/spar");

const {
  normalizeCheckersStores,
} = require("../normalizers/checkersStore");

const {
  normalizePnpStores,
} = require("../normalizers/pnpStore");

const {
  normalizeReefSparStores,
} = require("../normalizers/sparStore");

const {
  filterPnpGroceryStores,
} = require("../filters/isPnpGroceryStore");

const {
  calculateDistanceKm,
} = require("../utils/distance");

const {
  reverseGeocode,
} = require("../location/reverseGeocode");

const {
  matchSharedShoppingLocations,
} = require("../matchSharedShoppingLocations");

const {
  getFreshCachedStoresNearby,
  saveStoresToCache,
} = require("./storeCache");

const MAX_USER_DISTANCE_KM = 5;

/*
 * ------------------------------------------------
 * Validate coordinates
 * ------------------------------------------------
 */

function hasValidCoordinates(store) {
  if (!store) return false;

  const latitude = store.latitude;
  const longitude = store.longitude;

  return (
    latitude !== null &&
    latitude !== undefined &&
    latitude !== "" &&
    longitude !== null &&
    longitude !== undefined &&
    longitude !== "" &&
    Number.isFinite(Number(latitude)) &&
    Number.isFinite(Number(longitude))
  );
}

/*
 * ------------------------------------------------
 * Add distance from user
 * ------------------------------------------------
 */

function addDistanceFromUser(
  stores,
  latitude,
  longitude
) {
  return (stores || [])
    .map(store => {
      if (!hasValidCoordinates(store)) {
        return null;
      }

      const distanceFromUser = calculateDistanceKm(
        Number(latitude),
        Number(longitude),
        Number(store.latitude),
        Number(store.longitude)
      );

      if (!Number.isFinite(distanceFromUser)) {
        return null;
      }

      return {
        ...store,
        distanceFromUser,
      };
    })
    .filter(
      store =>
        store &&
        store.distanceFromUser <= MAX_USER_DISTANCE_KM
    )
    .sort(
      (a, b) =>
        a.distanceFromUser - b.distanceFromUser
    );
}

/*
 * ------------------------------------------------
 * Select ONLY the closest branch per retailer
 * ------------------------------------------------
 *
 * This function never returns multiple branches.
 *
 * The distance is recalculated using the user's
 * coordinates rather than trusting provider order.
 * ------------------------------------------------
 */

function selectClosestStore(
  stores,
  latitude,
  longitude
) {
  const rankedStores = addDistanceFromUser(
    stores,
    latitude,
    longitude
  );

  return rankedStores.length > 0
    ? rankedStores[0]
    : null;
}

/*
 * ------------------------------------------------
 * Calculate distance from user to shared location
 * ------------------------------------------------
 */

function getSharedLocationDistanceFromUser(
  userLatitude,
  userLongitude,
  match
) {
  const validStores = [
    match?.checkers,
    match?.pnp,
    match?.spar,
  ].filter(hasValidCoordinates);

  if (validStores.length < 2) {
    return Infinity;
  }

  const midpointLatitude =
    validStores.reduce(
      (sum, store) =>
        sum + Number(store.latitude),
      0
    ) / validStores.length;

  const midpointLongitude =
    validStores.reduce(
      (sum, store) =>
        sum + Number(store.longitude),
      0
    ) / validStores.length;

  return calculateDistanceKm(
    Number(userLatitude),
    Number(userLongitude),
    midpointLatitude,
    midpointLongitude
  );
}

/*
 * ------------------------------------------------
 * Load Checkers stores
 * ------------------------------------------------
 */

async function getCheckersStoresForUser({
  latitude,
  longitude,
}) {
  // CACHE FIRST

  try {
    const cachedStores =
      await getFreshCachedStoresNearby({
        retailer: "Checkers",
        latitude,
        longitude,
        maxDistanceKm: MAX_USER_DISTANCE_KM,
      });

    if (cachedStores.length > 0) {
      console.log(
        `✓ Checkers store cache hit: ${cachedStores.length} nearby stores`
      );

      return {
        stores: cachedStores,
        source: "cache",
        error: null,
      };
    }
  } catch (error) {
    console.error(
      "Checkers store cache lookup failed:",
      error.message
    );
  }

  // PROVIDER FALLBACK

  console.log(
    "✗ No fresh Checkers stores found within cache radius"
  );

  console.log(
    "→ Fetching Checkers stores from Parse..."
  );

  try {
    const response = await findCheckersStores(
      latitude,
      longitude
    );

    const rawStores =
      response?.data?.stores ||
      response?.stores ||
      response?.data ||
      [];

    const normalizedStores =
      normalizeCheckersStores(rawStores);

    if (normalizedStores.length > 0) {
      try {
        await saveStoresToCache({
          retailer: "Checkers",
          stores: normalizedStores,
        });

        console.log(
          `✓ Cached ${normalizedStores.length} Checkers stores`
        );
      } catch (error) {
        console.error(
          "Checkers store cache save failed:",
          error.message
        );
      }
    }

    return {
      stores: addDistanceFromUser(
        normalizedStores,
        latitude,
        longitude
      ),
      source: "api",
      error: null,
    };
  } catch (error) {
    console.error(
      "Checkers store discovery failed:",
      error.message
    );

    return {
      stores: [],
      source: "unavailable",
      error: error.message,
    };
  }
}

/*
 * ------------------------------------------------
 * Load Pick n Pay stores
 * ------------------------------------------------
 *
 * PnP failures are isolated.
 * A Parse timeout must not crash Grossary Plus.
 * ------------------------------------------------
 */

async function getPnpStoresForUser({
  latitude,
  longitude,
  locationQuery,
}) {
  // CACHE FIRST

  try {
    const cachedStores =
      await getFreshCachedStoresNearby({
        retailer: "Pick n Pay",
        latitude,
        longitude,
        maxDistanceKm: MAX_USER_DISTANCE_KM,
      });

    if (cachedStores.length > 0) {
      console.log(
        `✓ PnP store cache hit: ${cachedStores.length} nearby stores`
      );

      return {
        stores: cachedStores,
        source: "cache",
        error: null,
      };
    }
  } catch (error) {
    console.error(
      "PnP store cache lookup failed:",
      error.message
    );
  }

  // PROVIDER FALLBACK

  console.log(
    "✗ No fresh PnP stores found within cache radius"
  );

  console.log(
    "→ Fetching PnP stores from Parse..."
  );

  try {
    if (!locationQuery) {
      throw new Error(
        "PnP location query is missing"
      );
    }

    const response = await getPnpStores(locationQuery);

    const normalizedStores =
      normalizePnpStores(response);

    const filteredStores =
      filterPnpGroceryStores(normalizedStores);

    if (filteredStores.length > 0) {
      try {
        await saveStoresToCache({
          retailer: "Pick n Pay",
          stores: filteredStores,
        });

        console.log(
          `✓ Cached ${filteredStores.length} PnP stores`
        );
      } catch (error) {
        console.error(
          "PnP store cache save failed:",
          error.message
        );
      }
    }

    return {
      stores: addDistanceFromUser(
        filteredStores,
        latitude,
        longitude
      ),
      source: "api",
      error: null,
    };
  } catch (error) {
    console.error(
      "PnP store discovery failed:",
      error.message
    );

    return {
      stores: [],
      source: "unavailable",
      error: error.message,
    };
  }
}

/*
 * ------------------------------------------------
 * Load SPAR stores
 * ------------------------------------------------
 */

async function getSparStoresForUser({
  latitude,
  longitude,
}) {
  // CACHE FIRST

  try {
    const cachedStores =
      await getFreshCachedStoresNearby({
        retailer: "SPAR",
        latitude,
        longitude,
        maxDistanceKm: MAX_USER_DISTANCE_KM,
      });

    if (cachedStores.length > 0) {
      console.log(
        `✓ SPAR store cache hit: ${cachedStores.length} nearby stores`
      );

      return {
        stores: cachedStores,
        source: "cache",
        error: null,
      };
    }
  } catch (error) {
    console.error(
      "SPAR store cache lookup failed:",
      error.message
    );
  }

  // REEFAPI FALLBACK

  console.log(
    "✗ No fresh SPAR stores found within cache radius"
  );

  console.log(
    "→ Fetching SPAR stores from ReefAPI..."
  );

  try {
    const response = await reefSparRequest(
      "/stores",
      {
        latitude,
        longitude,
        radius_km: MAX_USER_DISTANCE_KM,
        limit: 100,
        country_code: "ZA",
      }
    );

    const normalizedStores =
      normalizeReefSparStores(response);

    console.log(
      `SPAR stores normalized: ${normalizedStores.length}`
    );

    if (normalizedStores.length === 0) {
      return {
        stores: [],
        source: "api",
        error: null,
      };
    }

    try {
      await saveStoresToCache({
        retailer: "SPAR",
        stores: normalizedStores,
      });

      console.log(
        `✓ Cached ${normalizedStores.length} SPAR stores`
      );
    } catch (error) {
      console.error(
        "SPAR store cache save failed:",
        error.message
      );
    }

    return {
      stores: addDistanceFromUser(
        normalizedStores,
        latitude,
        longitude
      ),
      source: "api",
      error: null,
    };
  } catch (error) {
    console.error(
      "SPAR store provider failed:",
      error.message
    );

    return {
      stores: [],
      source: "unavailable",
      error: error.message,
    };
  }
}

/*
 * ------------------------------------------------
 * Find the closest store for each retailer
 * ------------------------------------------------
 *
 * IMPORTANT:
 *
 * 1. Discover nearby stores for all retailers.
 * 2. Calculate their distances from the user.
 * 3. Select ONE Checkers branch.
 * 4. Select ONE Pick n Pay branch.
 * 5. Select ONE SPAR branch.
 * 6. Return no more than three stores.
 *
 * No branch combinations are evaluated here.
 * ------------------------------------------------
 */

async function findSharedShoppingLocations(
  latitude,
  longitude
) {
  latitude = Number(latitude);
  longitude = Number(longitude);

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    throw new Error(
      "Invalid user coordinates."
    );
  }

  // REVERSE GEOCODE USER

  let userLocation = {};

  try {
    userLocation = await reverseGeocode(
      latitude,
      longitude
    );
  } catch (error) {
    console.error(
      "Reverse geocoding failed:",
      error.message
    );
  }

  const locationQuery =
    userLocation?.city ||
    userLocation?.suburb ||
    userLocation?.town ||
    userLocation?.municipality ||
    null;

  console.log(
    "Grossary Plus coordinates:",
    {
      latitude,
      longitude,
      location: locationQuery,
    }
  );

  // LOAD ALL THREE RETAILERS INDEPENDENTLY

  const [
    checkersResult,
    pnpResult,
    sparResult,
  ] = await Promise.all([
    getCheckersStoresForUser({
      latitude,
      longitude,
    }),

    getPnpStoresForUser({
      latitude,
      longitude,
      locationQuery,
    }),

    getSparStoresForUser({
      latitude,
      longitude,
    }),
  ]);

  // DISCOVERED STORES

  const allCheckersStores =
    checkersResult.stores || [];

  const allPnpStores =
    pnpResult.stores || [];

  const allSparStores =
    sparResult.stores || [];

  console.log(
    `Checkers branches discovered within ${MAX_USER_DISTANCE_KM} km: ${allCheckersStores.length}`
  );

  console.log(
    `Pick n Pay branches discovered within ${MAX_USER_DISTANCE_KM} km: ${allPnpStores.length}`
  );

  console.log(
    `SPAR branches discovered within ${MAX_USER_DISTANCE_KM} km: ${allSparStores.length}`
  );

  // SELECT ONLY THE CLOSEST BRANCH PER RETAILER

  const closestCheckersStore = selectClosestStore(
    allCheckersStores,
    latitude,
    longitude
  );

  const closestPnpStore = selectClosestStore(
    allPnpStores,
    latitude,
    longitude
  );

  const closestSparStore = selectClosestStore(
    allSparStores,
    latitude,
    longitude
  );

  // LOG SELECTED BRANCHES

  console.log(
    "Selected closest Checkers:",
    closestCheckersStore
      ? {
          store: closestCheckersStore.storeName,
          storeId: closestCheckersStore.storeId,
          distanceKm:
            closestCheckersStore.distanceFromUser,
        }
      : "No nearby Checkers store found"
  );

  console.log(
    "Selected closest Pick n Pay:",
    closestPnpStore
      ? {
          store: closestPnpStore.storeName,
          storeId: closestPnpStore.storeId,
          distanceKm:
            closestPnpStore.distanceFromUser,
        }
      : "No nearby Pick n Pay store found"
  );

  console.log(
    "Selected closest SPAR:",
    closestSparStore
      ? {
          store: closestSparStore.storeName,
          storeId: closestSparStore.storeId,
          distanceKm:
            closestSparStore.distanceFromUser,
        }
      : "No nearby SPAR store found"
  );

  // ONLY ONE STORE PER RETAILER IS RETURNED

  const nearbyCheckersStores =
    closestCheckersStore
      ? [closestCheckersStore]
      : [];

  const nearbyPnpStores =
    closestPnpStore
      ? [closestPnpStore]
      : [];

  const nearbySparStores =
    closestSparStore
      ? [closestSparStore]
      : [];

  const selectedStoreCount =
    nearbyCheckersStores.length +
    nearbyPnpStores.length +
    nearbySparStores.length;

  console.log(
    `Total stores selected for Grossary Plus: ${selectedStoreCount}`
  );

  console.log(
    "Maximum one branch per retailer. No additional branches will be evaluated."
  );

  // OPTIONAL SHARED-LOCATION MATCHING
  // This now receives at most one store per retailer.

  const matchedLocations =
    matchSharedShoppingLocations(
      nearbyCheckersStores,
      nearbyPnpStores,
      nearbySparStores
    );

  const sharedLocations = matchedLocations
    .map(match => ({
      ...match,

      distanceFromUserKm:
        getSharedLocationDistanceFromUser(
          latitude,
          longitude,
          match
        ),
    }))
    .filter(match =>
      Number.isFinite(match.distanceFromUserKm)
    )
    .sort((a, b) => {
      const distanceA = Number(a.distanceKm);
      const distanceB = Number(b.distanceKm);

      if (
        Number.isFinite(distanceA) &&
        Number.isFinite(distanceB) &&
        distanceA !== distanceB
      ) {
        return distanceA - distanceB;
      }

      return (
        a.distanceFromUserKm -
        b.distanceFromUserKm
      );
    });

  console.log(
    `Shared location matches among selected stores: ${sharedLocations.length}`
  );

  // RETURN SELECTED STORES

  return {
    userLocation,

    // These arrays now contain ZERO or ONE store each.
    checkersStores: nearbyCheckersStores,
    pnpStores: nearbyPnpStores,
    sparStores: nearbySparStores,

    // Direct access to the selected closest branches.
    closestStores: {
      checkers: closestCheckersStore,
      pnp: closestPnpStore,
      spar: closestSparStore,
    },

    sharedLocations,

    storeSources: {
      checkers: checkersResult.source,
      pnp: pnpResult.source,
      spar: sparResult.source,
    },

    storeErrors: {
      checkers: checkersResult.error || null,
      pnp: pnpResult.error || null,
      spar: sparResult.error || null,
    },
  };
}

/*
 * ------------------------------------------------
 * Exports
 * ------------------------------------------------
 */

module.exports = {
  findSharedShoppingLocations,

  getSharedLocationDistanceFromUser,

  getCheckersStoresForUser,
  getPnpStoresForUser,
  getSparStoresForUser,

  addDistanceFromUser,
  selectClosestStore,
};
