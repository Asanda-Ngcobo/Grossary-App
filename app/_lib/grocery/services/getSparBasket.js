
const {
  searchReefSparProducts,
  getReefSparProductDetails,
} = require("../providers/spar");

const {
  normalizeReefSparProduct,
  normalizeReefSparProducts,
  extractReefSparProduct,
  extractReefSparProducts,
} = require("../normalizers/spar");

const {
  matchProduct,
} = require("../matchProduct");

const {
  getFreshCachedProducts,
  saveProductsToCache,
} = require("./productPriceCache");


/*
 * ------------------------------------------------
 * BUILD SPAR SEARCH QUERY
 * ------------------------------------------------
 */

function buildSparSearchQuery(item) {
  return [
    item?.item_brand,
    item?.item_name,
    item?.item_volume_mass,
    item?.item_unit,
  ]
    .filter(value =>
      value !== null &&
      value !== undefined &&
      String(value).trim() !== ""
    )
    .join(" ");
}


/*
 * ------------------------------------------------
 * EXTRACT SPAR PRODUCTS
 * ------------------------------------------------
 */

function extractSparProducts(response) {
  return extractReefSparProducts(response);
}


/*
 * ------------------------------------------------
 * QUANTITY
 * ------------------------------------------------
 */

function getQuantity(item) {
  const quantity = Number(item?.item_quantity);

  return (
    Number.isFinite(quantity) &&
    quantity > 0
  )
    ? quantity
    : 1;
}


/*
 * ------------------------------------------------
 * PRICE HELPERS
 * ------------------------------------------------
 */

function getValidPrice(value) {
  if (
    value === null ||
    value === undefined ||
    value === ""
  ) {
    return null;
  }

  const price = Number(value);

  return (
    Number.isFinite(price) &&
    price >= 0
  )
    ? price
    : null;
}


/*
 * ------------------------------------------------
 * DATE VALIDATION
 * ------------------------------------------------
 */

function isDateActive(
  start,
  end,
  now = new Date()
) {
  // Without an end date, validity cannot be confirmed.
  if (!end) return false;

  const endDate = new Date(end);

  if (
    Number.isNaN(endDate.getTime()) ||
    endDate.getTime() < now.getTime()
  ) {
    return false;
  }

  if (start) {
    const startDate = new Date(start);

    if (
      Number.isNaN(startDate.getTime()) ||
      startDate.getTime() > now.getTime()
    ) {
      return false;
    }
  }

  return true;
}


/*
 * ------------------------------------------------
 * GET ALL SPAR OFFERS
 * ------------------------------------------------
 *
 * ReefAPI may return offers separately from
 * the product-level promotions property.
 *
 * Always prioritize the original offers array.
 * ------------------------------------------------
 */

function getSparOffers(product) {
  const possibleOfferArrays = [
    product?.offers,
    product?.raw?.offers,
    product?.promotions,
    product?.raw?.promotions,
  ];

  return (
    possibleOfferArrays.find(
      offers =>
        Array.isArray(offers) &&
        offers.length > 0
    ) || []
  );
}

function getOfferField(offer, fields) {
  for (const field of fields) {
    const value =
      offer?.[field] ??
      offer?.raw?.[field];

    if (
      value !== null &&
      value !== undefined &&
      value !== ""
    ) {
      return value;
    }
  }

  return null;
}

/*
 * ------------------------------------------------
 * GET STANDARD PROMOTION
 * ------------------------------------------------
 *
 * Excludes rewards-only offers.
 *
 * Standard promotional pricing may include
 * online offers that do not require a loyalty card.
 * ------------------------------------------------
 */

function getStandardPromotion(
  product,
  now = new Date()
) {
  const offers = getSparOffers(product);

  const validOffers = offers.filter(offer => {
    if (!offer) return false;

    if (offer.offer_source === "reward") {
      return false;
    }

    if (offer.card_required === true) {
      return false;
    }

    return isDateActive(
      offer.valid_from,
      offer.valid_to,
      now
    );
  });

  return validOffers
    .sort((a, b) => {
      const priceA = getValidPrice(a.promo_price);
      const priceB = getValidPrice(b.promo_price);

      return (
        (priceA ?? Infinity) -
        (priceB ?? Infinity)
      );
    })[0] || null;
}


/*
 * ------------------------------------------------
 * GET REWARDS PROMOTION
 * ------------------------------------------------
 *
 * Rewards offers are evaluated independently
 * from standard promotional offers.
 * ------------------------------------------------
 */

function getRewardsPromotion(
  product,
  now = new Date()
) {
  const offers = getSparOffers(product);

  const validOffers = offers.filter(offer => {
    if (!offer) return false;

    const isRewardsOffer =
      offer.offer_source === "reward" ||
      offer.card_required === true;

    if (!isRewardsOffer) {
      return false;
    }

    return isDateActive(
      offer.valid_from,
      offer.valid_to,
      now
    );
  });

  return validOffers
    .sort((a, b) => {
      const priceA = getValidPrice(a.promo_price);
      const priceB = getValidPrice(b.promo_price);

      return (
        (priceA ?? Infinity) -
        (priceB ?? Infinity)
      );
    })[0] || null;
}


/*
 * ------------------------------------------------
 * CHECK PRODUCT-LEVEL PROMOTION DATES
 * ------------------------------------------------
 */

function isPromotionActive(
  product,
  now = new Date()
) {
  const start =
    product?.promotionStartsAt ||
    product?.raw?.valid_from;

  const end =
    product?.promotionEndsAt ||
    product?.raw?.valid_to;

  return isDateActive(
    start,
    end,
    now
  );
}


/*
 * ------------------------------------------------
 * GET STANDARD PROMOTIONAL PRICE
 * ------------------------------------------------
 *
 * First use a verified standard offer.
 *
 * If no offer is available, fall back to the
 * product-level promo_price and its product dates.
 * ------------------------------------------------
 */

function getValidStandardPromoPrice(
  product,
  standardOffer,
  now = new Date()
) {
  const normalPrice = getValidPrice(product?.price);

  if (normalPrice === null) {
    return null;
  }

  if (standardOffer) {
    const offerPrice = getValidPrice(
      standardOffer.promo_price
    );

    if (
      offerPrice !== null &&
      offerPrice < normalPrice
    ) {
      return offerPrice;
    }
  }

  const rawPromoPrice = getValidPrice(
    product?.promoPrice ??
    product?.raw?.promo_price
  );

  if (
    rawPromoPrice === null ||
    rawPromoPrice >= normalPrice
  ) {
    return null;
  }

  // If offers exist but none is a valid standard offer,
  // do not accidentally use a rewards-only promotion.
  const offers = getSparOffers(product);

  if (offers.length > 0 && !standardOffer) {
    return null;
  }

  const productPromotionActive =
    product?.isPromotion === true &&
    isPromotionActive(product, now);

  return productPromotionActive
    ? rawPromoPrice
    : null;
}


/*
 * ------------------------------------------------
 * GET REWARDS PRICE
 * ------------------------------------------------
 *
 * Rewards pricing must be backed by a currently
 * valid rewards offer.
 *
 * Never use lowest_price as the rewards price.
 * Never assume rewards and standard discounts stack.
 * ------------------------------------------------
 */

function getValidRewardsPrice(
  product,
  rewardsOffer,
  now = new Date()
) {
  const normalPrice = getValidPrice(product?.price);

  if (normalPrice === null) {
    return null;
  }

  if (rewardsOffer) {
    const offerPrice = getValidPrice(
      rewardsOffer.promo_price
    );

    if (
      offerPrice !== null &&
      offerPrice < normalPrice
    ) {
      return offerPrice;
    }
  }

  /*
   * Product-level rewards_price fallback.
   *
   * Only use this when there are no offer records
   * to evaluate and the product-level card flag
   * and dates establish eligibility.
   */

  const offers = getSparOffers(product);

  if (offers.length > 0) {
    return null;
  }

  const requiresCard =
    product?.requiresLoyaltyCard === true ||
    product?.raw?.card_required === true;

  if (!requiresCard) {
    return null;
  }

  const rewardsPrice = getValidPrice(
    product?.loyaltyPrice ??
    product?.rewardsPrice ??
    product?.memberPrice ??
    product?.raw?.rewards_price
  );

  if (
    rewardsPrice === null ||
    rewardsPrice >= normalPrice
  ) {
    return null;
  }

  const rewardsDatesActive = isDateActive(
    product?.promotionStartsAt ||
      product?.raw?.valid_from,
    product?.promotionEndsAt ||
      product?.raw?.valid_to,
    now
  );

  return rewardsDatesActive
    ? rewardsPrice
    : null;
}


/*
 * ------------------------------------------------
 * CALCULATE SPAR PRODUCT PRICING
 * ------------------------------------------------
 *
 * Priority:
 *
 * 1. Normal shelf price
 * 2. Standard promotion
 * 3. Rewards price, if enabled and eligible
 *
 * The lowest single eligible price is selected.
 *
 * Discounts are never stacked.
 * ------------------------------------------------
 */

function calculateSparProductPricing(
  product,
  quantity,
  {
    useLoyaltyPricing = true,
    now = new Date(),
  } = {}
) {
  const normalUnitPrice = getValidPrice(
    product?.price
  );

  if (normalUnitPrice === null) {
    return null;
  }

  const normalTotal = Number(
    (normalUnitPrice * quantity).toFixed(2)
  );

  const standardOffer = getStandardPromotion(
    product,
    now
  );

  const rewardsOffer = getRewardsPromotion(
    product,
    now
  );

  const validPromoPrice =
    getValidStandardPromoPrice(
      product,
      standardOffer,
      now
    );

  const validRewardsPrice =
    useLoyaltyPricing
      ? getValidRewardsPrice(
          product,
          rewardsOffer,
          now
        )
      : null;

  // Select one eligible price.
  let selectedUnitPrice = normalUnitPrice;

  let pricingType = "REGULAR";

  let loyaltyApplied = false;

  if (
    validPromoPrice !== null &&
    validPromoPrice < selectedUnitPrice
  ) {
    selectedUnitPrice = validPromoPrice;
    pricingType = "PROMOTION";
  }

  if (
    validRewardsPrice !== null &&
    validRewardsPrice < selectedUnitPrice
  ) {
    selectedUnitPrice = validRewardsPrice;
    pricingType = "REWARDS";
    loyaltyApplied = true;
  }

  const lineTotal = Number(
    (selectedUnitPrice * quantity).toFixed(2)
  );

  const totalSavings = Number(
    Math.max(
      0,
      normalTotal - lineTotal
    ).toFixed(2)
  );

  // Read metadata from the offer that actually
  // supplied the selected price.
  const selectedOffer =
    pricingType === "REWARDS"
      ? rewardsOffer
      : pricingType === "PROMOTION"
        ? standardOffer
        : null;

  const requiresLoyaltyCard =
    pricingType === "REWARDS" ||
    selectedOffer?.card_required === true ||
    product?.requiresLoyaltyCard === true ||
    product?.raw?.card_required === true;

  const promotionType =
    getOfferField(selectedOffer, [
      "type",
      "offer_type",
      "promotion_type",
    ]) ||
    product?.promotionType ||
    null;

  const promotionMechanic =
    getOfferField(selectedOffer, [
      "mechanic",
      "promotion_mechanic",
      "mechanic_type",
      "offer_mechanic",
    ]) ||
    product?.promotionMechanic ||
    null;

  const promotionQuantity =
    getOfferField(selectedOffer, [
      "multi_buy_quantity",
      "promotion_quantity",
      "quantity",
      "qualifying_quantity",
    ]) ??
    product?.promotionQuantity ??
    null;

  const promotionBundlePrice =
    getOfferField(selectedOffer, [
      "multi_buy_total",
      "bundle_price",
      "promotion_bundle_price",
      "bundle_total",
    ]) ??
    product?.promotionBundlePrice ??
    null;

  const promotionMessage =
    getOfferField(selectedOffer, [
      "message",
      "description",
      "promotion_message",
      "offer_description",
    ]) ||
    product?.promotionMessage ||
    null;

  return {
    unitPrice: selectedUnitPrice,

    lineTotal,

    normalUnitPrice,
    normalTotal,

    promotionalSavings:
      pricingType === "PROMOTION"
        ? totalSavings
        : 0,

    loyaltySavings:
      pricingType === "REWARDS"
        ? totalSavings
        : 0,

    loyaltyApplied,

    loyaltyPrice:
      validRewardsPrice,

    requiresLoyaltyCard,

    pricingType,

    standardPromoPrice: validPromoPrice,

    rewardsPrice: validRewardsPrice,

    promotionType,

    promotionMechanic,

    promotionQuantity,

    promotionBundlePrice,

    promotionMessage,

    qualifyingBundles: 0,

    remainingQuantity: quantity,

    standardOffer,

    rewardsOffer,

    selectedOffer,
  };
}
/*
 * ------------------------------------------------
 * BUILD UNMATCHED RESULT
 * ------------------------------------------------
 */

function buildUnmatchedResult({
  item,
  storeId,
  searchQuery,
  matchResult,
  priceSource,
  reasons,
}) {
  return {
    retailer: "SPAR",

    storeId,

    matched: false,

    requestedItem: item,

    searchQuery,

    product: null,

    score: matchResult?.score || 0,

    reasons:
      reasons ||
      matchResult?.reasons ||
      [],

    quantity: getQuantity(item),

    unitPrice: null,

    normalUnitPrice: null,

    lineTotal: null,

    normalTotal: null,

    promotionalSavings: 0,

    loyaltySavings: 0,

    loyaltyApplied: false,

    pricingType: null,

    promotionType: null,

    promotionMechanic: null,

    promotionQuantity: null,

    promotionBundlePrice: null,

    qualifyingBundles: 0,

    remainingQuantity: 0,

    priceSource,

    candidates:
      matchResult?.candidates || [],
  };
}


/*
 * ------------------------------------------------
 * BUILD MATCHED RESULT
 * ------------------------------------------------
 */

function buildMatchedResult({
  item,
  storeId,
  searchQuery,
  matchResult,
  priceSource,
  useLoyaltyPricing = true,
}) {
  const product = matchResult.match;

  const quantity = getQuantity(item);

  const pricing = calculateSparProductPricing(
    product,
    quantity,
    {
      useLoyaltyPricing,
    }
  );

  if (!pricing) {
    return buildUnmatchedResult({
      item,
      storeId,
      searchQuery,
      matchResult,
      priceSource,
      reasons: [
        ...(matchResult.reasons || []),
        "Invalid or unavailable SPAR shelf price.",
      ],
    });
  }

  console.log(
  "SPAR FINAL MATCHED ITEM:",
  {
    productName: product?.productName,
    quantity,

    unitPrice: pricing.unitPrice,
    normalUnitPrice: pricing.normalUnitPrice,

    loyaltyPrice: pricing.loyaltyPrice,
    loyaltySavings: pricing.loyaltySavings,
    loyaltyApplied: pricing.loyaltyApplied,
    requiresLoyaltyCard: pricing.requiresLoyaltyCard,

    pricingType: pricing.pricingType,

    promotionType: pricing.promotionType,
    promotionMechanic: pricing.promotionMechanic,
    promotionQuantity: pricing.promotionQuantity,
    promotionBundlePrice: pricing.promotionBundlePrice,

    imageUrl: product?.imageUrl,
  }
);
return {
  retailer: "SPAR",

  storeId,

  matched: true,

  requestedItem: item,

  searchQuery,

  product,

  score: matchResult.score,

  reasons: matchResult.reasons || [],

  // Quantity
  quantity,

  // Selected pricing
  unitPrice: pricing.unitPrice,

  lineTotal: pricing.lineTotal,

  normalUnitPrice: pricing.normalUnitPrice,

  normalTotal: pricing.normalTotal,

  // Standard promotions
  promotionalSavings:
    pricing.promotionalSavings,

  promotionType:
    pricing.promotionType,

  promotionMechanic:
    pricing.promotionMechanic,

  promotionQuantity:
    pricing.promotionQuantity,

  promotionBundlePrice:
    pricing.promotionBundlePrice,

  promotionMessage:
    pricing.promotionMessage,

  // Loyalty pricing
  loyaltyPrice:
    pricing.loyaltyPrice,

  rewardsPrice:
    pricing.rewardsPrice,

  loyaltySavings:
    pricing.loyaltySavings,

  loyaltyApplied:
    pricing.loyaltyApplied,

  requiresLoyaltyCard:
    pricing.requiresLoyaltyCard,

  pricingType:
    pricing.pricingType,

  // Bundle information
  qualifyingBundles:
    pricing.qualifyingBundles,

  remainingQuantity:
    pricing.remainingQuantity,

  // Product information made available
  // directly on the selected item.
  imageUrl:
    product?.imageUrl ?? null,

  brand:
    product?.brand ?? null,

  productName:
    product?.productName ?? null,

  priceSource,

  candidates:
    matchResult.candidates || [],
}
};
/*
 * ------------------------------------------------
 * MATCH NORMALIZED SPAR PRODUCTS
 * ------------------------------------------------
 */

function matchSparProducts(
  item,
  rawProducts,
  storeId
) {
  const normalizedProducts =
    normalizeReefSparProducts(
      rawProducts,
      {
        providerStoreId: storeId,
      }
    ).filter(Boolean);

  return matchProduct(
    item,
    normalizedProducts,
    {
      minimumScore: 60,
    }
  );
}


/*
 * ------------------------------------------------
 * GET ONE SPAR BASKET ITEM
 * ------------------------------------------------
 */

async function getSparBasketItem(
  item,
  {
    storeId,
    latitude,
    longitude,
    cachedProducts = [],
    useLoyaltyPricing = true,
  } = {}
) {
  if (!storeId) {
    throw new Error("SPAR storeId is required.");
  }

  const searchQuery = buildSparSearchQuery(item);

  /*
   * ==============================================
   * 1. CHECK SHARED CACHE
   * ==============================================
   */

  const cacheMatch = matchProduct(
    item,
    cachedProducts,
    {
      minimumScore: 60,
    }
  );

  if (
    cacheMatch.matched &&
    cacheMatch.match
  ) {
    console.log(
      `✓ SPAR cache hit: ${searchQuery}`
    );

    return buildMatchedResult({
      item,
      storeId,
      searchQuery,
      matchResult: cacheMatch,
      priceSource: "cache",
      useLoyaltyPricing,
    });
  }

  console.log(
    `✗ SPAR cache miss: ${searchQuery}`
  );


  /*
   * ==============================================
   * 2. SEARCH SPAR
   * ==============================================
   */

  const response = await searchReefSparProducts(
    searchQuery,
    {
      latitude,
      longitude,
      page: 1,
      pageSize: 20,
    }
  );


  /*
   * ==============================================
   * 3. EXTRACT RAW SEARCH RESULTS
   * ==============================================
   */

  const rawProducts =
    extractSparProducts(response);

  if (
    !Array.isArray(rawProducts) ||
    rawProducts.length === 0
  ) {
    return buildUnmatchedResult({
      item,
      storeId,
      searchQuery,
      priceSource: "api",
      reasons: [
        "No SPAR search results found.",
      ],
    });
  }


  /*
   * ==============================================
   * 4. NORMALIZE AND MATCH SEARCH RESULTS
   * ==============================================
   */

  const searchMatch = matchSparProducts(
    item,
    rawProducts,
    storeId
  );

  if (
    !searchMatch.matched ||
    !searchMatch.match
  ) {
    return buildUnmatchedResult({
      item,
      storeId,
      searchQuery,
      matchResult: searchMatch,
      priceSource: "api",
    });
  }


  /*
   * ==============================================
   * 5. FETCH FULL PRODUCT DETAILS
   * ==============================================
   */

  const productId =
    searchMatch.match.providerProductId;

  if (!productId) {
    return buildUnmatchedResult({
      item,
      storeId,
      searchQuery,
      matchResult: searchMatch,
      priceSource: "api",
      reasons: [
        ...(searchMatch.reasons || []),
        "SPAR product ID missing from search result.",
      ],
    });
  }

  const detailResponse =
    await getReefSparProductDetails(
      productId,
      {
        latitude,
        longitude,
      }
    );

  const rawProduct =
    extractReefSparProduct(detailResponse);

  if (!rawProduct) {
    throw new Error(
      `SPAR product details missing for ${productId}.`
    );
  }


  /*
   * ==============================================
   * 6. NORMALIZE FULL PRODUCT DETAILS
   * ==============================================
   */

  const normalizedProduct =
    normalizeReefSparProduct(
      rawProduct,
      {
        providerStoreId: storeId,
      }
    );

  if (!normalizedProduct) {
    throw new Error(
      `Could not normalize SPAR product ${productId}.`
    );
  }


  /*
   * ==============================================
   * 7. VERIFY FULL PRODUCT AGAIN
   * ==============================================
   *
   * Search results can have incomplete titles
   * or product information.
   *
   * Verify the full product before accepting it.
   * ==============================================
   */

  const detailMatch = matchProduct(
    item,
    [normalizedProduct],
    {
      minimumScore: 60,
    }
  );

  if (
    !detailMatch.matched ||
    !detailMatch.match
  ) {
    return buildUnmatchedResult({
      item,
      storeId,
      searchQuery,
      matchResult: detailMatch,
      priceSource: "api",
      reasons: [
        ...(detailMatch.reasons || []),
        "Full SPAR product details failed product verification.",
      ],
    });
  }


  /*
   * ==============================================
   * 8. SAVE TO SHARED PRODUCT CACHE
   * ==============================================
   */

  try {
    await saveProductsToCache({
      retailer: "SPAR",
      storeId,
      products: [normalizedProduct],
    });

    console.log(
      `✓ Cached SPAR product: ${normalizedProduct.productName}`
    );

    // Avoid inserting the same provider product twice.
    const alreadyCached = cachedProducts.some(
      cached =>
        cached.providerProductId ===
          normalizedProduct.providerProductId &&
        cached.providerStoreId ===
          normalizedProduct.providerStoreId
    );

    if (!alreadyCached) {
      cachedProducts.push(normalizedProduct);
    }

  } catch (cacheError) {
    console.error(
      "SPAR cache save failed:",
      cacheError.message
    );
  }


  /*
   * ==============================================
   * 9. RETURN VERIFIED RESULT
   * ==============================================
   */

  return buildMatchedResult({
    item,
    storeId,
    searchQuery,
    matchResult: detailMatch,
    priceSource: "api",
    useLoyaltyPricing,
  });
}


/*
 * ------------------------------------------------
 * GET COMPLETE SPAR BASKET
 * ------------------------------------------------
 */

async function getSparBasket(
  items,
  {
    storeId,
    latitude,
    longitude,
    useLoyaltyPricing = true,
  } = {}
) {
  if (!Array.isArray(items)) {
    throw new Error(
      "SPAR basket items must be an array."
    );
  }

  if (!storeId) {
    throw new Error(
      "SPAR storeId is required."
    );
  }

  if (
    latitude == null ||
    longitude == null ||
    !Number.isFinite(Number(latitude)) ||
    !Number.isFinite(Number(longitude))
  ) {
    throw new Error(
      "Valid latitude and longitude are required for SPAR."
    );
  }


  /*
   * ==============================================
   * 1. LOAD SHARED CACHE
   * ==============================================
   */

  let cachedProducts = [];

  try {
    cachedProducts = await getFreshCachedProducts({
      retailer: "SPAR",
      storeId,
    });

    console.log(
      `SPAR ${storeId}: ${cachedProducts.length} fresh cached products`
    );

  } catch (error) {
    console.error(
      "SPAR cache lookup failed:",
      error.message
    );
  }


  /*
   * ==============================================
   * 2. PROCESS BASKET ITEMS
   * ==============================================
   */

  const results = [];

  for (const item of items) {
    try {
      const result = await getSparBasketItem(
        item,
        {
          storeId,
          latitude,
          longitude,
          cachedProducts,
          useLoyaltyPricing,
        }
      );

      results.push(result);

    } catch (error) {
      console.error(
        `SPAR search failed for "${buildSparSearchQuery(item)}":`,
        error.message
      );

      results.push(
        buildUnmatchedResult({
          item,
          storeId,
          searchQuery: buildSparSearchQuery(item),
          priceSource: "error",
          reasons: [
            `Search failed: ${error.message}`,
          ],
        })
      );
    }
  }


  /*
   * ==============================================
   * 3. CALCULATE BASKET TOTALS
   * ==============================================
   */

  const matched = results.filter(
    result => result.matched
  );

  const unmatched = results.filter(
    result => !result.matched
  );

  const total = matched.reduce(
    (sum, result) =>
      sum + (Number(result.lineTotal) || 0),
    0
  );

  const normalTotal = matched.reduce(
    (sum, result) =>
      sum + (Number(result.normalTotal) || 0),
    0
  );

  const promotionalSavings = matched.reduce(
    (sum, result) =>
      sum + (Number(result.promotionalSavings) || 0),
    0
  );

  const loyaltySavings = matched.reduce(
    (sum, result) =>
      sum + (Number(result.loyaltySavings) || 0),
    0
  );


  /*
   * ==============================================
   * 4. CACHE / API STATISTICS
   * ==============================================
   */

  const cacheHits = results.filter(
    result => result.priceSource === "cache"
  ).length;

  const apiResults = results.filter(
    result => result.priceSource === "api"
  ).length;

  const failedResults = results.filter(
    result => result.priceSource === "error"
  ).length;


  /*
   * ==============================================
   * 5. FINAL RESPONSE
   * ==============================================
   */

  return {
    retailer: "SPAR",

    storeId,

    items: results,

    matched,

    unmatched,

    total: Number(total.toFixed(2)),

    normalTotal: Number(
      normalTotal.toFixed(2)
    ),

    promotionalSavings: Number(
      promotionalSavings.toFixed(2)
    ),

    loyaltySavings: Number(
      loyaltySavings.toFixed(2)
    ),

    totalSavings: Number(
      (promotionalSavings + loyaltySavings).toFixed(2)
    ),

    itemCount: results.length,

    matchedCount: matched.length,

    unmatchedCount: unmatched.length,

    complete: unmatched.length === 0,

    cacheStats: {
      freshProductsLoaded: cachedProducts.length,
      cacheHits,
      apiResults,
      failedResults,
    },
  };
}


/*
 * ------------------------------------------------
 * EXPORTS
 * ------------------------------------------------
 */

module.exports = {
  buildSparSearchQuery,

  extractSparProducts,

  isDateActive,

  isPromotionActive,

  getStandardPromotion,

  getRewardsPromotion,

  calculateSparProductPricing,

  matchSparProducts,

  getSparBasketItem,

  getSparBasket,
};
