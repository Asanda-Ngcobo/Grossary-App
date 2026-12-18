import {
  NextResponse,
} from "next/server";

import {
  createClient as createAdminClient,
} from "@supabase/supabase-js";

import {
  createClient as createServerClient,
} from "@/app/_utils/supabase/server";

import sharedLocationService
  from "@/app/_lib/grocery/services/findSharedShoppingLocations";

import optimizerService
  from "@/app/_lib/grocery/services/optimizeShoppingLocation";


const {
  findSharedShoppingLocations,
} =
  sharedLocationService;


const {
  optimizeShoppingLocation,
} =
  optimizerService;


// ========================================
// ADMIN SUPABASE CLIENT
// ========================================

/*
 * Used for backend database operations.
 *
 * IMPORTANT:
 * This client uses the service role key,
 * so it bypasses RLS.
 *
 * We therefore explicitly verify that
 * the requested grocery list belongs
 * to the authenticated user.
 */

const adminSupabase =
  createAdminClient(
    process.env
      .NEXT_PUBLIC_SUPABASE_URL,

    process.env
      .SUPABASE_SERVICE_ROLE_KEY
  );


// ========================================
// POST /api/grossary-plus
// ========================================

export async function POST(
  request
) {

  try {

    console.log(
      "================================="
    );

    console.log(
      "Starting Grossary Plus API..."
    );

    console.log(
      "================================="
    );


    // =====================================
    // 1. GET AUTHENTICATED USER
    // =====================================

    /*
     * This is your SSR Supabase client.
     *
     * Unlike the admin client above,
     * this client reads the user's
     * Supabase auth cookies.
     */

    const authSupabase =
      await createServerClient();


    const {
      data: {
        user,
      },
      error:
        authError,
    } =
      await authSupabase
        .auth
        .getUser();


    console.log(
      "Grossary Plus auth:",
      {
        userId:
          user?.id ||
          null,

        email:
          user?.email ||
          null,

        authError:
          authError ||
          null,
      }
    );


    if (
      authError ||
      !user
    ) {

      console.error(
        "Grossary Plus unauthorized:",
        authError
      );


      return NextResponse.json(
        {
          success:
            false,

          error:
            "UNAUTHORIZED",

          message:
            "You must be logged in to use Grossary Plus.",
        },
        {
          status:
            401,
        }
      );
    }


    // =====================================
    // 2. GET USER'S GROSSARY PLUS STATUS
    // =====================================

    /*
     * Your current Grossary database
     * uses users_info.
     *
     * The authenticated Supabase user ID
     * should match users_info.id.
     */const {
  data: profile,
  error: profileError,
} =
  await adminSupabase
    .from("users_info")
    .select(`
      id,
      is_plus,
      plus_status,
      plus_trial_ends_at,
      plus_current_period_start,
      plus_current_period_end,
      plus_cancel_at_period_end
    `)
    .eq(
      "id",
      user.id
    )
    .single();

    console.log(
      "Grossary Plus profile:",
      {
        userId:
          user.id,

        profile:
          profile ||
          null,

        profileError:
          profileError ||
          null,
      }
    );


    if (
      profileError ||
      !profile
    ) {

      console.error(
        "Unable to load Grossary Plus profile:",
        profileError
      );


      return NextResponse.json(
        {
          success:
            false,

          error:
            "PROFILE_NOT_FOUND",

          message:
            "Unable to verify your Grossary Plus subscription.",
        },
        {
          status:
            500,
        }
      );
    }


    // =====================================
    // 3. CHECK GROSSARY PLUS ACCESS
    // =====================================

    /*
     * Users have access when:
     *
     * is_plus = true
     *
     * AND
     *
     * plus_status = active
     * OR
     * plus_status = trialing
     */

    const validPlusStatus =
      profile.plus_status ===
        "active" ||
      profile.plus_status ===
        "trialing";

// ========================================
// CHECK GROSSARY PLUS ACCESS
// ========================================

const now =
  new Date();


let hasPlusAccess =
  false;


let accessReason =
  null;


// ========================================
// ACTIVE TRIAL
// ========================================

if (
  profile.is_plus === true &&
  profile.plus_status === "trialing"
) {

  const trialEndsAt =
    profile.plus_trial_ends_at
      ? new Date(
          profile.plus_trial_ends_at
        )
      : null;


  if (
    trialEndsAt &&
    !Number.isNaN(
      trialEndsAt.getTime()
    ) &&
    trialEndsAt > now
  ) {

    hasPlusAccess =
      true;

    accessReason =
      "active_trial";

  } else {

    /*
     * Trial has expired.
     *
     * Until Paystack confirms the first
     * R39 payment, don't continue giving
     * Plus access.
     */

    console.log(
      "Grossary Plus trial expired:",
      {
        userId:
          user.id,

        trialEndsAt:
          profile.plus_trial_ends_at,
      }
    );


    // Keep DB state from lying about access.

    const {
      error:
        expireError,
    } =
      await adminSupabase
        .from(
          "users_info"
        )
      .update({

  is_plus:
    false,

  plus_status:
    profile.plus_cancel_at_period_end
      ? "cancelled"
      : "trial_expired",

})
        .eq(
          "id",
          user.id
        )
        .eq(
          "plus_status",
          "trialing"
        );


    if (
      expireError
    ) {

      console.error(
        "Failed to mark Grossary Plus trial expired:",
        expireError
      );

    }
  }
}


// ========================================
// ACTIVE PAID SUBSCRIPTION
// ========================================

if (
  profile.is_plus === true &&
  profile.plus_status === "active"
) {

  const periodEnd =
    profile.plus_current_period_end
      ? new Date(
          profile.plus_current_period_end
        )
      : null;


  /*
   * Once we're using webhooks in
   * production, an active subscription
   * should have a billing period end.
   */

  if (
    periodEnd &&
    !Number.isNaN(
      periodEnd.getTime()
    ) &&
    periodEnd > now
  ) {

    hasPlusAccess =
      true;

    accessReason =
      "active_subscription";

  } else {

    console.log(
      "Grossary Plus paid period expired:",
      {
        userId:
          user.id,

        periodEnd:
          profile.plus_current_period_end,
      }
    );


    const {
      error:
        expireError,
    } =
      await adminSupabase
        .from(
          "users_info"
        )
.update({

  is_plus:
    false,

  plus_status:
    profile.plus_cancel_at_period_end
      ? "cancelled"
      : "expired",

})
        .eq(
          "id",
          user.id
        )
        .eq(
          "plus_status",
          "active"
        );


    if (
      expireError
    ) {

      console.error(
        "Failed to expire Grossary Plus:",
        expireError
      );

    }
  }
}


// ========================================
// PAST-DUE GRACE PERIOD
// ========================================

if (
  profile.is_plus === true &&
  profile.plus_status === "past_due"
) {

  const periodEnd =
    profile.plus_current_period_end
      ? new Date(
          profile.plus_current_period_end
        )
      : null;


  if (
    periodEnd &&
    !Number.isNaN(
      periodEnd.getTime()
    )
  ) {

    const gracePeriodEnd =
      new Date(
        periodEnd
      );


    gracePeriodEnd.setDate(
      gracePeriodEnd.getDate() +
      3
    );


    if (
      gracePeriodEnd > now
    ) {

      hasPlusAccess =
        true;

      accessReason =
        "payment_grace_period";

    } else {

      const {
        error:
          expireError,
      } =
        await adminSupabase
          .from(
            "users_info"
          )
          .update({

            is_plus:
              false,

            plus_status:
              "past_due_expired",

          })
          .eq(
            "id",
            user.id
          )
          .eq(
            "plus_status",
            "past_due"
          );


      if (
        expireError
      ) {

        console.error(
          "Failed to expire past-due Grossary Plus:",
          expireError
        );

      }
    }
  }
}


// ========================================
// DENY ACCESS
// ========================================

if (
  !hasPlusAccess
) {

  console.log(
    "Grossary Plus access denied:",
    {
      userId:
        user.id,

      status:
        profile.plus_status,

      isPlus:
        profile.is_plus,
    }
  );


  return NextResponse.json(
    {
      success:
        false,

      error:
        "PLUS_REQUIRED",

      plusStatus:
        profile.plus_status,

      redirectTo:
        "/account/forms/subscribe",
    },
    {
      status:
        403,
    }
  );
}


console.log(
  "Grossary Plus access granted:",
  {
    userId:
      user.id,

    reason:
      accessReason,
  }
);


    // =====================================
    // 4. READ REQUEST BODY
    // =====================================

    const body =
      await request.json();


    const {
      listId,
      latitude,
      longitude,
    } =
      body;


    console.log(
      "Grossary Plus request:",
      {
        listId,
        latitude,
        longitude,
      }
    );


    // =====================================
    // 5. VALIDATE LIST ID
    // =====================================

    if (!listId) {

      return NextResponse.json(
        {
          success:
            false,

          error:
            "LIST_ID_REQUIRED",

          message:
            "List ID is required.",
        },
        {
          status:
            400,
        }
      );
    }


    // =====================================
    // 6. VALIDATE LOCATION
    // =====================================

    const userLatitude =
      Number(
        latitude
      );


    const userLongitude =
      Number(
        longitude
      );


    if (
      !Number.isFinite(
        userLatitude
      ) ||
      !Number.isFinite(
        userLongitude
      )
    ) {

      return NextResponse.json(
        {
          success:
            false,

          error:
            "INVALID_LOCATION",

          message:
            "Valid latitude and longitude are required.",
        },
        {
          status:
            400,
        }
      );
    }


    console.log(
      "Grossary Plus coordinates:"
    );

    console.log(
      "latitude:",
      userLatitude
    );

    console.log(
      "longitude:",
      userLongitude
    );


    // =====================================
    // 7. GET USER'S LIST
    // =====================================

    /*
     * Because adminSupabase bypasses RLS,
     * we explicitly require:
     *
     * user_lists.user_id = user.id
     *
     * This prevents one Plus user from
     * accessing another user's list.
     */

    const {
      data:
        list,

      error:
        listError,
    } =
      await adminSupabase
        .from(
          "user_lists"
        )
        .select(`
          id,
          list_name,
          list_budget,
          user_id
        `)
        .eq(
          "id",
          listId
        )
        .eq(
          "user_id",
          user.id
        )
        .single();


    if (
      listError ||
      !list
    ) {

      console.error(
        "Grossary Plus list error:",
        listError
      );


      return NextResponse.json(
        {
          success:
            false,

          error:
            "LIST_NOT_FOUND",

          message:
            "The grocery list could not be found.",
        },
        {
          status:
            404,
        }
      );
    }


    console.log(
      "Grossary Plus list:",
      {
        id:
          list.id,

        name:
          list.list_name,

        budget:
          list.list_budget,

        userId:
          list.user_id,
      }
    );


    // =====================================
    // 8. GET LIST ITEMS
    // =====================================

    const {
      data:
        items,

      error:
        itemsError,
    } =
      await adminSupabase
        .from(
          "list_items"
        )
        .select(`
          id,
          list_id,
          item_name,
          item_category,
          item_brand,
          item_quantity,
          item_volume_mass,
          item_unit
        `)
        .eq(
          "list_id",
          listId
        );


    if (
      itemsError
    ) {

      console.error(
        "Grossary Plus list items error:",
        itemsError
      );


      return NextResponse.json(
        {
          success:
            false,

          error:
            "ITEMS_LOAD_FAILED",

          message:
            "Could not load grocery list items.",
        },
        {
          status:
            500,
        }
      );
    }


    if (
      !items ||
      items.length ===
        0
    ) {

      return NextResponse.json(
        {
          success:
            false,

          error:
            "EMPTY_LIST",

          message:
            "This grocery list has no items.",
        },
        {
          status:
            400,
        }
      );
    }


    console.log(
      "Grossary Plus items:",
      items.length
    );


// ========================================
// 9. DISCOVER SHARED AND INDIVIDUAL STORES
// ========================================

console.log("Finding nearby Grossary Plus locations...");

const discovery = await findSharedShoppingLocations(
  userLatitude,
  userLongitude
);

if (!discovery) {
  return NextResponse.json(
    {
      success: false,
      error: "STORE_DISCOVERY_FAILED",
      message: "Could not discover nearby grocery stores.",
    },
    { status: 500 }
  );
}

const MAX_USER_DISTANCE_KM = 5;

const retailerDefinitions = {
  checkers: {
    name: "Checkers",
  },
  pnp: {
    name: "Pick n Pay",
  },
  spar: {
    name: "SPAR",
  },
};

function getStoreId(store) {
  return (
    store?.storeId ??
    store?.providerStoreId ??
    store?.store_id ??
    null
  );
}

function getStoreName(store, retailerKey) {
  return (
    store?.storeName ??
    store?.name ??
    retailerDefinitions[retailerKey]?.name ??
    retailerKey
  );
}

function getStoreDistance(store) {
  const distance = Number(
    store?.distanceFromUser ??
    store?.distanceFromUserKm ??
    store?.distanceKm
  );

  return Number.isFinite(distance)
    ? distance
    : Infinity;
}

function createRetailerLocation(store, retailerKey) {
  const storeId = getStoreId(store);

  if (!storeId) {
    return null;
  }

  return {
    storeId: String(storeId),

    storeName: getStoreName(
      store,
      retailerKey
    ),

    location:
      store?.location ??
      store?.address?.suburb ??
      store?.address?.city ??
      store?.address?.street ??
      null,

    street:
      store?.street ??
      store?.address?.street ??
      null,

    latitude: Number(store?.latitude),
    longitude: Number(store?.longitude),
  };
}

function createSharedLocation(match) {
  const location = {
    name: "Shared shopping location",

    distanceKm:
      match.distanceFromUserKm ?? null,

    distanceBetweenStoresKm:
      match.distanceBetweenStoresKm ??
      match.distanceKm ??
      null,
  };

  let retailerCount = 0;

  for (const retailerKey of Object.keys(retailerDefinitions)) {
    const store = match?.[retailerKey];

    if (!store) continue;

    const retailerLocation = createRetailerLocation(
      store,
      retailerKey
    );

    if (!retailerLocation) continue;

    location[retailerKey] = retailerLocation;
    retailerCount++;
  }

  if (retailerCount < 2) {
    return null;
  }

  return location;
}

function createIndividualLocation(
  store,
  retailerKey
) {
  const retailerLocation = createRetailerLocation(
    store,
    retailerKey
  );

  if (!retailerLocation) {
    return null;
  }

  const distanceKm = getStoreDistance(store);

  if (
    !Number.isFinite(distanceKm) ||
    distanceKm > MAX_USER_DISTANCE_KM
  ) {
    return null;
  }

  return {
    name: retailerLocation.storeName,
    distanceKm,
    [retailerKey]: retailerLocation,
  };
}

function getOptimizationTotal(optimization) {
  const total = Number(
    optimization?.optimized?.total
  );

  return Number.isFinite(total)
    ? total
    : Infinity;
}

function getOptimizationCoverage(optimization) {
  return {
    itemCount: Number(
      optimization?.itemCount ?? items.length
    ),

    matchedCount: Number(
      optimization?.matchedCount ?? 0
    ),

    unmatchedCount: Number(
      optimization?.unmatchedCount ?? items.length
    ),

    complete:
      optimization?.complete === true,
  };
}

async function runLocationOptimization(
  location,
  mode,
  retailerKeys
) {
  try {
    console.log(
      `Optimizing ${mode} location:`,
      location.name,
      retailerKeys
    );

    const optimization =
      await optimizeShoppingLocation({
        items,
        location,
        latitude: userLatitude,
        longitude: userLongitude,
      });

    if (!optimization) {
      return null;
    }

    return {
      mode,
      location,
      optimization,

      distanceFromUserKm:
        Number(location.distanceKm),

      coverage:
        getOptimizationCoverage(optimization),

      total:
        getOptimizationTotal(optimization),

      retailers:
        retailerKeys.map(
          key => retailerDefinitions[key].name
        ),
    };

  } catch (error) {
    console.error(
      `Optimization failed for ${location.name}:`,
      error?.message || error
    );

    return null;
  }
}


// ========================================
// 10. BUILD SHARED LOCATION CANDIDATES
// ========================================

const sharedLocations = Array.isArray(
  discovery.sharedLocations
)
  ? discovery.sharedLocations
  : [];

const sharedCandidates = sharedLocations
  .map(match => {
    const location = createSharedLocation(match);

    if (!location) {
      return null;
    }

    const retailerKeys = Object.keys(
      retailerDefinitions
    ).filter(key => Boolean(location[key]));

    return {
      match,
      location,
      retailerKeys,
    };
  })
  .filter(Boolean);

console.log(
  "Qualifying shared locations:",
  sharedCandidates.length
);


// ========================================
// 11. SELECT SHARED OR SEPARATE-STORE MODE
// ========================================

let mode = "separate";
let successfulResults = [];

if (sharedCandidates.length > 0) {
  mode = "shared";

  console.log(
    "Shared locations found. Using shared-location optimization."
  );

  const results = await Promise.all(
    sharedCandidates.map(candidate =>
      runLocationOptimization(
        candidate.location,
        "shared",
        candidate.retailerKeys
      )
    )
  );

  successfulResults = results.filter(Boolean);

} else {
  console.log(
    "No shared locations within 1 km. Using separate-store fallback."
  );

  // ======================================
  // 11A. COLLECT INDIVIDUAL STORES WITHIN 5 KM
  // ======================================

  const individualStoreGroups = {
    checkers: discovery.checkersStores || [],
    pnp: discovery.pnpStores || [],
    spar: discovery.sparStores || [],
  };

  const individualCandidates = [];

  for (const retailerKey of Object.keys(
    individualStoreGroups
  )) {
    const stores = individualStoreGroups[retailerKey];

    for (const store of stores) {
      const distanceKm = getStoreDistance(store);

      if (
        !Number.isFinite(distanceKm) ||
        distanceKm > MAX_USER_DISTANCE_KM
      ) {
        continue;
      }

      const location = createIndividualLocation(
        store,
        retailerKey
      );

      if (!location) {
        console.warn(
          `Skipping ${retailerKey} store without a valid store ID:`,
          store
        );

        continue;
      }

      individualCandidates.push({
        location,
        retailerKey,
        distanceKm,
      });
    }
  }

  // Closest stores first.
  individualCandidates.sort(
    (a, b) => a.distanceKm - b.distanceKm
  );

  console.log(
    "Individual stores within 5 km:",
    individualCandidates.length
  );

  if (individualCandidates.length === 0) {
    return NextResponse.json(
      {
        success: false,
        error: "NO_NEARBY_STORES",
        message:
          "No supported grocery stores were found within 5 km of your location.",
        result: {
          userLocation: discovery.userLocation,
          sharedLocationCount: 0,
          storeSources: discovery.storeSources,
          storeErrors: discovery.storeErrors,
        },
      },
      { status: 404 }
    );
  }

  // ======================================
  // 11B. OPTIMIZE EACH STORE INDEPENDENTLY
  // ======================================

  const results = await Promise.all(
    individualCandidates.map(candidate =>
      runLocationOptimization(
        candidate.location,
        "separate",
        [candidate.retailerKey]
      )
    )
  );

  successfulResults = results.filter(Boolean);
}


// ========================================
// 12. HANDLE OPTIMIZATION FAILURES
// ========================================

if (successfulResults.length === 0) {
  return NextResponse.json(
    {
      success: false,
      error: "OPTIMIZATION_FAILED",
      message:
        "Grossary Plus found nearby stores but could not retrieve usable prices. Please try again.",
      result: {
        mode,
        userLocation: discovery.userLocation,
        storeSources: discovery.storeSources,
        storeErrors: discovery.storeErrors,
      },
    },
    { status: 503 }
  );
}


// ========================================
// 13. CHOOSE BEST AND CONVENIENT OPTIONS
// ========================================

// A complete basket is required for the Best recommendation.
// This prevents a store with fewer matched products from
// appearing cheaper simply because fewer items were priced.

const completeResults = successfulResults.filter(
  result =>
    result.coverage.complete &&
    Number.isFinite(result.total)
);

// Lowest total among complete baskets.
const bestOption = completeResults.length > 0
  ? [...completeResults].sort(
      (a, b) => a.total - b.total
    )[0]
  : null;

// Closest successfully optimized location.
const convenientOption = [...successfulResults].sort(
  (a, b) =>
    a.distanceFromUserKm -
    b.distanceFromUserKm
)[0];

// If both options are the same physical recommendation,
// return it only once.
function getRecommendationIdentity(result) {
  if (!result) return null;

  const retailerKey = result.retailers?.[0] || "";

  const retailerLocation =
    result.location?.[retailerKey];

  if (retailerLocation?.storeId) {
    return `${retailerKey}:${retailerLocation.storeId}`;
  }

  return result.location?.name || null;
}

const bestIdentity =
  getRecommendationIdentity(bestOption);

const convenientIdentity =
  getRecommendationIdentity(convenientOption);

const sameRecommendation =
  Boolean(bestOption) &&
  Boolean(convenientOption) &&
  bestIdentity === convenientIdentity;

const recommendations = [];

if (bestOption) {
  recommendations.push({
    type: "best",
    label: "Best",
    reason: "Lowest complete basket total",
    ...bestOption,
  });
}

if (
  convenientOption &&
  !sameRecommendation
) {
  recommendations.push({
    type: "convenient",
    label: "Convenient",
    reason: "Closest successfully priced location",
    ...convenientOption,
  });
}


// ========================================
// 14. RESPONSE
// ========================================

const primaryOption =
  bestOption ||
  convenientOption;

console.log(
  "Grossary Plus recommendations:",
  {
    mode,
    successfulOptions: successfulResults.length,
    best: bestOption?.location?.name || null,
    bestTotal: bestOption?.total ?? null,
    convenient:
      convenientOption?.location?.name || null,
    convenientDistance:
      convenientOption?.distanceFromUserKm ?? null,
    sameRecommendation,
  }
);

return NextResponse.json(
  {
    success: true,

    result: {
      // LIST
      list: {
        id: list.id,
        name: list.list_name,
        budget: list.list_budget,
        itemCount: items.length,
      },

      // USER LOCATION
      userLocation: discovery.userLocation,

      // STRATEGY
      mode,

      // RECOMMENDATIONS
      recommendations,

      bestOption:
        bestOption
          ? {
              ...bestOption,
              label: "Best",
            }
          : null,

      convenientOption:
        convenientOption
          ? {
              ...convenientOption,
              label: sameRecommendation
                ? "Best and Convenient"
                : "Convenient",
            }
          : null,

      sameRecommendation,

      // BACKWARDS-COMPATIBLE FIELDS
      shoppingLocation:
        primaryOption?.location ?? null,

      optimization:
        primaryOption?.optimization ?? null,

      // DISCOVERY INFORMATION
      sharedLocationCount:
        sharedCandidates.length,

      optimizedLocationCount:
        successfulResults.length,

      storeSources:
        discovery.storeSources,

      storeErrors:
        discovery.storeErrors,

      // Explain when no complete basket was found.
      recommendationMessage:
        bestOption
          ? null
          : "No store could price every item on your list. The Convenient option is shown with its matched-item coverage; a Best complete-basket recommendation is unavailable.",
    },
  },
  {
    status: 200,
  }
);


  } catch (error) {

    console.error(
      "================================="
    );

    console.error(
      "Grossary Plus error:",
      error
    );

    console.error(
      "================================="
    );


    return NextResponse.json(
      {
        success:
          false,

        error:
          "GROSSARY_PLUS_ERROR",

        message:
          error?.message ||
          "Grossary Plus failed.",
      },
      {
        status:
          500,
      }
    );
  }
}