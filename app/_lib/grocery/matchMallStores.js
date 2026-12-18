
const MALL_KEYWORDS = [
  "mall",
  "centre",
  "center",
  "city",
  "park",
];

const RETAILERS = [
  "checkers",
  "pick n pay",
  "pnp",
  "spar",
];

function normalizeText(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isMallStore(storeName) {
  const name = normalizeText(storeName);

  return MALL_KEYWORDS.some(
    keyword => name.includes(keyword)
  );
}

function extractMallName(storeName, retailer) {
  let name = normalizeText(storeName);

  for (const retailerName of RETAILERS) {
    name = name.replace(
      new RegExp(
        `\\b${retailerName.replace(/\s+/g, "\\s+")}\\b`,
        "g"
      ),
      ""
    );
  }

  const noiseWords = [
    "fx",
    "hyper",
    "foods",
  ];

  for (const word of noiseWords) {
    name = name.replace(
      new RegExp(`\\b${word}\\b`, "g"),
      ""
    );
  }

  return name
    .replace(/\s+/g, " ")
    .trim();
}

function matchMallStores(
  checkersStores = [],
  pnpStores = [],
  sparStores = []
) {
  const retailerStores = {
    checkers: checkersStores,
    pnp: pnpStores,
    spar: sparStores,
  };

  const validStores = {};

  for (const [retailer, stores] of Object.entries(retailerStores)) {
    validStores[retailer] = stores
      .filter(store =>
        isMallStore(
          store.storeName ?? store.name
        )
      )
      .map(store => ({
        ...store,
        mallName: extractMallName(
          store.storeName ?? store.name,
          retailer
        ),
        retailer,
      }));
  }

  const retailerKeys = Object.keys(validStores);
  const matchedMalls = [];

  for (let i = 0; i < retailerKeys.length; i++) {
    for (let j = i + 1; j < retailerKeys.length; j++) {
      const retailerA = retailerKeys[i];
      const retailerB = retailerKeys[j];

      for (const storeA of validStores[retailerA]) {
        const matchingStore = validStores[retailerB].find(
          storeB =>
            storeB.mallName &&
            storeA.mallName &&
            storeB.mallName === storeA.mallName
        );

        if (!matchingStore) continue;

        matchedMalls.push({
          mallName: storeA.mallName,
          [retailerA]: storeA,
          [retailerB]: matchingStore,
          retailers: [retailerA, retailerB],
        });
      }
    }
  }

  return matchedMalls;
}

module.exports = {
  matchMallStores,
  extractMallName,
  isMallStore,
};
