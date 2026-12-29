"use client";

import "react-responsive-carousel/lib/styles/carousel.min.css";
import { Carousel } from "react-responsive-carousel";
import TestimonialBunner from "./TestimonialBunner";
import { Quicksand } from "next/font/google";

// const testimonials = [
//   {
//     testimonial:
//       `As an NSFAS student, I have to make every rand count. Grossary helps me plan my groceries before I leave res, so I don't end up buying things I don't need.
//        Seeing my running total while I shop has helped me stay within my monthly allowance`,
//     name: "— Lerato M",
//     occupation: "UJ",
//     id: 1,
//   },
//   {
//     testimonial:
//       "It’s simple but powerful. I always know exactly how much I’m spending before I even get to the till.",
//     name: "— Sibusiso",
//     occupation: "UKZN",
//     id: 2,
//   },

//     {
//     testimonial:
//       "Living away from home means I have to budget carefully. Grossary helps me organize my shopping list, estimate how much I'll spend, and avoid impulse buys. It's become part of my grocery routine every month.",
//     name: "— Aphiwe S",
//     occupation: "University of Cape Town",
//     id: 3,
//   },
//   {
//     testimonial:
//       "Between school lunches and household groceries, things add up fast. Grossary helps me stay in control of every rand.",
//     name: "— Thandi",
//     occupation: "Mother of 2 · Project Manager",
//     id: 4,
//   },

  
// ];
const testimonials = [
  {
    testimonial:
      `As a young professional, I don't have time to scroll through different store catalogues looking for specials.
       Grossary Plus does the comparison for me and helps me find the best deals nearby. I've been saving both time and money on my monthly groceries.`,
    name: "— Naledi K",
    occupation: "Marketing Coordinator",
    id: 1,
  },
  {
    testimonial:
      `I used to shop at the same supermarket every month because comparing prices across stores was too much work. 
      With Grossary Plus, I can see where my shopping list costs less and make better decisions with my salary.`,
    name: "— Kabelo T",
    occupation: "Software Developer",
    id: 2,
  },
  {
    testimonial:
      `The best part is not having to check the Checkers, Pick n Pay and Shoprite catalogues one by one.
       I just create my shopping list and let Grossary Plus find better prices. It's made grocery shopping so much easier.`,
    name: "— Zinhle M",
    occupation: "Financial Analyst",
    id: 3,
  },
  {
    testimonial:
      `Living on a monthly salary means I want my money to go as far as possible. Grossary Plus helps me discover cheaper alternatives and compare stores before shopping. I no longer have to wonder whether I could have bought the same groceries for less somewhere else.`,
    name: "— Mthobisi N",
    occupation: "Project Manager",
    id: 4,
  },
];

const HeaderFont = Quicksand({
  subsets: ["latin"],
  display: "swap",
});

function Testimonials() {
  return (
    <section className="w-full py-3 px-4 mt-10 flex flex-col items-center
     ">
      
      {/* <h2
        className={`text-2xl md:text-3xl font-semibold text-center text-gray-900 mb-10 ${HeaderFont.className}`}
      >
        Trusted by everyday shoppers
      </h2>

      <p className="text-center text-gray-500 max-w-xl mb-10 text-sm md:text-base">
        From students to professionals, Grossary helps people take control of
        grocery spending without overthinking it.
      </p> */}

      <div className="w-full max-w-2xl">
        <Carousel
          showThumbs={false}
          autoPlay
          infiniteLoop
          interval={10000}
          showArrows={false}
          showStatus={false}
          swipeable
          emulateTouch
        >
          {testimonials.map((t) => (
            <TestimonialBunner usertestimonial={t} key={t.id} />
          ))}
        </Carousel>
      </div>
    </section>
  );
}

export default Testimonials;