
function toNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

function normalizeReefSparStore(store) {
  if (!store || typeof store !== "object") {
    return null;
  }

  const providerStoreId =
    store.store_code ??
    store.store_id ??
    store.id ??
    null;

  const latitude = toNumber(store.latitude);
  const longitude = toNumber(store.longitude);

  if (
    !providerStoreId ||
    !store.name ||
    latitude === null ||
    longitude === null
  ) {
    return null;
  }

  return {
    retailer: "SPAR",

    providerStoreId: String(providerStoreId),

    storeName: String(store.name).trim(),

    storeType:
      store.store_type ||
      store.category ||
      "SPAR",

    brand: store.brand || "SPAR",

    latitude,
    longitude,

    address: {
      street: store.address || "",
      suburb: store.city || "",
      city: store.city || "",
      province: store.province || "",
      postalCode: store.postal_code || "",
      country: "South Africa",
    },

    phone: store.telephone || store.phone || null,

    email: store.email || null,

    hasRewards: Boolean(store.has_rewards),

    hours: store.hours || {},

    distanceFromProvider: toNumber(
      store.distance_km_computed
    ),

    imageUrl: store.image || store.image_url || null,

    raw: store,
  };
}

function normalizeReefSparStores(response) {
  const rawStores = Array.isArray(response)
    ? response
    : response?.data?.stores ||
      response?.stores ||
      [];

  console.log(
    `SPAR STORE EXTRACTION: ${rawStores.length} raw stores`
  );

  const normalizedStores = rawStores
    .map(normalizeReefSparStore)
    .filter(Boolean);

  console.log(
    `SPAR STORE NORMALIZATION: ${normalizedStores.length} normalized stores`
  );

  return normalizedStores;
}

module.exports = {
  normalizeReefSparStore,
  normalizeReefSparStores,
};
