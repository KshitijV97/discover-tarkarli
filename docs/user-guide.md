# User guide

How to do everyday tasks on discovertarkarli.com. Find your role, then the task. Names in **bold** are what you see on the screen.

- [Everyone: signing in](#everyone-signing-in)
- [Staff at Golden Tide Retreat](#staff-at-golden-tide-retreat)
- [Property admin](#property-admin)
- [Partner owners](#partner-owners)
- [Platform admins](#platform-admins)

## Everyone: signing in

**The first time.** You get a setup link from the platform team. It works once, for 24 hours. Keep it to yourself: anyone with the link can set up your account.
- If the invited email is a Google account, you can skip the link and use **Partner sign-in with Google** on the sign-in page. Until Google sign-in is open to everyone, this works only for named test users.
- Otherwise open the link, install an authenticator app (Google Authenticator, Microsoft Authenticator or similar), scan the code, type the 6 digits and press **Finish setup**.

**After that.** Go to [discovertarkarli.com/signin](https://discovertarkarli.com/signin) and look under **Partner and staff sign-in**. Enter your email and the newest code, then press **Sign in with code**.

**Faster sign-in (Partner accounts).** On your account page open **Fingerprint or face sign-in** and press **Use fingerprint or face on this device**. Do it once on each phone or laptop. Use Safari or Chrome, not a browser inside another app.

| Problem | What to do |
|---|---|
| Your code is refused | Wait for the next code: each works once. Check that your phone sets its time automatically |
| Too many wrong codes | Wait 15 minutes, or use your fingerprint |
| Lost or new phone | Ask a platform admin to invite you again. The new link replaces the old authenticator |
| "That page is for staff only." | Your account has no access to that page. Ask a platform admin |

## Staff at Golden Tide Retreat
Open **Bookings and settings** from the console, or go to `/admin`.

**See who is coming.** **Overview** shows arrivals today, guests in house, arrivals in the next 7 days and pending holds. **Bookings** lists stays; choose **From** and **To**, then **Show**. Open a booking by its reference.

**Check in and check out.** Open the booking and press **Check in** or **Check out**. Check-in opens on the arrival date. A **pending** booking is only a hold: record the deposit first.

**Record money.** Under **Payments**, enter the amount, choose how it was paid, add a note such as the UPI reference, and press **Record payment**. You cannot record more than is due.

**Change dates, rooms or guests.** Press **Change dates or rooms…**, make the change and **Save changes**. Rooms already booked keep their price; added rooms use today's price. Once the guest has arrived, only check-out can move.

**Change meals.** Edit them under **Meals** and press **Save meals**. You can do this after the guest's own cutoff.

**Cancel.** Press **Cancel booking…**, then **Yes, cancel it**. This cannot be undone. The rooms are free again at once. Work out the refund from the [cancellation policy](booking-rules.md#cancellation-and-refunds) and pay it by hand; the site does not send refunds.

**Leave a note for colleagues.** Use **Staff notes**. Guests never see them.

**Check messages.** **Messages** shows everything the site tried to send. **Not sent** usually means that channel is not set up. Press **Resend** to try again. Guests get no automatic message until SMS is set up, so contact them yourself.

**A booking made by phone.** Make it at `/book` like a guest. If your own name and email are already filled in, replace them with the guest's. This takes the room out of sale.

## Property admin
You can do everything staff can, and also:

| Task | Where | Good to know |
|---|---|---|
| Change a room's price, photos or details | **Rooms** | New bookings only. Untick **Bookable (shown on the site)** to hide a room |
| Sell rooms of one kind together | **Rooms** → **Room type** | Use exactly the same type, price and maximum guests on each |
| Edit dishes | **Menu** | Lunch and dinner prices are in **Settings**, not here |
| Change the deposit, meal prices, cutoff, GST or booking rules | **Settings** | GST is added only when the registration is **Registered (regular)** and the GSTIN is saved under **Property** |
| Choose who gets which message, and its wording | **Settings** → Notifications | Staff alerts go by Telegram ([set-up](notifications.md#telegram-recommended-for-staff--free-instant)) |
| See who changed what | **Settings** → **Recent changes**, or **History** on a booking | |

What each setting means: [configuration.md](configuration.md#settings-settings-table).

## Partner owners

**Get listed.** Open [discovertarkarli.com/partners](https://discovertarkarli.com/partners), sign in and fill in the form, which takes about ten minutes. **Save for later** keeps a draft; **Send application** sends it to us. Come back to the same page to see the answer. If we ask for changes, the note is at the top of the form.

**Your console** (`/console`) shows whether you are listed, and your page views, and WhatsApp and call taps, in the last 30 days. A call tap means someone pressed **Call**, not that they went on to ring you.

**See what your listing brings.** Press **Activity** for page views, WhatsApp taps and call taps over 7, 30 or 90 days, next to the period before. Hover over or touch a day to see its number, or open **Every day as a table**. A tap does not show whether the person wrote or booked. Staff can open this page too.

**Edit your listing.** Press **Edit listing**, change your rates, text, contacts or map link, and press **Save changes**. Guests see it at once. Leave the price empty to show "Ask for rates". To change the business name or kind, ask us.

**Photos.** Press **Photos**, then **Add photos**. You can have 12, as JPEG, PNG or WebP. Use **Make cover**, **Move up** and **Move down** to order them. **Remove** cannot be undone. Only add photos you took or may use.

## Platform admins

**Review an application.** Open **Applications**. Check the details, and use **Message them on WhatsApp** to ask questions. Then choose:
- **Approve and publish**: the page goes live at once and the applicant becomes its owner.
- **Ask for changes** or **Decline**: write a note first; the applicant sees it.

If email is not set up, tell them yourself.

**Hide or list a business.** Open **Partners** and press **Hide from the site** or **List on the site**. Nothing is deleted. Hiding Golden Tide Retreat does not stop online booking at `/book`: to stop that, make its rooms not bookable under **Rooms**.

**Give someone access.** Open **Team**, enter their email, choose what they can do and press **Create invite**. To send it on WhatsApp, type their number as well and press **Send on WhatsApp**: their chat opens with the message ready, and you press send. You can also use **Copy message**. The link is private and shown only once. When email is set up, they get it by email too; the page says whether it is.

**Take access away.** On **Team**, press **Remove** next to the role. It ends on their next page load. Access set in the hosting settings must be changed there.

If something is broken, see the [runbook](runbook.md).
