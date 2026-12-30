import type { Faq } from "@/lib/structured-data";

/**
 * Area guides (plan 04 S5), in English. Rules for editing:
 * - `answer` replies to the title in two or three sentences. Search engines and AI assistants quote it.
 * - State only what a source or the owner confirms, and list the source. Where sources disagree, give the range.
 * - Change `updated` when the facts are checked again, not for a typo.
 */
export interface GuideSection { heading: string; body?: readonly string[]; points?: readonly string[] }
export interface Guide {
  slug: string; title: string; description: string; answer: string;
  published: string; updated: string;
  sections: readonly GuideSection[]; faqs: readonly Faq[]; sources: readonly { label: string; url: string }[];
}

const DATE = "2026-12-30";

export const guides: readonly Guide[] = [
  {
    slug: "how-to-reach-tarkarli",
    title: "How to reach Tarkarli",
    description: "Reach Tarkarli by train to Kudal, by air to Sindhudurg (Chipi) or Goa, or by road through Malvan, with distances and what to book ahead.",
    answer: "Take a Konkan Railway train to Kudal, then a taxi or bus by way of Malvan: Kudal is about 30 to 45 km from Tarkarli, depending on the route. By air, Sindhudurg Airport at Chipi is closest, about 20 to 30 km away. Tarkarli is about 7 km south of Malvan town.",
    published: DATE, updated: DATE,
    sections: [
      { heading: "By train", body: [
        "Kudal is the usual station for Tarkarli. It is on the Konkan Railway line between Mumbai and Goa. Kankavli and Sindhudurg Nagari are on the same line, and are useful when trains to Kudal are full.",
        "From Kudal, take a taxi straight to Tarkarli, or a bus to Malvan and an auto-rickshaw for the last stretch. Holiday trains fill up early, so book the train before anything else.",
      ] },
      { heading: "By air", body: [
        "Sindhudurg Airport (Chipi) is the nearest airport. In November 2026 Fly91 restarted daily flights from Navi Mumbai, and it also flies there from Pune, Hyderabad and Bengaluru. Flights here have stopped and started before, so check the airline's own site before you plan around them.",
        "Goa's two airports have many more flights. The one at Mopa, in North Goa, is the closer of the two to Malvan. The rest of the way is by road.",
      ] },
      { heading: "By road", body: [
        "Come down the Mumbai to Goa highway (NH 66), turn off for Malvan, and continue about 7 km south to Tarkarli. The last part is a narrow village road, so arrive in daylight if you can.",
      ] },
      { heading: "Getting around", points: [
        "Auto-rickshaws run between Malvan and Tarkarli.",
        "Devbag, where the Karli river meets the sea, is further along the same road.",
        "Ask your host to arrange a pick-up. Many can, if you tell them your train or flight.",
      ] },
    ],
    faqs: [
      { q: "Which railway station is nearest to Tarkarli?", a: "Kudal is the station most visitors use. It is about 30 to 45 km from Tarkarli by road, depending on the route." },
      { q: "Does Tarkarli have an airport?", a: "Not in the village. Sindhudurg Airport at Chipi is about 20 to 30 km away and has a small number of flights. Goa has far more." },
      { q: "How far is Tarkarli from Malvan?", a: "About 7 km by road. Buses and auto-rickshaws cover it." },
    ],
    sources: [
      { label: "Tarkarli, Wikipedia", url: "https://en.wikipedia.org/wiki/Tarkarli" },
      { label: "Reaching Tarkarli and Malvan from Mumbai and Pune, TrekGo", url: "https://trekgo.in/blog/how-to-reach-tarkarli-and-malvan-from-mumbai-and-pune" },
      { label: "Sindhudurg to Navi Mumbai flights resume, Free Press Journal", url: "https://www.freepressjournal.in/mumbai/sindhudurg-navi-mumbai-flights-to-resume-from-november-16-fly91-to-operate-daily-services" },
    ],
  },
  {
    slug: "best-time-to-visit-tarkarli",
    title: "Best time to visit Tarkarli",
    description: "When to visit Tarkarli: the months for clear water and scuba, when it is busiest, and what closes during the monsoon.",
    answer: "Visit Tarkarli between November and February for mild weather and clear water. Scuba and other water sports usually run from October to May. From June to September the monsoon stops diving, snorkelling and the boat to Sindhudurg Fort.",
    published: DATE, updated: DATE,
    sections: [
      { heading: "October to February", body: ["The most comfortable months. Days are warm, evenings are pleasant, and the sea settles after the rains. The clearest water is usually from November onwards. Christmas, New Year and long weekends are the busiest, so book those weeks early."] },
      { heading: "March to May", body: ["Hot and humid by day, with water sports still running. It is also mango season on the Konkan coast. Plan the beach for early morning and evening, and choose a room with air-conditioning if you feel the heat."] },
      { heading: "June to September", body: ["Monsoon. The coast turns green and quiet, but the sea is rough. Passenger boats stop, and with them the fort trip, scuba and snorkelling. Do not swim in the sea in these months. Come for the rain and the food, not the water."] },
      { heading: "Before you book water sports", points: [
        "The exact opening and closing dates change every year. Ask the operator.",
        "Even in season, a windy day can stop boats. Keep a spare morning.",
        "Clear water depends on recent weather, not only on the month.",
      ] },
    ],
    faqs: [
      { q: "Which month is best for scuba diving in Tarkarli?", a: "The water is usually clearest from November to April. The season runs from about October to May." },
      { q: "Can you visit Tarkarli in the monsoon?", a: "Yes, for the rain and the greenery. Diving, snorkelling and the boat to Sindhudurg Fort do not run, and the sea is not safe for swimming." },
      { q: "How many days are enough for Tarkarli?", a: "Two nights cover the beach, the fort and one water activity. Three nights leave a spare morning if the sea is rough." },
    ],
    sources: [
      { label: "Tarkarli, Maharashtra Tourism", url: "https://maharashtratourism.gov.in/beach/tarkarli/" },
      { label: "Diving in Malvan, PADI", url: "https://www.padi.com/diving-in/india/malvan/" },
      { label: "Best time to visit Tarkarli, Thomas Cook India", url: "https://www.thomascook.in/india-tourism/best-time-to-visit-tarkarli" },
    ],
  },
  {
    slug: "sindhudurg-fort",
    title: "Visiting Sindhudurg Fort from Tarkarli",
    description: "How to visit Sindhudurg Fort: the boat from Malvan jetty, when it runs, what to see inside, and the fort's history.",
    answer: "Sindhudurg Fort stands on an island just off Malvan, about 7 km from Tarkarli. Boats leave from Malvan jetty in the dry season and do not run in the monsoon. Chhatrapati Shivaji Maharaj had it built from 1664 to 1667, and it is one of the 12 forts in the Maratha Military Landscapes of India, a UNESCO World Heritage Site since 2025.",
    published: DATE, updated: DATE,
    sections: [
      { heading: "Getting there", body: [
        "Go to Malvan jetty by auto-rickshaw or car. Shared boats cross to the fort, which is roughly a kilometre from the jetty, and often wait until they have enough passengers.",
        "Go in the morning, when it is cooler. Ask about the last boat back before you cross.",
      ] },
      { heading: "What to see", points: [
        "The main gate, which is hidden until you are almost at the wall.",
        "Prints of a hand and a foot, kept in lime near the entrance and held to be Shivaji Maharaj's.",
        "The temple to Shivaji Maharaj inside the fort.",
        "The walk along the walls, with the open sea on one side and Malvan on the other.",
      ] },
      { heading: "A short history", body: ["Shivaji Maharaj chose Kurte island for a sea fort to guard the coast. Work began in 1664 under Hiroji Indulkar and took about three years. Together with forts such as Vijaydurg, it was part of the Maratha navy's defence of the Konkan."] },
      { heading: "What to carry", points: ["Water, a hat and sunscreen: there is little shade.", "Shoes with grip for the steps and walls.", "Cash for the boat and any entry fee. Ask for the current rates at the jetty."] },
    ],
    faqs: [
      { q: "Can you visit Sindhudurg Fort in the monsoon?", a: "No. Passenger boats from Malvan do not run during the monsoon, usually from June to September." },
      { q: "Who built Sindhudurg Fort?", a: "Chhatrapati Shivaji Maharaj had it built between 1664 and 1667. Hiroji Indulkar supervised the work." },
      { q: "Is Sindhudurg Fort a UNESCO World Heritage Site?", a: "Yes. It is one of 12 forts listed together in July 2025 as the Maratha Military Landscapes of India." },
    ],
    sources: [
      { label: "Sindhudurg Fort, Maharashtra Tourism", url: "https://maharashtratourism.gov.in/fort/sindhudurg/" },
      { label: "Maratha Military Landscapes of India, UNESCO", url: "https://whc.unesco.org/en/list/1739" },
      { label: "Sindhudurg Fort, Wikipedia", url: "https://en.wikipedia.org/wiki/Sindhudurg_Fort" },
    ],
  },
  {
    slug: "things-to-do-in-tarkarli",
    title: "Things to do in Tarkarli and Malvan",
    description: "What to do in Tarkarli and Malvan: the beach, scuba and snorkelling, Sindhudurg Fort, the Karli river, Devbag and Malvani food.",
    answer: "Walk Tarkarli beach at sunset, snorkel or scuba dive between October and May, take the boat to Sindhudurg Fort from Malvan, ride a boat on the Karli river to Devbag, and eat a Malvani fish meal. Two or three days are enough for all of it.",
    published: DATE, updated: DATE,
    sections: [
      { heading: "In the water", points: [
        "Scuba and snorkelling off Malvan. You do not need to be a certified diver for the introductory dives most operators sell. Ask about training, equipment and insurance first.",
        "Water sports around Devbag and the sandbank known as Tsunami Island.",
        "Swimming at Tarkarli beach in calm weather. Ask your host about currents that day.",
      ] },
      { heading: "On the river", body: ["The Karli river runs behind Tarkarli and meets the sea at Devbag. A boat ride goes past palms and villages to the meeting point, the sangam. It is a good choice on a day when the sea is rough."] },
      { heading: "On land", points: ["Sindhudurg Fort, by boat from Malvan jetty.", "Rock Garden in Malvan, a public garden on the rocky shore, for the sunset.", "Malvan market, for kokum, cashews and Malvani masala."] },
      { heading: "At the table", body: ["Malvani cooking is built on coconut, kokum and fish. Try a fish thali, kombdi vade (chicken curry with fried bread) and solkadhi, the pink drink of kokum and coconut milk that ends the meal."] },
      { heading: "A simple two-day plan", points: ["Day 1: arrive, rest, and walk the beach at sunset.", "Day 2: water sports early, lunch, then the river or Malvan market.", "Morning of day 3: Sindhudurg Fort before you leave."] },
    ],
    faqs: [
      { q: "What is Tarkarli famous for?", a: "A long, quiet beach, clear water for scuba and snorkelling, the Karli river backwater, nearby Sindhudurg Fort and Malvani seafood." },
      { q: "Can non-swimmers try scuba diving in Tarkarli?", a: "Many operators sell introductory dives with an instructor to people who cannot swim. Tell the operator before you pay, and follow their medical advice." },
      { q: "Is Tarkarli good for families with children?", a: "Yes. The beach, the river boat and the fort suit most ages. Keep children close to the shore, because the sea can have currents." },
    ],
    sources: [
      { label: "Tarkarli, Maharashtra Tourism", url: "https://maharashtratourism.gov.in/beach/tarkarli/" },
      { label: "Places to visit in Malvan, MakeMyTrip", url: "https://makemytrip.com/tripideas/places-to-visit-in-malvan" },
      { label: "Malvani cuisine, Wikipedia", url: "https://en.wikipedia.org/wiki/Malvani_cuisine" },
    ],
  },
];

export const guideBySlug = (slug: string) => guides.find((g) => g.slug === slug);
export const guidePath = (g: Pick<Guide, "slug">) => `/guides/${g.slug}`;
