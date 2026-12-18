
const {
  createClient,
} = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

/*
 * ------------------------------------------------
 * SOUTH AFRICAN DATE HELPERS
 * ------------------------------------------------
 */

function getSouthAfricaTodayRange() {
  const now = new Date();
  const offsetMs = 2 * 60 * 60 * 1000;
  const zaNow = new Date(now.getTime() + offsetMs);

  const start = new Date(Date.UTC(
    zaNow.getUTCFullYear(),
    zaNow.getUTCMonth(),
    zaNow.getUTCDate(),
    -2, 0, 0, 0
  ));

  const end = new Date(
    start.getTime() + 24 * 60 * 60 * 1000
  );

  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

/*
 * ------------------------------------------------
 * CACHE KEY
 * ------------------------------------------------
 */

function createCacheKey(product) {
  const raw = product.raw || {};

  const providerProductId =
    product.providerProductId ||
    raw.product_id ||
    raw.id ||
    raw.productId ||
    raw.articleNumber ||
    raw.sku ||
    null;

  if (providerProductId) {
    return `id:${String(providerProductId)}`;
  }

  const barcode =
    product.barcode ||
    product.barcodes?.[0] ||
    raw.gtin ||
    raw.barcode ||
    null;

  if (barcode) {
    return `barcode:${String(barcode)}`;
  }

  return `name:${String(product.productName || "")
    .trim()
    .toLowerCase()}`;
}

/*
 * ------------------------------------------------
 * PROMOTION VALIDITY
 * ------------------------------------------------
 */

function hasActiveCachedPromotion(row, now = new Date()) {
  if (row?.is_promotion !== true) {
    return false;
  }

  if (!row.promotion_ends_at) {
    return false;
  }

  const end = new Date(row.promotion_ends_at);

  if (
    Number.isNaN(end.getTime()) ||
    end.getTime() <= now.getTime()
  ) {
    return false;
  }

  if (row.promotion_starts_at) {
    const start = new Date(row.promotion_starts_at);

    if (
      !Number.isNaN(start.getTime()) ||
      start.getTime() > now.getTime()
    ) {
      return false;
    }
  }

  return true;
}

function nullableNumber(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
}

/*
 * ------------------------------------------------
 * RESTORE PRODUCT FROM CACHE
 * ------------------------------------------------
 */

function cacheRowToProduct(row) {
  const raw = row.raw || {};

  const rawPromoPrice = nullableNumber(raw.promo_price);
  const rawRewardsPrice = nullableNumber(raw.rewards_price);
  const rawLowestPrice = nullableNumber(raw.lowest_price);

  const price = nullableNumber(row.price);

  const promoPrice =
    row.is_promotion === true &&
    hasActiveCachedPromotion(row)
      ? rawPromoPrice
      : null;

  const loyaltyPrice = nullableNumber(row.loyalty_price);

  return {
    providerProductId: row.provider_product_id,

    providerStoreProductId:
      raw.store_product_id || null,

    storeProductId:
      raw.store_product_id || null,

    providerStoreId: row.provider_store_id,

    productName: row.product_name,
    brand: row.brand,
    barcode: row.barcode,

    barcodes: Array.isArray(row.barcodes)
      ? row.barcodes
      : [],

    // Normal shelf price remains the primary price.
    price,
    regularPrice: nullableNumber(row.regular_price),

    // Additional SPAR pricing restored from raw.
    promoPrice,
    rewardsPrice: loyaltyPrice ?? rawRewardsPrice,
    lowestPrice: rawLowestPrice,

    promotionalSavings:
      Number(row.promotional_savings || 0),

    isPromotion: Boolean(row.is_promotion),

    loyaltyPrice,
    memberPrice: loyaltyPrice,

    loyaltySavings:
      Number(row.loyalty_savings || 0),

    requiresLoyaltyCard:
      Boolean(row.requires_loyalty_card),

    promotionMechanic: row.promotion_mechanic,

    promotionQuantity:
      nullableNumber(row.promotion_quantity),

    promotionBundlePrice:
      nullableNumber(row.promotion_bundle_price),

    promotionDiscountPercentage:
      nullableNumber(row.promotion_discount_percentage),

    promotionType: row.promotion_type,
    promotionCode: row.promotion_code,
    promotionMessage: row.promotion_message,

    promotionStartsAt: row.promotion_starts_at,
    promotionEndsAt: row.promotion_ends_at,

    promotions: Array.isArray(row.promotions)
      ? row.promotions
      : [],

    inStock: row.in_stock,
    stockOnHand: nullableNumber(row.stock_on_hand),

    unitOfMeasure:
      row.unit_of_measure ||
      raw.size?.unit ||
      null,

    packQuantity:
      nullableNumber(raw.size?.value),

    volumeMass:
      raw.size?.value != null
        ? `${raw.size.value} ${raw.size.unit || ""}`.trim()
        : null,

    imageUrl: row.image_url,

    source: row.source,

    raw,

    fromCache: true,
    lastUpdated: row.last_updated,
  };
}

/*
 * ------------------------------------------------
 * REGULAR PRICE CACHE WINDOW
 * ------------------------------------------------
 */

function getPriceWindowStart(now = new Date()) {
  const offsetMs = 2 * 60 * 60 * 1000;

  const saNow = new Date(
    now.getTime() + offsetMs
  );

  const sinceMonday =
    (saNow.getUTCDay() + 6) % 7;

  const daysBack =
    sinceMonday >= 4
      ? sinceMonday - 4
      : sinceMonday;

  const startSA = Date.UTC(
    saNow.getUTCFullYear(),
    saNow.getUTCMonth(),
    saNow.getUTCDate() - daysBack
  );

  return new Date(startSA - offsetMs);
}

/*
 * ------------------------------------------------
 * GET FRESH PRODUCTS FROM CACHE
 * ------------------------------------------------
 */

async function getFreshCachedProducts({
  retailer,
  storeId,
}) {
  if (!retailer) {
    throw new Error("Cache retailer is required.");
  }

  if (!storeId) {
    throw new Error("Cache storeId is required.");
  }

  const now = new Date();

  const windowStart = getPriceWindowStart(now);

  const { data: regularData, error: regularError } =
    await supabase
      .from("grocery_product_cache")
      .select("*")
      .eq("retailer", retailer)
      .eq("provider_store_id", String(storeId))
      .or("is_promotion.is.null,is_promotion.eq.false")
      .gte("last_updated", windowStart.toISOString());

  if (regularError) {
    console.error(
      "Regular-price cache lookup error:",
      regularError
    );

    throw regularError;
  }

  const { data: promotionData, error: promotionError } =
    await supabase
      .from("grocery_product_cache")
      .select("*")
      .eq("retailer", retailer)
      .eq("provider_store_id", String(storeId))
      .eq("is_promotion", true)
      .gt("promotion_ends_at", now.toISOString());

  if (promotionError) {
    console.error(
      "Promotion cache lookup error:",
      promotionError
    );

    throw promotionError;
  }

  const activePromotions = (promotionData || []).filter(
    row => hasActiveCachedPromotion(row, now)
  );

  const uniqueRows = new Map();

  for (const row of regularData || []) {
    uniqueRows.set(row.cache_key, row);
  }

  for (const row of activePromotions) {
    uniqueRows.set(row.cache_key, row);
  }

  return Array.from(uniqueRows.values()).map(
    cacheRowToProduct
  );
}

/*
 * ------------------------------------------------
 * SAVE PRODUCTS TO SHARED CACHE
 * ------------------------------------------------
 */

async function saveProductsToCache({
  retailer,
  storeId,
  products,
}) {
  if (!retailer) {
    throw new Error("Cache retailer is required.");
  }

  if (!storeId) {
    throw new Error("Cache storeId is required.");
  }

  if (!Array.isArray(products) || products.length === 0) {
    return [];
  }

  const now = new Date().toISOString();

  const rows = products
    .filter(product =>
      product && product.productName
    )
    .map(product => {
      const raw = product.raw || {};

      const providerProductId =
        product.providerProductId ||
        raw.product_id ||
        raw.id ||
        raw.productId ||
        raw.articleNumber ||
        raw.sku ||
        null;

      const barcode =
        product.barcode ||
        product.barcodes?.[0] ||
        raw.gtin ||
        null;

      /*
       * SPAR:
       * price = normal shelf price
       * promotional_savings = normal - promo price
       * loyalty_price = rewards price
       *
       * Other retailers retain their existing
       * normalizer-provided values.
       */

      const price = nullableNumber(
        product.price
      );

      const regularPrice = nullableNumber(
        product.regularPrice ?? price
      );

      const promoPrice = nullableNumber(
        product.promoPrice ?? raw.promo_price
      );

      const rewardsPrice = nullableNumber(
        product.loyaltyPrice ??
        product.memberPrice ??
        raw.rewards_price
      );

      const isSpar =
        retailer.toUpperCase() === "SPAR";

      const promotionalSavings = isSpar
        ? (
            promoPrice !== null &&
            price !== null &&
            promoPrice < price
              ? Number((price - promoPrice).toFixed(2))
              : 0
          )
        : Number(product.promotionalSavings || 0);

      const loyaltySavings = isSpar
        ? (
            rewardsPrice !== null &&
            price !== null &&
            rewardsPrice < price
              ? Number((price - rewardsPrice).toFixed(2))
              : 0
          )
        : Number(product.loyaltySavings || 0);

      return {
        retailer,

        provider_store_id: String(storeId),

        cache_key: createCacheKey(product),

        provider_product_id: providerProductId
          ? String(providerProductId)
          : null,

        product_name: product.productName,

        brand: product.brand || null,

        barcode: barcode
          ? String(barcode)
          : null,

        barcodes: Array.isArray(product.barcodes)
          ? product.barcodes
          : barcode
            ? [String(barcode)]
            : [],

        price,

        regular_price: regularPrice,

        promotional_savings: promotionalSavings,

        is_promotion:
          isSpar
            ? promotionalSavings > 0
            : Boolean(product.isPromotion),

        loyalty_price: rewardsPrice,

        loyalty_savings: loyaltySavings,

        requires_loyalty_card:
          Boolean(product.requiresLoyaltyCard),

        promotion_type:
          product.promotionType || null,

        promotion_code:
          product.promotionCode || null,

        promotion_message:
          product.promotionMessage || null,

        promotion_starts_at:
          product.promotionStartsAt || null,

        promotion_ends_at:
          product.promotionEndsAt || null,

        promotions: Array.isArray(product.promotions)
          ? product.promotions
          : [],

        promotion_mechanic:
          product.promotionMechanic || null,

        promotion_quantity:
          product.promotionQuantity ?? null,

        promotion_bundle_price:
          product.promotionBundlePrice ?? null,

        promotion_discount_percentage:
          product.promotionDiscountPercentage ?? null,

        in_stock: product.inStock ?? null,

        stock_on_hand:
          product.stockOnHand ?? null,

        unit_of_measure:
          product.unitOfMeasure || null,

        image_url:
          product.imageUrl || null,

        source:
          product.source || null,

        // Preserve the complete SPAR response.
        // This includes promo_price, rewards_price,
        // lowest_price, store_product_id and size.
        raw,

        last_updated: now,
      };
    });

  if (rows.length === 0) return [];

  const { data, error } = await supabase
    .from("grocery_product_cache")
    .upsert(rows, {
      onConflict:
        "retailer,provider_store_id,cache_key",
    })
    .select();

  if (error) {
    console.error(
      "Product cache save error:",
      error
    );

    throw error;
  }

  return data || [];
}

/*
 * ------------------------------------------------
 * EXPORTS
 * ------------------------------------------------
 */

module.exports = {
  getSouthAfricaTodayRange,
  getFreshCachedProducts,
  saveProductsToCache,
  createCacheKey,
  cacheRowToProduct,
  hasActiveCachedPromotion,
};
