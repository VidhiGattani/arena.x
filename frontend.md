# frontend.md

## Pages
| Route | Purpose |
|---|---|
| / and /matches/[id] | Match list and details |
| /matches/[id]/seats | 2D map, filters, seat view, hold |
| /checkout/[holdId] | Countdown, price breakdown, payment |
| /tickets and /tickets/[id] | Bookings and QR |
| /scan | Gate staff scanner |

## Seat map
SVG section overview, then canvas for seats in one section. Never render tens of thousands
of DOM nodes. Show state by shape or pattern as well as colour.

## Seat view
React Three Fiber, loaded only when opened. Camera at seat position plus seated eye height,
looking at the pitch; drag to look around. Use instanced meshes and a compressed model.
Always show "Simulated view". Offer a 2D fallback if WebGL is unavailable.

## Filters
Price, distance, viewing angle, covered, accessible. Filter section data on the client;
keep the choices in the URL.

## State
TanStack Query for server data, polling availability only while the map is visible.
Timer counts down from the server's expiresAt, not a local 10-minute guess.

## States to design
Seat just taken, hold expired, payment pending, payment failed, refunded.

## Accessibility and mobile
Mobile first, keyboard-usable seat list as an alternative to the map, clear focus styles.

## Implemented first slice

The match schedule, match details, and section seat browser read the catalog API.
Seat filters persist in the URL. The keyboard-accessible seat list shows up to
200 options per page. Selecting a seat displays its price and attributes.
The SVG overview uses schematic section ordering. The canvas seat map plots catalog x/z positions. Opening a preview lazy-loads a shared illustrative stadium scene and places the camera 1.15 metres above the selected seat, aimed at the pitch. A 2D sightline is available with or without WebGL. The sample at `/stadium` uses generated seats independently of the match catalog. Venue-specific geometry is pending. Match checkout, the ticket wallet and staff scanner use the V1 booking API.

Run `pnpm build` before `pnpm test:e2e`. Install Playwright Chromium or set
`PLAYWRIGHT_CHANNEL=chrome` to use installed Google Chrome.

The sample opens in a whole-stadium orbit view. Drag to rotate and use the wheel or pinch to change distance. Click a stand to approach its rows, then click a chair to fly to its seated eye position. The Whole stadium control returns to the overview. Changing seats moves the
camera to the new eye position. Reduced-motion preferences skip the approach.
Drag or use the arrow keys to look around, adjust zoom, or reset toward the
pitch. The procedural stands, chairs, roof and fielders illustrate scale.

The sample bowl uses one seat inventory for the 3D chairs, section map and
keyboard picker. Click a chair from the seat view or use **Pick a seat in 3D**
for a closer, stand-facing angle. In match previews, only chairs returned for
the selected section and active filters can be picked.

Hovering over a 3D stand highlights it and shows its name. Hovering over a chair
shows the row, seat number and price before selection. Match previews read
integer paise from the catalog. The sample ground labels its illustrative prices.

V2 wallet QR signatures bind the ticket ID and a 30-second time slot. The open
wallet refreshes the code every 15 seconds. Gate validation accepts the current
or previous slot and atomically consumes the ticket once. Reopen the wallet to
replace a static V1 code.

The stadium preview uses a textured turf and pitch, architectural facade,
boundary boards and directional shadows. The optional delivery replay animates
a short bowling sequence in the live 3D world. Graphics use illustrative venue
geometry. Rendering idles between interactions and replays.

The stadium explorer prioritizes the interactive viewer. The stand menu is
available throughout, and row and seat menus appear after a stand is selected.
The seat menu lists one row at a time. The separate 2D map opens on demand.

Match booking starts in the stadium viewer. Choosing a stand loads its priced
catalog seats. Clicking an available rendered chair selects or removes it from
the summary, and checkout requests the existing server hold before navigating.
The sidebar also exposes a keyboard-friendly seat list, 2D map and filters.

Checkout groups the held seat labels, countdown and server-calculated total in
one summary. A full-width Pay button runs the demo payment, and the
release action is secondary. The countdown is restored from the server on reload.

After the signed payment event is confirmed, checkout displays the order's seats, gates and
rotating QR images in place. The same URL restores these details after a reload
using the confirmed order, independently of the expired or released hold.

The booking page polls a single availability snapshot with counts for all stands.
Counts reflect the stand's inventory regardless of filters. The viewer opens with
the stadium's natural stand colors and illustrative seating throughout. Hover
details identify real match inventory. Clicking an available chair selects it
and flies to its sightline. Use **Back to seats** to return to the rows or
**Whole stadium** to orbit. The optional **Seat colors** setting colors available
chairs green, selected chairs gold, and held or sold chairs gray.

In the natural stadium view, a small green marker identifies a bookable chair.
Unavailable catalog chairs are gray and still open a seat-level preview.
The booking summary excludes those chairs. The keyboard seat list also offers
preview-only entries for unavailable chairs.

**Back to seats** exits a match seat preview and returns to the same stand.
The selection, filters and checkout summary stay in place.

My tickets displays active waitlist offers above admission tickets. The
countdown uses server time and disables claiming at expiry. Refund cards
distinguish queued requests, provider processing, and completed refunds.
Each ticket opens step-free or standard directions in one click.

On narrow screens, match booking opens in **Quick pick** with the 2D map and
seat list. **Explore in 3D** loads the stadium on demand. Both modes share the
same selection. **Best available seats** searches all listed stands for up to
six consecutive seats in one row, respects seat filters and the group budget,
and ranks by distance and viewing angle. Consecutive seats separated by more
than two metres are excluded to avoid grouping across an aisle. When a seat
becomes unavailable, the summary keeps the other seats and suggests nearby
replacements in the same stand. The server verifies every hold at checkout.
