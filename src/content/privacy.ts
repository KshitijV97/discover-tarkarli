import { CHAT_RETENTION_DAYS } from "@/lib/whatsapp/retention";
import { RAW_USAGE_MONTHS } from "@/lib/usage";

/**
 * Privacy policy, shown at /privacy and given to Google as the app's privacy link.
 * It must say what the code really does: change it in the same pull request as any
 * change to what is collected, who receives it, or how long it is kept.
 */
export const privacy = {
  path: "/privacy",
  title: "Privacy policy",
  updated: "24 December 2026",
  intro:
    "What Discover Tarkarli knows about you, why, and who sees it. The site is run by Kshitij Vengurlekar. We don't sell your details, and we don't use advertising or tracking cookies.",
  sections: [
    {
      title: "When you book a stay",
      body: "We ask for your name, mobile number and email. We keep them with your dates, rooms, number of guests, meals, payments and any notes staff add about your stay.",
      points: [
        "We use them to run your booking, contact you about it and keep accounts.",
        "The stay you book and its staff see them. Kitchen staff may see your name and meals.",
        "Your booking page opens for anyone who has its private link, so share it with care.",
        "Please have an adult make the booking. We don't ask for the names or ages of children.",
      ],
    },
    {
      title: "When you sign in with Google",
      body: "Google gives us your name, email address, profile photo link and an ID for your Google account. We never see your Google password, and we don't ask for your contacts, mail, calendar or files.",
      points: [
        "We use them only to sign you in, show your bookings, fill in the booking form for you and, if you run or work for a listed business, open its console.",
        "We store them in our database. We don't sell them, use them for advertising, or share them beyond the service companies named below.",
        "You can remove our access at any time in your Google Account, and ask us to delete what we hold.",
        "You can book without signing in.",
      ],
    },
    {
      title: "When you list a business",
      body: "We keep the details in your application and your listing, including the photos you add.",
      points: [
        "Your business name, description, area, address, phone numbers, rates and photos are public once the listing is live.",
        "The contact name in your application is not shown to the public.",
        "We remove hidden data from uploaded photos, such as where they were taken.",
        "If you sign in with an authenticator app or a passkey, we keep the keys that check it. We never receive your fingerprint or face.",
        "We keep a record of changes made in the console and admin, with the email of the person who made them.",
      ],
    },
    {
      title: "When you look at a business, message it or call it",
      body: "We count visits to a business's page and taps on its WhatsApp and call buttons, so it can see how many people it reaches.",
      points: [
        "To avoid counting the same person twice, we turn your internet address and browser type into a scrambled code that changes daily. We don't store the address or browser type with the count.",
        `We delete each single count after ${RAW_USAGE_MONTHS} months and keep only daily totals.`,
        "Once you tap a button, you are in WhatsApp or on the phone with the business. We don't see what you say, unless you write to Discover Tarkarli's own WhatsApp number.",
        "When you write to our own number, which also answers for Golden Tide Retreat, we save your messages, your WhatsApp name, your phone number if WhatsApp shows it to us, and the ID WhatsApp gives you. We and Golden Tide's staff use them only to answer you and help with your booking.",
        `We delete that chat ${CHAT_RETENTION_DAYS} days after your last message. You can ask us to delete it sooner.`,
      ],
    },
    {
      title: "Cookies",
      body: "We use only the cookies needed to sign you in and keep you signed in, for up to 30 days, and one that remembers your language if you change it, for up to a year. There are no advertising or analytics cookies.",
      points: [],
    },
    {
      title: "Companies that help us run the site",
      body: "They handle your details only as far as their service needs. Some keep data outside India.",
      points: [
        "Hosting, database and photo storage: Vercel and Supabase, and Google Cloud and Cloudflare as we move the site to Mumbai. Like any host, they may log internet addresses to keep the site running and safe.",
        "Sign-in: Google.",
        "Messages you send to our WhatsApp number: WhatsApp (Meta). Booking messages to guests and staff: WhatsApp, Telegram or an SMS service. Account emails: Resend.",
        "Online payments, where offered: Razorpay. Card and UPI details go to Razorpay, not to us.",
        "Some pictures load from Unsplash, which then sees your internet address.",
      ],
    },
    {
      title: "How long we keep it",
      body: "We keep booking and payment records for as long as we need them for your stay, our accounts, tax and any dispute. We keep accounts and listings until you ask us to delete them. Only chats on our WhatsApp number and single visit and tap counts are deleted automatically, so please ask for anything else.",
      points: [],
    },
    {
      title: "Your choices",
      body: "You can ask to see what we hold about you, correct it, or have it deleted. You can also withdraw a permission you gave us, or complain about how we handled your details. We may have to keep some records, such as those for tax, and we will tell you if so. We may ask a question or two to check it is you.",
      points: [],
    },
  ],
  contact: "Write to us, and a person will answer.",
  changes: "If we change this policy, we update this page and the date at the top.",
} as const;
