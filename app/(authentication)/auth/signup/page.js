
import Testimonials from "@/app/(website)/_components/Testimonials";
import SocialAuth from "../../SocialAuth";
import Link from "next/link"
import Visuals from "./Visuals";


export const metadata = {
  title: "Sign Up | Smart Grocery Shopping & Budget Tracking",
  title: "Sign Up to Grossary | Smart Grocery Shopping & Budget Tracking",
  
  description:
    "signup to Grossary to easily manage grocery lists, track shopping costs in real time, compare prices, and plan smarter shopping trips across South African stores.",

  keywords: [
    "Grossary",
    "grocery app",
    "grocery shopping",
    "shopping list app",
    "budget grocery app",
    "South Africa grocery app",
    "price tracking",
    "meal planning",
    "Shoprite",
    "Checkers",
    "Woolworths",
    "Pick n Pay",
    "SPAR",
    "Makro",
    "Clicks",
    "grocery specials",
    "shopping budget tracker",
    "student grocery app",
  ],

  metadataBase: new URL("https://grossary.shop"),

  alternates: {
    canonical: "/signup",
  },

  openGraph: {
    title: "Sign Up to Grossary",
    
    description:
      "Access your grocery lists, shopping budgets, and price tracking tools with Grossary.",

    url: "https://grossary.shop/login",
    
    siteName: "Grossary",

    locale: "en_ZA",

    type: "website",

    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "Grossary grocery shopping app",
      },
    ],
  },

  twitter: {
    card: "summary_large_image",

    title: "Sign Up to Grossary",

    description:
      "Manage grocery lists, track spending, and shop smarter with Grossary.",

    images: ["/og-image.png"],
  },

  robots: {
    index: false, // usually better for auth pages
    follow: true,

    googleBot: {
      index: false,
      follow: true,
      "max-snippet": -1,
      "max-image-preview": "large",
      "max-video-preview": -1,
    },
  },

  category: "shopping",

  applicationName: "Grossary",

  authors: [
    {
      name: "Asanda Ngcobo",
    },
  ],
};

export default function Page() {
  return (
    <main className="w-full h-dvh md:flex md:items-center md:justify-center md:bg-gray-100 md:p-8">
      <div
        className="w-full h-full flex flex-col items-center justify-center
        md:flex-row-reverse md:items-stretch md:justify-start
        md:max-w-5xl md:h-[min(640px,85vh)]
        md:rounded-3xl md:shadow-2xl md:overflow-hidden md:bg-white"
      >
        <Testimonials/>
        {/* <Visuals /> */}
        <SocialAuth />
      </div>
    </main>
  );
}
