
const {
  getReefCheckersBasket,
} = require("./getReefCheckersBasket");

const {
  getPnpBasket,
} = require("./getPnpBasket");

const {
  getSparBasket,
} = require("./getSparBasket");


/*
 * ------------------------------------------------
 * Retailer configuration
 * ------------------------------------------------
 */

const RETAILERS = {
  checkers: {
    key: "checkers",
    name: "Checkers",
    outputKey: "checkers",
  },

  pnp: {
    key: "pnp",
    name: "Pick n Pay",
    outputKey: "pnp",
  },

  spar: {
    key: "spar",
    name: "SPAR",
    outputKey: "spar",
  },
};


/*
 * ------------------------------------------------
 * Find a retailer's result for a requested item
 * ------------------------------------------------
 */

function findBasketItem(basket, item) {
  if (!Array.isArray(basket?.items)) {
    return null;
  }

  return basket.items.find(
    basketItem =>
      basketItem?.requestedItem?.id === item.id
  ) || null;
}


/*
 * ------------------------------------------------
 * Determine whether a result is usable
 * ------------------------------------------------
 */

function isUsableResult(result) {
  if (!result || !result.matched) {
    return false;
  }

  const price = Number(result.unitPrice);

  if (!Number.isFinite(price) || price < 0) {
    return false;
  }

  if (result.product?.inStock === false) {
    return false;
  }

  return true;
}


/*
 * ------------------------------------------------
 * Choose the cheapest result from available
 * retailers for one item
 * ------------------------------------------------
 */

function chooseBestItemOption(item, retailerResults) {
  const usable = retailerResults
    .filter(entry => isUsableResult(entry.result))
    .sort(
      (a, b) =>
        Number(a.result.unitPrice) -
        Number(b.result.unitPrice)
    );

  if (usable.length === 0) {
    const output = {
      requestedItem: item,
      matched: false,
      retailer: null,
      selectedRetailer: null,
      storeId: null,
      product: null,
      quantity: Number(item.item_quantity) || 1,
      unitPrice: null,
      lineTotal: null,
      promotionalSavings: 0,
      loyaltySavings: 0,
    };

    for (const entry of retailerResults) {
      output[entry.key] = entry.result || null;
    }

    return output;
  }

  const selected = usable[0];

  const output = {
    ...selected.result,
    selectedRetailer: selected.name,
  };

  for (const entry of retailerResults) {
    output[entry.key] = entry.result || null;
  }

  if (
    usable.length > 1 &&
    Number(usable[0].result.unitPrice) ===
      Number(usable[1].result.unitPrice)
  ) {
    output.priceTie = true;
  }

  return output;
}


/*
 * ------------------------------------------------
 * Build allocation for a retailer
 * ------------------------------------------------
 */

function buildRetailerAllocation(optimizedItems, retailer) {
  const items = optimizedItems.filter(
    item =>
      item.matched &&
      item.selectedRetailer === retailer
  );

  const total = items.reduce(
    (sum, item) => sum + (Number(item.lineTotal) || 0),
    0
  );

  const promotionalSavings = items.reduce(
    (sum, item) =>
      sum + (Number(item.promotionalSavings) || 0),
    0
  );

  const loyaltySavings = items.reduce(
    (sum, item) =>
      sum + (Number(item.loyaltySavings) || 0),
    0
  );

  return {
    retailer,
    items,
    itemCount: items.length,
    total: Number(total.toFixed(2)),
    promotionalSavings: Number(
      promotionalSavings.toFixed(2)
    ),
    loyaltySavings: Number(
      loyaltySavings.toFixed(2)
    ),
  };
}


/*
 * ------------------------------------------------
 * Get usable matched items from a basket
 * ------------------------------------------------
 */

function getUsableBasketItems(basket) {
  if (!Array.isArray(basket?.items)) {
    return [];
  }

  return basket.items.filter(isUsableResult);
}


/*
 * ------------------------------------------------
 * Build a single-store option
 * ------------------------------------------------
 */

function getSingleStoreOption(
  basket,
  store,
  totalRequestedItems
) {
  const matchedItems = getUsableBasketItems(basket);

  if (matchedItems.length === 0) {
    return {
      retailer: basket?.retailer || null,
      storeId: store?.storeId || null,
      storeName: store?.storeName || null,
      complete: false,
      partial: true,
      matchedCount: 0,
      unmatchedCount: totalRequestedItems,
      coverage: 0,
      total: null,
      promotionalSavings: 0,
      loyaltySavings: 0,
      items: [],
    };
  }

  const total = matchedItems.reduce(
    (sum, item) => sum + (Number(item.lineTotal) || 0),
    0
  );

  const promotionalSavings = matchedItems.reduce(
    (sum, item) =>
      sum + (Number(item.promotionalSavings) || 0),
    0
  );

  const loyaltySavings = matchedItems.reduce(
    (sum, item) =>
      sum + (Number(item.loyaltySavings) || 0),
    0
  );

  const matchedCount = matchedItems.length;
  const unmatchedCount = Math.max(
    0,
    totalRequestedItems - matchedCount
  );

  return {
    retailer: basket.retailer,
    storeId: store.storeId,
    storeName: store.storeName,
    complete: unmatchedCount === 0,
    partial: unmatchedCount !== 0,
    matchedCount,
    unmatchedCount,
    coverage:
      totalRequestedItems > 0
        ? Number(
            (matchedCount / totalRequestedItems).toFixed(4)
          )
        : 0,
    total: Number(total.toFixed(2)),
    promotionalSavings: Number(
      promotionalSavings.toFixed(2)
    ),
    loyaltySavings: Number(loyaltySavings.toFixed(2)),
    items: matchedItems,
  };
}


/*
 * ------------------------------------------------
 * Find requested item IDs matched by a basket
 * ------------------------------------------------
 */

function getMatchedItemIds(basket) {
  return new Set(
    getUsableBasketItems(basket)
      .map(item => item?.requestedItem?.id)
      .filter(Boolean)
  );
}


/*
 * ------------------------------------------------
 * Find common matched products between two baskets
 * ------------------------------------------------
 */

function getCommonMatchedItemIds(basketA, basketB) {
  const idsA = getMatchedItemIds(basketA);
  const idsB = getMatchedItemIds(basketB);

  return new Set(
    [...idsA].filter(id => idsB.has(id))
  );
}


/*
 * ------------------------------------------------
 * Build a fair partial single-store option
 * ------------------------------------------------
 */

function getComparablePartialOption(
  basket,
  store,
  commonMatchedIds,
  totalRequestedItems
) {
  const items = getUsableBasketItems(basket).filter(
    item =>
      commonMatchedIds.has(
        item?.requestedItem?.id
      )
  );

  if (items.length === 0) {
    return null;
  }

  const total = items.reduce(
    (sum, item) => sum + (Number(item.lineTotal) || 0),
    0
  );

  const promotionalSavings = items.reduce(
    (sum, item) =>
      sum + (Number(item.promotionalSavings) || 0),
    0
  );

  const loyaltySavings = items.reduce(
    (sum, item) =>
      sum + (Number(item.loyaltySavings) || 0),
    0
  );

  const matchedCount = items.length;

  return {
    retailer: basket.retailer,
    storeId: store.storeId,
    storeName: store.storeName,
    complete: matchedCount === totalRequestedItems,
    partial: matchedCount !== totalRequestedItems,
    matchedCount,
    unmatchedCount: Math.max(
      0,
      totalRequestedItems - matchedCount
    ),
    coverage:
      totalRequestedItems > 0
        ? Number(
            (matchedCount / totalRequestedItems).toFixed(4)
          )
        : 0,
    total: Number(total.toFixed(2)),
    promotionalSavings: Number(
      promotionalSavings.toFixed(2)
    ),
    loyaltySavings: Number(
      loyaltySavings.toFixed(2)
    ),
    items,
  };
}


/*
 * ------------------------------------------------
 * Get cheapest valid option
 * ------------------------------------------------
 */

function getCheapestOption(options) {
  const validOptions = options.filter(
    option =>
      option &&
      Number.isFinite(Number(option.total))
  );

  if (validOptions.length === 0) {
    return null;
  }

  return validOptions.reduce((cheapest, option) => {
    if (!cheapest) {
      return option;
    }

    return Number(option.total) < Number(cheapest.total)
      ? option
      : cheapest;
  }, null);
}


/*
 * ------------------------------------------------
 * Generate every possible two-retailer combination
 * ------------------------------------------------
 */

function getRetailerPairs(retailerKeys) {
  const pairs = [];

  for (let i = 0; i < retailerKeys.length; i++) {
    for (let j = i + 1; j < retailerKeys.length; j++) {
      pairs.push([
        retailerKeys[i],
        retailerKeys[j],
      ]);
    }
  }

  return pairs;
}


/*
 * ------------------------------------------------
 * Build a comparison for one retailer pair
 * ------------------------------------------------
 */

function buildPairOption(
  retailerA,
  retailerB,
  baskets,
  stores,
  items
) {
  const basketA = baskets[retailerA];
  const basketB = baskets[retailerB];

  const commonMatchedIds = getCommonMatchedItemIds(
    basketA,
    basketB
  );

  if (commonMatchedIds.size === 0) {
    return null;
  }

  const pairItems = items.map(item => {
    const resultA = findBasketItem(basketA, item);
    const resultB = findBasketItem(basketB, item);

    return chooseBestItemOption(item, [
      {
        key: retailerA,
        name: RETAILERS[retailerA].name,
        result: resultA,
      },
      {
        key: retailerB,
        name: RETAILERS[retailerB].name,
        result: resultB,
      },
    ]);
  });

  const matchedItems = pairItems.filter(
    item => item.matched
  );

  const unmatchedItems = pairItems.filter(
    item => !item.matched
  );

  const total = matchedItems.reduce(
    (sum, item) => sum + (Number(item.lineTotal) || 0),
    0
  );

  const allocations = {
    [retailerA]: buildRetailerAllocation(
      pairItems,
      RETAILERS[retailerA].name
    ),
    [retailerB]: buildRetailerAllocation(
      pairItems,
      RETAILERS[retailerB].name
    ),
  };

  const matchedCount = matchedItems.length;

  return {
    retailers: [
      RETAILERS[retailerA].name,
      RETAILERS[retailerB].name,
    ],

    retailerKeys: [retailerA, retailerB],

    complete: unmatchedItems.length === 0,
    partial: unmatchedItems.length > 0,

    matchedCount,
    unmatchedCount: unmatchedItems.length,

    coverage:
      items.length > 0
        ? Number((matchedCount / items.length).toFixed(4))
        : 0,

    total: Number(total.toFixed(2)),

    items: pairItems,
    unmatchedItems,
    allocations,

    stores: {
      [retailerA]: stores[retailerA],
      [retailerB]: stores[retailerB],
    },
  };
}


/*
 * ------------------------------------------------
 * Select the best retailer pair
 *
 * Priority:
 * 1. Complete basket
 * 2. Highest product coverage
 * 3. Lowest total
 * ------------------------------------------------
 */

function chooseBestPair(options) {
  const validOptions = options.filter(
    option =>
      option &&
      Number.isFinite(Number(option.total)) &&
      option.matchedCount > 0
  );

  if (validOptions.length === 0) {
    return null;
  }

  return validOptions.sort((a, b) => {
    if (a.complete !== b.complete) {
      return a.complete ? -1 : 1;
    }

    if (a.coverage !== b.coverage) {
      return b.coverage - a.coverage;
    }

    return a.total - b.total;
  })[0];
}


/*
 * ------------------------------------------------
 * Retailer basket requests
 *
 * Each retailer is isolated.
 * A 503 from one retailer does not stop others.
 * ------------------------------------------------
 */

async function fetchRetailerBasket(
  retailerKey,
  items,
  store,
  latitude,
  longitude
) {
  switch (retailerKey) {
    case "checkers":
      return getReefCheckersBasket(items, {
        latitude,
        longitude,
        useLoyaltyPricing: true,
        useSupabaseCache: false,
      });

    case "pnp":
      return getPnpBasket(items, {
        storeId: store.storeId,
      });

    case "spar":
      return getSparBasket(items, {
        storeId: store.storeId,
        latitude,
        longitude,
        useLoyaltyPricing: true,
      });

    default:
      throw new Error(
        `Unsupported retailer: ${retailerKey}`
      );
  }
}


/*
 * ------------------------------------------------
 * Fetch all retailer baskets independently
 * ------------------------------------------------
 */

async function fetchAvailableBaskets({
  items,
  location,
  latitude,
  longitude,
}) {
  const retailerKeys = Object.keys(RETAILERS).filter(
    key => location?.[key]?.storeId
  );

  if (retailerKeys.length === 0) {
    throw new Error(
      "No supported retailer stores were supplied."
    );
  }

  const settledResults = await Promise.allSettled(
    retailerKeys.map(key =>
      fetchRetailerBasket(
        key,
        items,
        location[key],
        latitude,
        longitude
      )
    )
  );

  const baskets = {};
  const retailerErrors = {};

  settledResults.forEach((result, index) => {
    const key = retailerKeys[index];

    if (result.status === "fulfilled") {
      baskets[key] = result.value;
      return;
    }

    const error = result.reason;

    retailerErrors[key] = {
      retailer: RETAILERS[key].name,
      message: error?.message || "Retailer request failed",
      status:
        error?.status ||
        error?.statusCode ||
        error?.response?.status ||
        null,
    };

    console.warn(
      `[Grossary Plus] ${RETAILERS[key].name} unavailable:`,
      retailerErrors[key]
    );
  });

  const availableRetailers = retailerKeys.filter(
    key => baskets[key]
  );

  return {
    baskets,
    retailerErrors,
    availableRetailers,
  };
}


/*
 * ------------------------------------------------
 * Optimize one shared shopping location
 * ------------------------------------------------
 */

async function optimizeShoppingLocation({
  items,
  location,
  latitude,
  longitude,
}) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error(
      "Grossary Plus requires at least one item."
    );
  }

  if (!location || typeof location !== "object") {
    throw new Error(
      "A shopping location is required."
    );
  }

  /*
   * ------------------------------------------------
   * Price each available retailer independently
   * ------------------------------------------------
   */

  const {
    baskets,
    retailerErrors,
    availableRetailers,
  } = await fetchAvailableBaskets({
    items,
    location,
    latitude,
    longitude,
  });

  if (availableRetailers.length === 0) {
    throw new Error(
      "All retailer price requests failed. Please try again."
    );
  }

  /*
   * ------------------------------------------------
   * Build all two-retailer combinations
   * ------------------------------------------------
   *
   * 2 retailers = 1 combination
   * 3 retailers = 3 combinations
   *
   * Each pair is compared independently.
   */

  const retailerPairs = getRetailerPairs(
    availableRetailers
  );

  const pairOptions = retailerPairs.map(pair =>
    buildPairOption(
      pair[0],
      pair[1],
      baskets,
      location,
      items
    )
  );

  const bestPair = chooseBestPair(pairOptions);

  /*
   * ------------------------------------------------
   * Build single-store alternatives
   * ------------------------------------------------
   */

  const singleStoreOptions = {};

  for (const key of availableRetailers) {
    singleStoreOptions[key] = getSingleStoreOption(
      baskets[key],
      location[key],
      items.length
    );
  }

  const cheapestComplete = getCheapestOption(
    Object.values(singleStoreOptions).filter(
      option => option?.complete
    )
  );

  /*
   * ------------------------------------------------
   * Best partial single-store alternative
   * ------------------------------------------------
   */

  const partialOptions = {};

  for (let i = 0; i < availableRetailers.length; i++) {
    for (
      let j = i + 1;
      j < availableRetailers.length;
      j++
    ) {
      const keyA = availableRetailers[i];
      const keyB = availableRetailers[j];

      const commonIds = getCommonMatchedItemIds(
        baskets[keyA],
        baskets[keyB]
      );

      partialOptions[keyA] =
        getComparablePartialOption(
          baskets[keyA],
          location[keyA],
          commonIds,
          items.length
        );

      partialOptions[keyB] =
        getComparablePartialOption(
          baskets[keyB],
          location[keyB],
          commonIds,
          items.length
        );
    }
  }

  const cheapestPartial = getCheapestOption(
    Object.values(partialOptions)
  );

  /*
   * ------------------------------------------------
   * Single-store convenience fallback
   * ------------------------------------------------
   */

  const convenienceOption =
    cheapestComplete || cheapestPartial;

  /*
   * ------------------------------------------------
   * Select the optimized option
   * ------------------------------------------------
   *
   * Prefer a valid two-retailer comparison.
   * If only one retailer is available, use
   * its single-store option.
   */

  let optimizedItems = [];
  let unmatchedItems = [];
  let optimizedTotal = 0;
  let promotionalSavings = 0;
  let loyaltySavings = 0;
  let storesUsed = 0;
  let selectedPair = null;

  if (bestPair) {
    selectedPair = bestPair;

    optimizedItems = bestPair.items;
    unmatchedItems = bestPair.unmatchedItems;

    optimizedTotal = bestPair.total;

    storesUsed = Object.values(
      bestPair.allocations
    ).filter(
      allocation => allocation.itemCount > 0
    ).length;

    promotionalSavings = optimizedItems.reduce(
      (sum, item) =>
        sum + (Number(item.promotionalSavings) || 0),
      0
    );

    loyaltySavings = optimizedItems.reduce(
      (sum, item) =>
        sum + (Number(item.loyaltySavings) || 0),
      0
    );
  } else {
    /*
     * Only one retailer returned a basket.
     */

    const availableKey = availableRetailers[0];
    const basket = baskets[availableKey];

    optimizedItems = items.map(item =>
      chooseBestItemOption(item, [
        {
          key: availableKey,
          name: RETAILERS[availableKey].name,
          result: findBasketItem(basket, item),
        },
      ])
    );

    unmatchedItems = optimizedItems.filter(
      item => !item.matched
    );

    optimizedTotal = optimizedItems.reduce(
      (sum, item) =>
        sum + (Number(item.lineTotal) || 0),
      0
    );

    promotionalSavings = optimizedItems.reduce(
      (sum, item) =>
        sum + (Number(item.promotionalSavings) || 0),
      0
    );

    loyaltySavings = optimizedItems.reduce(
      (sum, item) =>
        sum + (Number(item.loyaltySavings) || 0),
      0
    );

    storesUsed = optimizedItems.some(
      item => item.matched
    ) ? 1 : 0;
  }

  const matchedItems = optimizedItems.filter(
    item => item.matched
  );

  const complete = unmatchedItems.length === 0;

  /*
   * ------------------------------------------------
   * Combination savings
   * ------------------------------------------------
   */

  let combinationSavings = null;

  if (
    complete &&
    cheapestComplete &&
    bestPair
  ) {
    combinationSavings = Math.max(
      0,
      Number(cheapestComplete.total) -
      optimizedTotal
    );
  }

  /*
   * ------------------------------------------------
   * Build retailer allocations
   * ------------------------------------------------
   */

  const allocations = {};

  for (const key of availableRetailers) {
    allocations[key] = buildRetailerAllocation(
      optimizedItems,
      RETAILERS[key].name
    );
  }

  /*
   * ------------------------------------------------
   * Final result
   * ------------------------------------------------
   */

  return {
    location: {
      name: location.name || null,
      distanceKm: location.distanceKm ?? null,

      checkers: location.checkers || null,
      pnp: location.pnp || null,
      spar: location.spar || null,
    },

    complete,

    itemCount: items.length,
    matchedCount: matchedItems.length,
    unmatchedCount: unmatchedItems.length,

    optimized: {
      total: Number(optimizedTotal.toFixed(2)),

      promotionalSavings: Number(
        promotionalSavings.toFixed(2)
      ),

      loyaltySavings: Number(
        loyaltySavings.toFixed(2)
      ),

      storesUsed,

      retailersCompared: availableRetailers.map(
        key => RETAILERS[key].name
      ),

      selectedPair: selectedPair?.retailers || null,

      items: optimizedItems,

      allocations,
    },

    /*
     * Every pair evaluated by the optimizer.
     */

    pairComparisons: pairOptions,

    /*
     * Single-store alternatives.
     */

    singleStoreOptions: {
      ...singleStoreOptions,

      cheapestComplete,

      partial: partialOptions,

      cheapestPartial,

      cheapest: convenienceOption,
    },

    combinationSavings:
      combinationSavings !== null
        ? Number(combinationSavings.toFixed(2))
        : null,

    unmatchedItems,

    /*
     * Retailers that failed are reported,
     * but do not invalidate successful results.
     */

    retailerErrors,

    availableRetailers: availableRetailers.map(
      key => RETAILERS[key].name
    ),

    /*
     * Keep raw baskets during development.
     */

    baskets,
  };
}


module.exports = {
  optimizeShoppingLocation,

  chooseBestItemOption,
  buildRetailerAllocation,
  isUsableResult,

  getSingleStoreOption,
  getComparablePartialOption,

  getRetailerPairs,
  buildPairOption,
  chooseBestPair,

  fetchAvailableBaskets,
};
