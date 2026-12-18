
require("dotenv").config({
  path: ".env.local",
});

const {
  searchReefProducts,
  getProduct,
} = require("./reefapi");

/*
 * ----------------------------------------
 * TEST CONFIGURATION
 * ----------------------------------------
 */

const product = {
  name: "SPAR Milk, Fat Free 1L",

  searchQuery: "SPAR Milk Fat Free 1L",

  latitude: -29.849,
  longitude: 30.9996,
};

/*
 * ----------------------------------------
 * EXTRACT SEARCH RESULTS
 * ----------------------------------------
 */

function extractSearchResults(response) {
  const data = response?.data;

  if (Array.isArray(data)) {
    return data;
  }

  return (
    data?.products ||
    data?.results ||
    data?.items ||
    response?.products ||
    response?.results ||
    []
  );
}

/*
 * ----------------------------------------
 * EXTRACT PRODUCT DETAILS
 * ----------------------------------------
 */

function extractProduct(response) {
  return (
    response?.data?.product ||
    response?.data ||
    response?.product ||
    response
  );
}

/*
 * ----------------------------------------
 * DISPLAY PRODUCT SUMMARY
 * ----------------------------------------
 */

function displayProductSummary(productData) {
  console.log(
    "\n================================"
  );

  console.log("PRODUCT SUMMARY");

  console.log(
    "================================\n"
  );

  console.table([{
  name: productData?.name ?? null,

  productId: productData?.product_id ?? null,

  storeProductId: productData?.store_product_id ?? null,

  brand: productData?.brand ?? null,

  price: productData?.price ?? null,

  promoPrice: productData?.promo_price ?? null,

  rewardsPrice: productData?.rewards_price ?? null,

  lowestPrice: productData?.lowest_price ?? null,

  onPromotion: productData?.on_promotion ?? false,

  gtin: productData?.gtin ?? null,

  size: productData?.size
    ? `${productData.size.value} ${productData.size.unit}`
    : null,

  stock: productData?.inventory?.balance ?? null,

  image: productData?.image ?? null,

}])};
/*
 * ----------------------------------------
 * STEP 1: SEARCH FOR PRODUCT
 * ----------------------------------------
 */

async function findProduct() {
  console.log(
    "\n================================"
  );

  console.log("SPAR PRODUCT SEARCH");

  console.log(
    "================================\n"
  );

  console.log(
    "Search query:",
    product.searchQuery
  );

  const response = await searchReefProducts(
    product.searchQuery,
    {
      latitude: product.latitude,
      longitude: product.longitude,
      page: 1,
      pageSize: 20,
    }
  );

  console.log("\nRAW SEARCH RESPONSE");

  console.dir(response, {
    depth: null,
    colors: true,
  });

  const products = extractSearchResults(response);

  if (!products.length) {
    throw new Error(
      "No SPAR products found. Check the search response structure."
    );
  }

  console.log("\nSEARCH RESULTS");

  console.table(
    products.map((item, index) => ({
      index,

      name:
        item?.name ??
        item?.title ??
        null,

      productId:
        item?.product_id ??
        item?.id ??
        null,

      brand:
        item?.brand ??
        null,

      price:
        item?.price ??
        null,

      barcode:
        item?.barcode ??
        null,
    }))
  );

  /*
   * Find the closest matching product.
   * Do not select a result without a product ID.
   */

  const normalize = (value) =>
    String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");

  const expectedName = normalize(product.name);

  const matchingProduct = products.find((item) => {
    const name = normalize(
      item?.name ?? item?.title
    );

    const productId =
      item?.product_id ?? item?.id;

    return (
      productId &&
      name.includes("milk") &&
      name.includes("fatfree") &&
      name.includes("1l")
    );
  });

  if (!matchingProduct) {
    throw new Error(
      "Could not identify the requested product with a product ID. Inspect the search results and adjust the matching logic."
    );
  }

  const productId = String(
    matchingProduct.product_id ??
    matchingProduct.id
  );

  console.log(
    "\nSELECTED PRODUCT"
  );

  console.table([{
    name:
      matchingProduct.name ??
      matchingProduct.title,

    productId,

    brand:
      matchingProduct.brand ?? null,

    price:
      matchingProduct.price ?? null,

    barcode:
      matchingProduct.barcode ?? null,
  }]);

  return {
    ...matchingProduct,
    product_id: productId,
  };
}

/*
 * ----------------------------------------
 * STEP 2: GET PRODUCT DETAILS
 * ----------------------------------------
 */

async function testProduct(selectedProduct) {
  console.log(
    "\n================================"
  );

  console.log("REEF API SPAR PRODUCT TEST");

  console.log(
    "================================\n"
  );

  console.log(
    "Product:",
    selectedProduct.name ??
    selectedProduct.title
  );

  console.log(
    "Product ID:",
    selectedProduct.product_id
  );

  console.log(
    "Latitude:",
    product.latitude
  );

  console.log(
    "Longitude:",
    product.longitude
  );

  const response = await getProduct({
    productId: selectedProduct.product_id,
    latitude: product.latitude,
    longitude: product.longitude,
  });

  console.log(
    "\n================================"
  );

  console.log("RESPONSE CONTEXT");

  console.log(
    "================================\n"
  );

  console.log("Success:", response?.ok);
  console.log("Message:", response?.message);

  const productData = extractProduct(response);

  console.log(
    "\n================================"
  );

  console.log("RAW PRODUCT RESPONSE");

  console.log(
    "================================\n"
  );

  console.dir(response, {
    depth: null,
    colors: true,
  });

  displayProductSummary(productData);

  console.log(
    "\n================================"
  );

  console.log("PROMOTION DETAILS");

  console.log(
    "================================\n"
  );

  console.dir(
    productData?.offers ?? [],
    {
      depth: null,
      colors: true,
    }
  );

  return {
    response,
    productData,
  };
}

/*
 * ----------------------------------------
 * MAIN
 * ----------------------------------------
 */

async function main() {
  console.log(
    "\n================================"
  );

  console.log("REEF API SPAR TEST");

  console.log(
    "================================"
  );

  // Search first
  const selectedProduct = await findProduct();

  // Then use its actual product ID
  await testProduct(selectedProduct);

  console.log(
    "\n================================"
  );

  console.log("TEST COMPLETED");

  console.log(
    "================================\n"
  );
}

main().catch((error) => {
  console.error(
    "\nREEF API SPAR TEST FAILED"
  );

  console.error(error);

  process.exitCode = 1;
});
