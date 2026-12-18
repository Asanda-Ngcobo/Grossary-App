
const {
  findSharedShoppingLocations,
} = require("./findSharedShoppingLocations");

const {
  optimizeShoppingLocation,
} = require("./optimizeShoppingLocation");

/*
 * ------------------------------------------------
 * OPTIMIZE NEARBY SHOPPING LOCATIONS
 * ------------------------------------------------
 *
 * Selects only the closest branch for each retailer:
 * - Checkers
 * - Pick n Pay
 * - SPAR
 *
 * Maximum: 3 stores per optimization.
 *
 * Does not loop through every discovered branch.
 */

async function optimizeNearbyShoppingLocations({
  items,
  latitude,
  longitude,
}) {
  try {
    // ---------------------------------------------
    // VALIDATE INPUT
    // ---------------------------------------------

    if (!Array.isArray(items) || items.length === 0) {
      throw new Error("Shopping items are required.");
    }

    if (
      !Number.isFinite(Number(latitude)) ||
      !Number.isFinite(Number(longitude))
    ) {
      throw new Error("Valid user coordinates are required.");
    }

    // ---------------------------------------------
    // DISCOVER NEARBY STORES
    // ---------------------------------------------

    console.log(
      "Starting Grossary Plus store discovery..."
    );

    const discovery =
      await findSharedShoppingLocations(
        latitude,
        longitude
      );

    if (!discovery) {
      throw new Error("Store discovery returned no results.");
    }

    // ---------------------------------------------
    // SELECT CLOSEST BRANCH PER RETAILER
    // ---------------------------------------------

    const closestStores =
      discovery.closestStores || {};

    const location = {
      checkers: closestStores.checkers || null,
      pnp: closestStores.pnp || null,
      spar: closestStores.spar || null,
    };

    // ---------------------------------------------
    // VALIDATE SELECTED STORES
    // ---------------------------------------------

    const selectedStores = Object.entries(location)
      .filter(([, store]) => store?.storeId);

    console.log(
      "Selected closest stores:",
      selectedStores.map(([retailer, store]) => ({
        retailer,
        storeName: store.storeName,
        storeId: store.storeId,
        distanceKm: store.distanceFromUser,
      }))
    );

    if (selectedStores.length === 0) {
      throw new Error(
        "No nearby retailer stores found."
      );
    }

    // ---------------------------------------------
    // OPTIMIZE ONE SHOPPING PLAN
    // ---------------------------------------------

    console.log(
      `Optimizing ${selectedStores.length} selected retailer stores.`
    );

    const result =
      await optimizeShoppingLocation({
        items,
        location,
        latitude,
        longitude,
      });

    if (!result) {
      throw new Error(
        "Shopping optimization returned no result."
      );
    }

    // ---------------------------------------------
    // RETURN RESULTS
    // ---------------------------------------------

    return {
      ...result,

      selectedStores: location,

      storeSources:
        discovery.storeSources || {},

      storeErrors:
        discovery.storeErrors || {},

      userLocation:
        discovery.userLocation || null,
    };

  } catch (error) {
    console.error(
      "Grossary Plus optimization error:",
      error
    );

    throw error;
  }
}

module.exports = {
  optimizeNearbyShoppingLocations,
};
