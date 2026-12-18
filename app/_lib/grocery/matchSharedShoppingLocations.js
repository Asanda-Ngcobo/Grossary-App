
const {
  calculateDistanceKm,
} = require("./utils/distance");

const MAX_SHARED_DISTANCE_KM = 1;

/**
 * Supports common coordinate field names:
 * latitude / longitude
 * lat / lng
 * lat / lon
 */
function getCoordinates(store) {
  const latitude = Number(
    store.latitude ?? store.lat
  );

  const longitude = Number(
    store.longitude ?? store.lng ?? store.lon
  );

  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return { latitude, longitude };
}

function createStoreEntry(store, retailer) {
  return {
    ...store,
    retailer,
  };
}

function getStoreDistance(storeA, storeB) {
  const coordinatesA = getCoordinates(storeA);
  const coordinatesB = getCoordinates(storeB);

  if (!coordinatesA || !coordinatesB) {
    return null;
  }

  const distance = calculateDistanceKm(
    coordinatesA.latitude,
    coordinatesA.longitude,
    coordinatesB.latitude,
    coordinatesB.longitude
  );

  return Number.isFinite(distance) ? distance : null;
}

function getStoreIdentity(store, retailer) {
  return (
    store.providerStoreId ||
    store.storeId ||
    store.id ||
    `${retailer}:${getCoordinates(store)?.latitude}:${getCoordinates(store)?.longitude}`
  );
}

function matchSharedShoppingLocations(
  checkersStores = [],
  pnpStores = [],
  sparStores = [],
  {
    maxPairDistanceKm = MAX_SHARED_DISTANCE_KM,
  } = {}
) {
  const retailerGroups = {
    checkers: checkersStores.map(store =>
      createStoreEntry(store, "checkers")
    ),

    pnp: pnpStores.map(store =>
      createStoreEntry(store, "pnp")
    ),

    spar: sparStores.map(store =>
      createStoreEntry(store, "spar")
    ),
  };

  const retailerKeys = Object.keys(retailerGroups);

  const matches = [];
  const seen = new Set();

  // Find qualifying two-retailer combinations.
  for (let i = 0; i < retailerKeys.length; i++) {
    for (let j = i + 1; j < retailerKeys.length; j++) {
      const retailerA = retailerKeys[i];
      const retailerB = retailerKeys[j];

      for (const storeA of retailerGroups[retailerA]) {
        for (const storeB of retailerGroups[retailerB]) {
          const distanceKm = getStoreDistance(
            storeA,
            storeB
          );

          if (
            distanceKm === null ||
            distanceKm > maxPairDistanceKm
          ) {
            continue;
          }

          const identity = [
            `${retailerA}:${getStoreIdentity(storeA, retailerA)}`,
            `${retailerB}:${getStoreIdentity(storeB, retailerB)}`,
          ].join("|");

          if (seen.has(identity)) continue;

          seen.add(identity);

          matches.push({
            [retailerA]: storeA,
            [retailerB]: storeB,
            retailers: [retailerA, retailerB],
            distanceKm,
            distanceBetweenStoresKm: distanceKm,
          });
        }
      }
    }
  }

  // Find qualifying three-retailer combinations.
  for (const checkers of retailerGroups.checkers) {
    for (const pnp of retailerGroups.pnp) {
      for (const spar of retailerGroups.spar) {
        const pairs = [
          [checkers, pnp],
          [checkers, spar],
          [pnp, spar],
        ];

        const distances = pairs.map(([a, b]) =>
          getStoreDistance(a, b)
        );

        // All three stores must be within the threshold
        // of one another.
        if (
          distances.some(
            distance =>
              distance === null ||
              distance > maxPairDistanceKm
          )
        ) {
          continue;
        }

        const identity = [
          `checkers:${getStoreIdentity(checkers, "checkers")}`,
          `pnp:${getStoreIdentity(pnp, "pnp")}`,
          `spar:${getStoreIdentity(spar, "spar")}`,
        ].join("|");

        if (seen.has(identity)) continue;

        seen.add(identity);

        matches.push({
          checkers,
          pnp,
          spar,
          retailers: ["checkers", "pnp", "spar"],
          distanceKm: Math.max(...distances),
          distanceBetweenStoresKm: Math.max(...distances),
        });
      }
    }
  }

  return matches.sort(
    (a, b) => a.distanceKm - b.distanceKm
  );
}

module.exports = {
  matchSharedShoppingLocations,
};
