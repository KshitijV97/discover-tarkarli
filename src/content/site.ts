import { photo, unsplash } from "@/lib/images";

/**
 * Marketing content for the public site. `photo(slug)` is the owner's own
 * photography (uploaded with `npm run photos:upload`, see docs/design-system.md);
 * `unsplash(id)` is a stock placeholder (Unsplash licence) still waiting for a
 * real photo. Room photos live in the database (rooms.photos), not here.
 */
export const site = {
  tagline: "Pet-friendly beachfront homestay · Konkan coast",
  badges: ["Pet friendly", "Air-conditioned rooms", "Konkan kitchen"],
  hero: {
    eyebrow: "Six rooms. One shoreline.",
    title: "Wake up to the tide. Stay for the food.",
    subtitle:
      "A small, family-run retreat on the sand, with a coastal kitchen that cooks what the boats bring in. Breakfast is on us, every morning.",
    slides: [
      { src: photo("golden-hour-3"), alt: "Golden evening sky reflected on the wet sand at low tide" },
      { src: photo("sindhudurg-fort"), alt: "Sindhudurg Fort on the horizon at sunset, framed by palms" },
      { src: photo("sea-from-plot"), alt: "A fishing boat on the glittering sea, seen through the palms" },
      { src: photo("pink-hour"), alt: "A pink sunset sky over the beach, with people wading in the shallows" },
      { src: photo("beach-1"), alt: "Empty beach lined with palms under a bright blue sky" },
    ],
  },
  stats: [
    { value: 6, suffix: "", label: "rooms, never crowded" },
    { value: 30, suffix: "", label: "steps from bed to sea" },
    { value: 100, suffix: "%", label: "breakfasts included" },
    { value: 18, suffix: ":00", label: "meal changes until, day before" },
  ],
  experiences: [
    {
      title: "Sunset on the sand",
      body: "Barefoot walks at low tide while the sky turns gold over the Arabian Sea.",
      image: photo("golden-hour-4"),
      size: "wide",
    },
    {
      title: "Under the surface",
      body: "Snorkel and dive trips with local guides we trust.",
      image: unsplash("1544551763-46a013bb70d5"),
      size: "tall",
    },
    {
      title: "Sindhudurg Fort",
      body: "A short boat ride from Malvan jetty to Shivaji's 17th-century sea fort.",
      image: photo("sitting-on-boat"),
      size: "normal",
    },
    {
      title: "Evenings by the water",
      body: "Lanterns, sea breeze and the day's catch on the grill.",
      image: photo("snacks-during-sunset"),
      size: "normal",
    },
  ],
  kitchen: {
    title: "A kitchen that follows the tide",
    body:
      "Kokum, coconut, and whatever the boats brought in this morning. Lunch and dinner are optional add-ons you can change until 6pm the day before, so we cook fresh and waste nothing.",
    images: [
      { src: photo("fish-on-chul"), alt: "Masala-coated fish frying on a griddle over a wood-fired chul" },
      { src: photo("veg-thali"), alt: "Home-style veg thali with dal, curry, chapati and rice" },
      { src: photo("mutton-with-pav"), alt: "Malvani mutton with pav and gravy" },
    ],
  },
  gallery: [
    photo("path-to-beach"),
    photo("sea-view-from-window"),
    photo("view-of-sea-through-trees"),
    photo("shell-in-hand"),
    photo("log-on-beach"),
    photo("sitting-in-boat-on-beach"),
    photo("kids-on-golden-hour"),
    photo("main-entrance-of-house"),
    photo("akash-kandil"),
    photo("mango-in-hand"),
    photo("sand-with-shell"),
    photo("beach-reflection"),
  ],
  howItWorks: [
    { title: "Pick your dates", body: "See live availability for every room. Sold-out nights are marked." },
    { title: "Plan your meals", body: "Breakfast is included. Add lunch or dinner per day, for as many guests as you like." },
    { title: "Pay a small deposit", body: "Secure your room online. The balance is settled at the property." },
  ],
  bookingBanner: photo("golden-hour-1"),
  // The rules on extra charges are in `policies.pets` below.
  pets: {
    eyebrow: "Pet friendly",
    title: "Bring your pet. They're family here too.",
    body: "Walks on the sand, a quiet room, and a bowl of water waiting. Tell us when you book so we can get everything ready.",
    image: { src: photo("daisy-dog"), alt: "A golden retriever sitting in the shade of the palms at the homestay" },
    points: [
      "Pets welcome in every room",
      "Sand, sea and garden walks, right outside",
      "Tell us in advance and we'll set up a bed and bowl",
    ],
  },
  // Booking policies, set by the owner on 2026-12-22. Shown at /stays/golden-tide-retreat/policies.
  policies: {
    path: "/stays/golden-tide-retreat/policies",
    title: "Cancellation and pet policy",
    intro: "What happens to your deposit if plans change, and what we ask of guests who bring a pet.",
    cancellation: {
      title: "Cancellation and refunds",
      body: "Your refund depends on how many days before your check-in date you cancel.",
      tiers: [
        { when: "7 days or more before check-in", refund: "Full refund of your deposit" },
        { when: "3 to 6 days before check-in", refund: "50% of your deposit" },
        { when: "Less than 3 days before check-in, or no-show", refund: "No refund" },
      ],
      how: "To cancel, call or email us with your booking reference.",
    },
    pets: {
      title: "Pets",
      body: "Pets are welcome in every room. Please tell us in advance that you're bringing one.",
      charges: "If your pet makes anything dirty or breaks anything, we may charge you extra for it.",
    },
  },
  // Local dishes are cooked to order. Names are the Konkan names; descriptions are marketing copy.
  localFood: {
    eyebrow: "Local food",
    title: "Konkan dishes, cooked to order",
    body: "Recipes from the village kitchens along this coast: festival sweets, everyday breakfasts and the Sunday curries. Ask for any of them when you book, and we'll cook them fresh.",
    solkadhi: {
      name: "Solkadhi",
      body: "Kokum and coconut milk with garlic and cumin. Pale pink, tangy, and the perfect end to a spicy meal.",
    },
    dishes: [
      { name: "Modak", course: "Sweets", veg: true, body: "Steamed rice-flour dumplings filled with fresh coconut and jaggery. The Ganesh Chaturthi favourite, made on request." },
      { name: "Ghavne", course: "Breakfast", veg: true, body: "Soft rice-flour crepes, lightly sweet with coconut and jaggery, served warm with ghee." },
      { name: "Shirwale", course: "Breakfast", veg: true, body: "Fine steamed rice-flour strands served with sweet coconut milk and a little ghee." },
      { name: "Patholi", course: "Sweets", veg: true, body: "Rice-flour parcels of jaggery and coconut, steamed in turmeric leaves. Fragrant and sweet." },
      { name: "Kombdi Vade", course: "Mains", veg: false, body: "Malvani chicken curry with crisp lentil-and-rice vade. A Konkan Sunday classic." },
      { name: "Surmai Curry", course: "Mains", veg: false, body: "Seer fish in a tangy Malvani coconut curry, made with the day's catch when it's available." },
    ],
  },
} as const;
