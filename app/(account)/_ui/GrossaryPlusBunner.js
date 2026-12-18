"use client";

import {
  useState,
  useEffect,
  useRef,
} from "react";

import {
  useRouter,
} from "next/navigation";



import GrossaryPlusLoading from "./GrossaryPlusLoading";
import GrossaryPlusResults from "./GrossaryPlusResults";
import toast from "react-hot-toast";


function useScreenWakeLock(active) {
  const wakeLockRef = useRef(null);
  const requestInProgressRef = useRef(false);

  useEffect(() => {
    if (!active) return;

    let mounted = true;

    async function requestWakeLock() {
      if (
        !mounted ||
        document.visibilityState !== "visible" ||
        !("wakeLock" in navigator) ||
        wakeLockRef.current ||
        requestInProgressRef.current
      ) {
        return;
      }

      requestInProgressRef.current = true;

      try {
        const wakeLock = await navigator.wakeLock.request("screen");

        if (!mounted) {
          await wakeLock.release();
          return;
        }

        wakeLockRef.current = wakeLock;

        console.log("Grossary: Screen wake lock acquired");

        wakeLock.addEventListener("release", () => {
          if (wakeLockRef.current === wakeLock) {
            wakeLockRef.current = null;
          }

          console.log("Grossary: Screen wake lock released");

          // Retry if optimization is still active and the page is visible.
          if (
            mounted &&
            document.visibilityState === "visible"
          ) {
            requestWakeLock();
          }
        });
      } catch (error) {
        console.warn(
          "Grossary: Wake lock request failed:",
          error
        );
      } finally {
        requestInProgressRef.current = false;
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        requestWakeLock();
      }
    }

    requestWakeLock();

    document.addEventListener(
      "visibilitychange",
      handleVisibilityChange
    );

    return () => {
      mounted = false;

      document.removeEventListener(
        "visibilitychange",
        handleVisibilityChange
      );

      if (wakeLockRef.current) {
        const lock = wakeLockRef.current;
        wakeLockRef.current = null;
        lock.release().catch(console.error);
      }
    };
  }, [active]);
}

function GrossaryPlusBunner({
  results,
  optimizing,
  error,
  onRetry,
  setGrossaryPlusRun,
  listId,
  setplus
}) {

  const [
    savingPlan,
    setSavingPlan,
  ] =
    useState(false);

    const router =
  useRouter();

useScreenWakeLock(optimizing);

  
function compactGrossaryPlusItem(item) {
  if (!item) return null;

  const requestedItem = item.requestedItem;
  const product = item.product;

  return {
    matched: item.matched,
    itemId: item.itemId,

    requestedItem: requestedItem
      ? {
          id: requestedItem.id,
          item_name: requestedItem.item_name,
        }
      : null,

    selectedRetailer: item.selectedRetailer,
    retailer: item.retailer,
    storeId: item.storeId,
    storeName: item.storeName,
    branchName: item.branchName,

    // Price fields
    unitPrice: item.unitPrice,
    price: item.price,
    normalUnitPrice: item.normalUnitPrice,
    normalTotal: item.normalTotal,
    normalPrice: item.normalPrice,
    regularPrice: item.regularPrice,

    // Loyalty fields
    loyaltyPrice: item.loyaltyPrice,
    rewardsPrice: item.rewardsPrice,
    loyaltySavings: item.loyaltySavings,
    loyaltyApplied: item.loyaltyApplied,
    requiresLoyaltyCard: item.requiresLoyaltyCard,

    // Promotion fields
    promotionMessage: item.promotionMessage,
    promotionType: item.promotionType,
    promotionMechanic: item.promotionMechanic,
    promotionBundlePrice: item.promotionBundlePrice,
    promotionalSavings: item.promotionalSavings,

    productName: item.productName,
    imageUrl: item.imageUrl,

    product: product
      ? {
          storeId: product.storeId,
          storeName: product.storeName,
          branchName: product.branchName,

          price: product.price,
          unitPrice: product.unitPrice,
          normalUnitPrice: product.normalUnitPrice,
          normalPrice: product.normalPrice,
          regularPrice: product.regularPrice,

          loyaltyPrice: product.loyaltyPrice,
          rewardsPrice: product.rewardsPrice,

          productName: product.productName,
          imageUrl:
            product.imageUrl ||
            product.image_url ||
            null,

          promotionMessage: product.promotionMessage,
        }
      : null,
  };
}

  function compactGrossaryPlusResult(results) {
  const data = results?.result || results;
  const optimization = data?.optimization;

  if (!optimization) {
    throw new Error("Optimization result is missing.");
  }

  const optimized = optimization.optimized;
  const cheapest = optimization.singleStoreOptions?.cheapest;

  return {
    shoppingLocation: data.shoppingLocation,

    optimization: {
      location: optimization.location,
      complete: optimization.complete,
      itemCount: optimization.itemCount,
      matchedCount: optimization.matchedCount,
      unmatchedCount: optimization.unmatchedCount,

      unmatchedItems: Array.isArray(optimization.unmatchedItems)
        ? optimization.unmatchedItems.map(() => null)
        : [],

      optimized: optimized
        ? {
            total: optimized.total,
            items: (optimized.items || []).map(
              compactGrossaryPlusItem
            ),
          }
        : null,

      singleStoreOptions: {
        cheapest: cheapest
          ? {
              retailer: cheapest.retailer,
              storeId: cheapest.storeId,
              storeName: cheapest.storeName,
              branchName: cheapest.branchName,
              total: cheapest.total,
              partial: cheapest.partial,
              complete: cheapest.complete,
              matchedCount: cheapest.matchedCount,
              unmatchedCount: cheapest.unmatchedCount,

              items: (cheapest.items || []).map(
                compactGrossaryPlusItem
              ),
            }
          : null,
      },
    },
  };
}
  
async function handleSelectPlan(basketTotal, savings) {
  try {
    setSavingPlan(true);

    const compactResults = compactGrossaryPlusResult(results);

    const payload = {
      listId,
      basketTotal,
      savings,
      result: compactResults,
    };

    console.log(
      "Grossary Plus select-plan payload size:",
      new Blob([JSON.stringify(payload)]).size,
      "bytes"
    );

    const response = await fetch(
      "/api/grossary-plus/select-plan",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || "Unable to save shopping plan."
      );
    }

    console.log("Grossary Plus plan saved:", data);

    router.refresh();

    setGrossaryPlusRun((prev) => !prev);

    toast.success(
      "Grossary+ shopping plan added to your list.",
      {
        duration: 4000,
        style: {
          background: "#0B2E1E",
          color: "#fff",
        },
      }
    );
  } catch (error) {
    console.error(
      "Failed to save Grossary Plus plan:",
      error
    );

    toast.error(
      error.message || "We couldn't update your list.",
      {
        duration: 4000,
        style: {
          background: "#0B2E1E",
          color: "#fff",
        },
      }
    );
  } finally {
    setSavingPlan(false);
  }
}
  return (
    <div
      className="
        fixed
        inset-0
        z-50
        bg-[#F7FAF8]
        overflow-y-auto
      "
    >

      <header
        className="
          sticky
          top-0
          z-20
          bg-white
          border-b
          border-gray-100
        "
      >

        <div
          className="
            max-w-3xl
            mx-auto
            px-4
            py-4
            flex
            items-center
            justify-between
          "
        >

          <div>

            <p
              className="
                font-bold
                text-[#0B2E1E]
              "
            >
              Grossary Plus
            </p>

            <p
              className="
                text-xs
                text-gray-500
              "
            >
              Your optimised shopping plan
            </p>

          </div>



        </div>

      </header>


      <main
        className="
          max-w-3xl
          mx-auto
          px-4
          py-6
          pb-24
        "
      >

        {optimizing ? (

          <GrossaryPlusLoading />

        ) : (

          <GrossaryPlusResults
            results={
              results
            }
            onSelectPlan={
              handleSelectPlan
            }
            savingPlan={
              savingPlan
            }
            error={error}
            onRetry={onRetry}
            setGrossaryPlusRun={setGrossaryPlusRun}
            setplus={setplus}
          />

        )}

      </main>

    </div>
  );
}


export default GrossaryPlusBunner;