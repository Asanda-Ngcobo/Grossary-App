
function toNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function firstDefined(...values) {
  return values.find(
    value => value !== null &&
      value !== undefined &&
      value !== ""
  ) ?? null;
}

function isDateCurrentlyValid(start, end, now = new Date()) {
  if (!end) return false;

  const endDate = new Date(end);

  if (
    Number.isNaN(endDate.getTime()) ||
    endDate <= now
  ) {
    return false;
  }

  if (start) {
    const startDate = new Date(start);

    if (
      !Number.isNaN(startDate.getTime()) &&
      startDate > now
    ) {
      return false;
    }
  }

  return true;
}

function normalizeSparMechanic(offer, product) {
  if (!offer && !product?.on_promotion) return null;

  const type = String(
    offer?.type ||
    offer?.sub_type ||
    offer?.discount_type ||
    ""
  ).toLowerCase();

  const description = String(
    offer?.description ||
    offer?.label ||
    offer?.name ||
    ""
  ).toLowerCase();

  if (
    type.includes("multi") ||
    toNumber(offer?.multi_buy_quantity) > 1 ||
    /\b\d+\s+for\s+\d+/i.test(description)
  ) {
    return "MULTIBUY";
  }

  if (type.includes("percentage")) {
    return "PERCENTAGE_DISCOUNT";
  }

  if (type.includes("price_reduction")) {
    return "FIXED_PRICE";
  }

  return "UNKNOWN";
}


function normalizeReefSparProduct(product, store = null) {
  if (!product) return null;

  // Normal shelf price.
  const price = toNumber(product.price);

  // Standard promotional price.
  const promoPrice = toNumber(product.promo_price);

  // Loyalty / rewards price.
  const rewardsPrice = toNumber(product.rewards_price);

  const offers = Array.isArray(product.offers)
    ? product.offers
    : [];

  const now = new Date();

  // Standard promotions must not be rewards-only offers.
  const standardOffer =
    offers.find(
      offer =>
        offer.offer_source !== "reward" &&
        offer.card_required !== true
    ) ||
    offers.find(
      offer => offer.offer_source !== "reward"
    ) ||
    null;

  // Rewards offers are kept separate.
  const rewardsOffer = offers
    .filter(
      offer => offer.offer_source === "reward"
    )
    .sort(
      (a, b) =>
        (toNumber(a.promo_price) ?? Infinity) -
        (toNumber(b.promo_price) ?? Infinity)
    )[0] || null;

  // Standard promotion dates.
  const promotionStartsAt = firstDefined(
    standardOffer?.valid_from,
    product.valid_from
  );

  const promotionEndsAt = firstDefined(
    standardOffer?.valid_to,
    product.valid_to
  );

  const promotionIsValid = isDateCurrentlyValid(
    promotionStartsAt,
    promotionEndsAt,
    now
  );

  const validPromoPrice =
    product.on_promotion === true &&
    promotionIsValid &&
    promoPrice !== null &&
    price !== null &&
    promoPrice < price
      ? promoPrice
      : null;

  // Validate rewards price independently.
  const rewardsStartsAt = firstDefined(
    rewardsOffer?.valid_from
  );

  const rewardsEndsAt = firstDefined(
    rewardsOffer?.valid_to
  );

  const rewardsIsValid =
    rewardsOffer
      ? isDateCurrentlyValid(
          rewardsStartsAt,
          rewardsEndsAt,
          now
        )
      : product.card_required === true;

  const validRewardsPrice =
    rewardsIsValid &&
    rewardsPrice !== null &&
    price !== null &&
    rewardsPrice < price
      ? rewardsPrice
      : null;

  // Savings are calculated against normal shelf price.
  const promotionalSavings =
    validPromoPrice !== null
      ? Number((price - validPromoPrice).toFixed(2))
      : 0;

  const loyaltySavings =
    validRewardsPrice !== null
      ? Number((price - validRewardsPrice).toFixed(2))
      : 0;

  const inventoryBalance = toNumber(
    product.inventory?.balance ?? product.stock
  );

  const size = product.size || {};

  const imageUrl =
    product.image ||
    product.images?.[0] ||
    null;

  return {
    retailer: "SPAR",
    source: "reef_spar",

    // Fields required by shared matchProduct().
    productName:
      product.name ||
      product.product_name ||
      "",

    brand:
      product.brand || "",

    inStock:
      inventoryBalance !== null
        ? inventoryBalance > 0
        : null,

    // ReefAPI identifiers.
    providerProductId:
      product.product_id || null,

    storeProductId:
      product.store_product_id || null,

    providerStoreId:
      product.store_id ||
      store?.providerStoreId ||
      store?.provider_store_id ||
      null,

    barcode: product.gtin
      ? String(product.gtin)
      : null,

    barcodes: product.gtin
      ? [String(product.gtin)]
      : [],

    // Normal shelf price.
    price,
    regularPrice: price,

    // Standard promotional pricing.
    promoPrice: validPromoPrice,
    isPromotion: validPromoPrice !== null,
    promotionalSavings,

    // Rewards pricing.
    rewardsPrice: validRewardsPrice,
    loyaltyPrice: validRewardsPrice,
    memberPrice: validRewardsPrice,
    loyaltySavings,

    requiresLoyaltyCard:
      product.card_required === true ||
      rewardsOffer?.card_required === true,

    // Standard promotion metadata.
    promotionType:
      standardOffer?.type || null,

    promotionCode:
      standardOffer?.offer_id || null,

    promotionMessage:
      standardOffer?.description ||
      standardOffer?.label ||
      null,

    promotionMechanic:
      normalizeSparMechanic(
        standardOffer,
        product
      ),

    promotionQuantity: toNumber(
      standardOffer?.multi_buy_quantity
    ),

    promotionBundlePrice: toNumber(
      standardOffer?.multi_buy_total
    ),

    promotionDiscountPercentage: toNumber(
      standardOffer?.saving_percent ??
      product.saving_percent
    ),

    promotionStartsAt,
    promotionEndsAt,

    // Preserve all individual offers, including their dates.
    offers,
    promotions: offers,

    // Rewards offer metadata.
    rewardsPromotion: rewardsOffer,

    rewardsPromotionStartsAt:
      rewardsStartsAt || null,

    rewardsPromotionEndsAt:
      rewardsEndsAt || null,

    // Inventory.
    stockOnHand: inventoryBalance,

    // Product configuration.
    unitOfMeasure:
      size.unit ||
      size.unit_code ||
      null,

    packQuantity: toNumber(size.value),

    volumeMass:
      size.value != null
        ? `${size.value} ${size.unit || ""}`.trim()
        : null,

    imageUrl,

    lowestPrice:
      toNumber(product.lowest_price),

    // Preserve original ReefAPI response.
    raw: product,
  };
}


function normalizeReefSparProducts(products, store = null) {
  if (!Array.isArray(products)) return [];

  return products
    .map(product =>
      normalizeReefSparProduct(product, store)
    )
    .filter(Boolean);
}

function extractReefSparProduct(response) {
  return (
    response?.data?.product ||
    response?.product ||
    null
  );
}

function extractReefSparProducts(response) {
  const data = response?.data;

  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.products)) return data.products;
  if (Array.isArray(data?.results)) return data.results;
  if (Array.isArray(data?.items)) return data.items;

  return [];
}

module.exports = {
  toNumber,
  isDateCurrentlyValid,
  normalizeSparMechanic,
  normalizeReefSparProduct,
  normalizeReefSparProducts,
  extractReefSparProduct,
  extractReefSparProducts,
};
