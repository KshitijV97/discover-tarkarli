# User journeys

One diagram per journey, for what is built today. Each names the browser tests that cover it (`e2e/*.spec.ts`); cases are listed in [manual-test-plan.md](manual-test-plan.md). Rules are in [functional.md](functional.md).

## Guest: find a business and contact it

```mermaid
flowchart TD
  A[Open the site, in the phone's language if we have it] --> B[Browse stays, food, shops and experiences]
  B --> C[Open a listing page: one view is counted]
  B -->|button on a stay's card| D
  C --> D{How to reach them?}
  D -->|WhatsApp| E[Tap is counted, WhatsApp opens with a first message written]
  D -->|Call| F[Tap is counted, phone opens with the number filled in]
  D -->|Maps| G[Google Maps opens]
  D -->|Book online, Golden Tide only| H[Go to booking]
  E --> I[Guest and business arrange the rest directly]
  F --> I
```

Tests: TC-E2E-30, 31, 32, 58, 62.

## Guest: book a room

```mermaid
flowchart TD
  A[Choose dates: full nights are marked] --> B[Choose room types and guests]
  B --> C{Add meals?}
  C -->|Yes| D[Choose how many eat each meal]
  C -->|No| E[Enter name, mobile and email]
  D --> E
  E --> F{Room still free?}
  F -->|No, someone booked it first| B
  F -->|Yes| G{Online payment on?}
  G -->|No, as today| H[Booking confirmed, staff arrange the deposit]
  G -->|Yes| I[Room held for 15 minutes]
  I --> J{Deposit paid in time?}
  J -->|Yes| K[Booking confirmed]
  J -->|No| L[Hold expires, room is free again]
  L -->|Late payment, room still free| K
  L -->|Late payment, room taken| M[Staff are alerted and refund by hand]
  H --> N[Private booking page]
  K --> N
```

No account is needed. Payment steps in detail: [payments.md](payments.md#flow). Tests: TC-E2E-02, 10 to 15, 57, 59.

## Guest: after booking

```mermaid
flowchart TD
  A[Open the private booking link, or /account when signed in] --> B[See dates, rooms, meals and what is due]
  B --> C{Change meals?}
  C -->|Before that meal's cutoff| D[Save meals: the total and balance change]
  C -->|After the cutoff| E[That meal is locked: ask staff]
  B --> F{Change dates or cancel?}
  F --> G[Contact the property: staff do it in the admin]
  B --> H[Arrive, stay and pay the balance at the property]
```

Anyone with the link can open the booking, so guests should keep it private. Tests: TC-E2E-16, 17, 18, TC-UI-09.

## Business owner: get listed

```mermaid
sequenceDiagram
  actor O as Business owner
  participant S as Site
  actor P as Platform admin
  O->>S: Sign in with Google at /partners
  O->>S: Fill in the application, save and come back
  O->>S: Send application
  P->>S: Open Applications
  alt Something is missing
    P->>S: Ask for changes, with a note
    O->>S: Read the note, fix it, send again
    P->>S: Review again
  end
  alt Approved
    P->>S: Approve and publish
    S-->>O: Page is live, console is open
  else Declined
    P->>S: Decline, with a note
    S-->>O: Note shows on the application page
  end
```

Tests: TC-E2E-51, 52.

## Travel agent: ask for rates

```mermaid
flowchart TD
  A[Footer link or search] --> B["/travel-agents: rooms, public prices, how it works"]
  B --> C["/book: live availability"]
  B --> D[WhatsApp, call or email for the rate card]
  D --> E[Staff enter the booking and note the agent's code]
```

Test: TC-E2E-66.

## Partner owner: keep the listing current

```mermaid
flowchart TD
  A[Sign in: Google, fingerprint or authenticator code] --> B[Console: listed or hidden, views and taps in 30 days]
  B --> C[Edit listing: rates, text, contacts, map]
  B --> D[Photos: add, order, remove, choose the cover]
  C --> E[Public at once]
  D --> E
  B -->|Golden Tide owner only| F[Bookings and settings in the admin]
```

Tests: TC-E2E-40, 41, 54, 55, 62.

## Staff and Partner owners: first sign-in

```mermaid
flowchart TD
  A[Platform admin invites them from Team] --> B[They get a setup link: works once, for 24 hours]
  B --> C{Do they use Google with that email?}
  C -->|Yes| D[Sign in with Google]
  C -->|No| E[Scan the code with an authenticator app and finish setup]
  E --> F[Sign in with email and code]
  D --> G[Console]
  F --> G
  G --> H[Optional, Partner accounts: turn on fingerprint or face]
```

Tests: TC-E2E-40, 43 to 47, 49.

## Staff: a guest's stay

```mermaid
flowchart TD
  A[New booking: an alert once Telegram is set up, and in the bookings list] --> B{Status?}
  B -->|Pending: a hold| C[Record the deposit: it becomes confirmed]
  B -->|Confirmed| D[Arrange the deposit and record it]
  C --> E[Arrival day: Check in]
  D --> E
  E --> F[During the stay: change meals or check-out, add notes]
  F --> G[Record the balance]
  G --> H[Check out]
  D -->|Guest cancels| I[Cancel booking: rooms are free again]
  I --> J[Refund by hand, following the policy]
```

Status rules: [booking-rules.md](booking-rules.md#booking-status-lifecycle). Tests: TC-E2E-20 to 25.

## Property admin: prices and settings

```mermaid
flowchart LR
  A[Rooms, Menu or Settings] --> B[Change and save]
  B --> C[Checked by the server and written to the change history]
  C --> D[New bookings use it]
  C --> E[Existing bookings keep their prices]
```

Staff cannot open these pages. Tests: TC-E2E-26 to 29.

## Platform admin: run the platform

```mermaid
flowchart TD
  A[Console] --> B[Applications: approve, ask for changes, decline]
  A --> C[Partners: list or hide a business]
  A --> D[Team: invite and remove people]
  C --> E[Hidden: page and card disappear, nothing is deleted]
  D --> F[Removed: access ends on their next page load]
```

Tests: TC-E2E-34, 42, 49, 50, 51.
