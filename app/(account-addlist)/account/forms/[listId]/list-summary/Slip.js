import Logo from "@/app/(website)/_components/Logo"
import { Lexend_Deca, Courier_Prime } from "next/font/google"
import Link from "next/link"

const ButtonFont = Lexend_Deca({
  subsets: ["latin"],
  display: "swap",
})

const ReceiptFont = Courier_Prime({
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
})

const PAPER = "#fffdf8"
const TEETH = 30 // keep even

// Zigzag edge built with clip-path so the drop-shadow follows the tears
function zigzag(position) {
  const pts = []
  for (let i = 0; i <= TEETH; i++) {
    const x = (i * 100) / TEETH
    const tip = i % 2 === 0
    const y = position === "top" ? (tip ? 0 : 100) : tip ? 100 : 0
    pts.push(`${x}% ${y}%`)
  }
  pts.push(position === "top" ? "100% 100%, 0% 100%" : "100% 0%, 0% 0%")
  return `polygon(${pts.join(", ")})`
}

function Divider({ double = false }) {
  return (
    <div
      className={`my-3 border-t border-black/40 ${
        double ? "border-double border-t-4" : "border-dashed"
      }`}
    />
  )
}

async function Slip({ list, listItems, listId }) {
  const totalQty = listItems.reduce(
    (sum, i) => sum + Number(i.item_quantity || 0),
    0
  )

  // decorative barcode derived from the list id
  const seed = String(listId).split("").map((c) => c.charCodeAt(0))
  const bars = Array.from({ length: 44 }, (_, i) => 1 + (seed[i % seed.length] + i * 7) % 4)

  return (
    <div className="mt-10 w-[90%] mx-[5%] text-black">
      {/* ---------- Receipt paper ---------- */}
      <div
        className="mx-auto max-w-sm"
        style={{ filter: "drop-shadow(0 6px 10px rgba(0,0,0,0.25))" }}
      >
        <div style={{ height: 10, background: PAPER, clipPath: zigzag("top") }} />

        <div
          className={`${ReceiptFont.className} px-5 py-4 text-[13px] leading-snug`}
          style={{ background: PAPER }}
        >
          {/* Header */}
          <div className="flex justify-center">
            <Logo />
          </div>
          <p className="mt-1 text-center text-xs">WhatsApp: +27 72 124 7120</p>

          <Divider />

          <h2 className="text-center">
            Your digital grocery slip for{" "}
            <span className="font-bold uppercase">{list.list_name}</span>
          </h2>
          <p className="mt-1 text-center text-xs">
            Shopped at {new Date(list.shopped_at).toLocaleDateString("en-GB")}
          </p>

          <Divider />

          {/* Column header */}
          <div className="flex justify-between text-xs font-bold uppercase">
            <span>Item</span>
            <span>Amount</span>
          </div>
          <Divider />

          {/* Items */}
          <ul className="space-y-2">
            {listItems.map((item) => (
              <li key={item.id}>
                <div className="flex justify-between gap-3">
                  <span className="uppercase break-words">
                    {item.item_name} {item.item_volume_mass}
                    {item.item_unit}
                  </span>
                  <span className="shrink-0">R{item.total_price}</span>
                </div>
                <div className="pl-3 text-xs text-black/60">
                  {item.item_quantity} x R{item.price}
                </div>
              </li>
            ))}
          </ul>

          <Divider />

          {/* Summary */}
          <div className="flex justify-between text-xs">
            <span>Items</span>
            <span>{listItems.length}</span>
          </div>
          <div className="flex justify-between text-xs">
            <span>Total quantity</span>
            <span>{totalQty}</span>
          </div>
          {list.list_budget != null && (
            <div className="flex justify-between text-xs">
              <span>Budget</span>
              <span>R{list.list_budget}</span>
            </div>
          )}
          {list.money_left != null && (
            <div className="flex justify-between text-xs">
              <span>Left over</span>
              <span>R{list.money_left}</span>
            </div>
          )}

          <Divider double />

          <div className="flex items-end justify-between">
            <div>
              <p className="text-base font-bold uppercase">Total</p>
              <p className="text-[10px] uppercase text-black/60">(approx)</p>
            </div>
            <p className="text-4xl font-bold">R{list.money_spent}</p>
          </div>

          <Divider double />

          <p className="text-center font-bold uppercase">
            Never lose your slips again
          </p>

          {/* Barcode */}
          <div className="mt-4 flex h-12 items-stretch justify-center gap-[2px]">
            {bars.map((w, i) => (
              <span key={i} className="bg-black" style={{ width: w }} />
            ))}
          </div>
          <p className="mt-1 text-center text-[10px] tracking-[0.3em] text-black/60">
            {String(listId).toUpperCase()}
          </p>

          <p className="mt-3 text-center text-xs">** Thank you for using grossary as your companion **</p>
        </div>

        <div style={{ height: 10, background: PAPER, clipPath: zigzag("bottom") }} />
      </div>

      {/* ---------- Actions ---------- */}
      <div className={`${ButtonFont.className} grid gap-4 my-10 mx-4`}>
        <Link
          href={`/account/cards`}
          className="flex h-10 min-w-[300px] items-center justify-center rounded-lg bg-[#0B2E1E]
           px-2 font-semibold text-white transition-colors hover:bg-[#041527] active:bg-gray-600"
        >
          Go To cards
        </Link>

        <Link
          href={`/account/lists/history`}
          className="flex h-10 min-w-[300px] items-center justify-center rounded-lg bg-[#1EC677] px-2 font-semibold text-[#04284B] transition-colors hover:bg-[#041527] active:bg-gray-600"
        >
          Finish Shopping
        </Link>

        <Link
          href={`/account/forms/${listId}`}
          className="flex h-10 min-w-[300px] items-center justify-center
           rounded-lg border border-[#04284B] bg-transparent px-2
            font-semibold text-black transition-all hover:opacity-70 active:bg-[#A2B06D]
            "
        >
          Continue Shopping
        </Link>
      </div>
    </div>
  )
}

export default Slip