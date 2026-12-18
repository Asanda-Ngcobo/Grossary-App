
require("dotenv").config({ path: ".env.local" });

const {
  reefSparRequest,
} = require("../app/_lib/grocery/providers/spar");

const {
  normalizeReefSparStores,
} = require("../app/_lib/grocery/normalizers/sparStore");

const LATITUDE = -29.8543;
const LONGITUDE = 30.9977;

async function main() {
  try {
    console.log("\n========== SPAR STORE TEST ==========\n");

    // 1. Fetch nearby SPAR stores from ReefAPI
    console.log("Fetching SPAR stores from ReefAPI...");

    const response = await reefSparRequest("/stores", {
      latitude: LATITUDE,
      longitude: LONGITUDE,
      radius_km: 15,
      limit: 100,
      country_code: "ZA",
    });

    // 2. Extract raw stores
    const rawStores =
      response?.data?.stores ||
      response?.stores ||
      [];

    console.log(`\nRaw stores returned: ${rawStores.length}`);

    if (!rawStores.length) {
      console.log("No SPAR stores returned.");
      console.log("Full API response:");
      console.dir(response, { depth: 3 });
      return;
    }

    // 3. Display raw store types
    const rawStoreTypes = [
      ...new Set(
        rawStores.map(
          (store) =>
            store.store_type ||
            store.category ||
            "UNKNOWN"
        )
      ),
    ];

    console.log("\nRaw SPAR store types:");
    console.table(rawStoreTypes.map((type) => ({ type })));

    // 4. Normalize stores
    const normalizedStores =
      normalizeReefSparStores(rawStores);

    console.log(
      `\nNormalized stores: ${normalizedStores.length}`
    );

    if (!normalizedStores.length) {
      console.error(
        "\nStore normalization failed. Inspecting first raw store:"
      );

      console.dir(rawStores[0], { depth: 4 });
      return;
    }

    // 5. Display normalized store types
    const normalizedStoreTypes = [
      ...new Set(
        normalizedStores.map(
          (store) => store.storeType
        )
      ),
    ];

    console.log("\nNormalized SPAR store types:");
    console.table(
      normalizedStoreTypes.map((type) => ({ type }))
    );

    // 6. Display normalized stores
    console.log("\nNormalized SPAR stores:");

    console.table(
      normalizedStores.map((store) => ({
        providerStoreId: store.providerStoreId,
        storeName: store.storeName,
        storeType: store.storeType,
        brand: store.brand,
        street: store.address?.street,
        suburb: store.address?.suburb,
        city: store.address?.city,
        province: store.address?.province,
        latitude: store.latitude,
        longitude: store.longitude,
        distanceKm: store.distanceFromProvider,
        hasRewards: store.hasRewards,
      }))
    );

    // 7. Validation summary
    const invalidStores = normalizedStores.filter(
      (store) =>
        !store.providerStoreId ||
        !store.storeName ||
        !Number.isFinite(store.latitude) ||
        !Number.isFinite(store.longitude)
    );

    console.log("\n========== VALIDATION ==========\n");

    console.log("Raw stores:", rawStores.length);
    console.log("Normalized stores:", normalizedStores.length);
    console.log("Invalid normalized stores:", invalidStores.length);

    console.log("\n========== TEST COMPLETE ==========\n");
  } catch (error) {
    console.error("\nSPAR store test failed:");
    console.error(error.message);

    if (error.response) {
      console.dir(error.response, { depth: 5 });
    }

    console.error(error.stack);
  }
}

main();
