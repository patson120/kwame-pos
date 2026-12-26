# Cashier guide — KWAMÉ POS Super-App

| Meta-information | Value |
| :--- | :--- |
| **Document** | Usage guide for the **cashier**, from sign-in to till closing |
| **Version** | 1.0 — Version 1 of the specification |
| **Languages** | This guide exists in two **structurally identical** versions: [French](GUIDE_CAISSIER_FR.md) and [English](GUIDE_CAISSIER_EN.md) |
| **Screens covered** | **22** pages served by `src/app/**/page.tsx` |
| **Label source** | `locales/en.json` (English interface) — the cited labels are **copied**, never translated by hand |

> **Read it once, then put it aside.** This guide describes the **behaviour
> actually delivered**, not a wished-for behaviour: every screen, button and
> threshold mentioned here exists in the application code. Features outside
> Version 1 scope are listed in section 18.

---

## 1. In 10 seconds: the terminal preset

At first start-up, only one setting matters: the **opening float**. Everything
else follows.

1. **Open** the application: the home page `/` is displayed.
2. **Sign in** with your **PIN code** (section 2).
3. **Open your till** with the amount of cash actually present in the drawer
   (section 4). Without an open till, **no sale** can be recorded.
4. **Sell**: tap a product or scan its barcode (section 5).
5. **Check out**: choose the payment method, compose the amount, validate
   (section 9).
6. **Close your till** at the end of the shift, blind (section 16).

> **The 10 seconds are not a countdown**: it is the number of gestures to know
> before the first checkout. The 30-second-per-sale threshold is a
> **performance target** (`AC-01`), measured server-side in
> `docs/PERFORMANCE.md`.

---

## 2. Sign in with your PIN code

**Screen**: `/login`.

| Gesture | Displayed label | i18n key |
| :--- | :--- | :--- |
| Choose the PIN mode | "Cashier sign-in" | `auth.title` |
| Choose the administrator mode | "Administrator sign-in" | `auth.adminTitle` |
| Enter the code | Touch pad of 4 to 6 digits | `auth.pinPad` |
| Confirm | "Confirm the PIN code" | `auth.signInWithPin` |

- The touch pad is **fully clickable**: every digit is a 48 px target, usable
  with one hand, with no virtual keyboard.
- A valid PIN contains **4 to 6 digits**. The hint under the pad reads "Enter
  your PIN code (4 to 6 digits)" (`auth.pinHintRange`).
- The **administrator mode** ("Administrator sign-in") requires an **email
  address** (`auth.email`) and a **password** (`auth.password`, 8 characters
  minimum, `auth.passwordHint`).
- On failure, the message is explicit: "Incorrect PIN code"
  (`auth.invalidPin`), "Incorrect credentials" (`auth.invalidCredentials`),
  "Account locked, please contact the administrator" (`auth.accountLocked`).
- After **several attempts**, the screen displays "Too many attempts. Try
  again in {seconds} seconds." (`auth.tooManyAttempts`): wait for the
  countdown to end.

---

## 3. Switch cashier

**Screen**: `/switch-cashier`.

- The "Switch cashier" button (`shell.switchCashier`) is present in the
  session panel, at the top of the interface.
- The incoming cashier enters **their own** PIN code; the screen title is
  "Switch cashier" (`auth.switchCashierTitle`) and the explanation is "Enter
  the new cashier's PIN code. The cash shift stays open."
  (`auth.switchCashierHint`).
- Validation is done with "Resume checkout" (`auth.switchCashierSubmit`).
- **The till is not closed** when the cashier changes: the drawer, the opening
  float and the sales already recorded stay attached to the shift.

---

## 4. Open your till (opening float)

**Screen**: `/pos/shift`.

### 4.1 The opening

| Field | Displayed label | i18n key |
| :--- | :--- | :--- |
| Title | "Till opening" | `pos.shift.opening.title` |
| Amount | "Opening float" | `pos.shift.opening.amount` |
| Action | "Open the till" | `pos.shift.opening.submit` |

- The **opening float** is the amount of cash present in the drawer when the
  shift starts: it is the **reference** used when the shift is closed.
- The amount is composed with the **touch keypad** (`pos.shift.keypad`) and
  the **quick denominations** (`pos.shift.quick`).
- The state of the till is displayed permanently: "Till open"
  (`pos.shift.state.open`), "No till open" (`pos.shift.state.none`) and the
  warning "No sale can be recorded until a till is open."
  (`pos.shift.state.warning`).

### 4.2 Cash movements

The same screen carries the **cash in and cash out** movements ("Cash
movements", `pos.shift.movement.title`):

| Action | Displayed label | i18n key |
| :--- | :--- | :--- |
| Deposit | "Pay-In (deposit)" | `pos.shift.movement.payIn` |
| Withdrawal | "Pay-Out (withdrawal)" | `pos.shift.movement.payOut` |
| Reason | "Reason" | `pos.shift.movement.reason` |
| Validation | "Record the movement" | `pos.shift.movement.submit` |

The **reason is mandatory** ("Mandatory: meals, transport, ice…",
`pos.shift.movement.reasonHint`). Quick reasons are proposed: "Meals",
"Transport", "Ice", "Top-up of the float", "Change given"
(`pos.shift.movement.quickReasons.*`).

### 4.3 The closing

See section 16.

### 4.4 Choosing your till (workstation)

**Screen**: `/pos/shift` · application header.

| Element | Displayed label | i18n key |
| :--- | :--- | :--- |
| Selector | "Cash register (workstation)" | `pos.shift.opening.register` |
| Empty option | "— Choose a register —" | `pos.shift.opening.registerPlaceholder` |
| Current till (header) | "Register: {name}" | `common.currentRegister` |

- The **cash register** is the **workstation**: a counter, a phone. The
  selector proposes **every active** register of the shop; a **deactivated**
  register never appears in it.
- As long as no register is chosen, the "Open the till" action
  (`pos.shift.opening.submit`) stays **disabled**: the system never chooses on
  the cashier's behalf.
- The **current till** — the one the cashier is ringing up on — is displayed
  **permanently** in the application header (`common.currentRegister`), on
  **every** screen. As long as the cashier has no open shift, the badge is
  not displayed.
- A cashier rings up on **one** workstation at a time: "You already have an
  open shift: close it before opening another one."
  (`pos.shift.errors.cashier-shift-already-open`). To change register, the
  current shift is **closed**, then another one is opened.
- A **deactivated** register cannot be opened: "This cash register is
  disabled: open an active one." (`pos.shift.errors.register-disabled`). The
  refusal is **server-side**: it does not depend on any interface state.
- The **last choice** is **memorised** on the workstation: it **pre-selects**
  the selector on the next opening screen. It is a **convenience** — it
  **never** constrains the opening: another register stays openable.
- A drawer left open by **another** cashier is announced: "Drawer pending
  closure: this register's shift was opened by {name}. Close it to reconcile
  the cash drawer." (`pos.shift.state.pendingClose`) — the blind close is then
  **proposed**, and not refused (section 16).

---

## 5. Finding a product: grid, search, scan

**Screen**: `/pos`.

### 5.1 The product grid

- The grid is titled "Product grid" (`pos.grid.label`) and its counter shows
  "{count} products" (`pos.grid.count`).
- A product without a match shows "No product matches this search."
  (`pos.grid.empty`).
- Every tile carries its **stock state**: "In stock" (`pos.stock.inStock`),
  "Low stock" (`pos.stock.lowStock`), "Out of stock" (`pos.stock.outOfStock`).

### 5.2 The category filter

- The filter is labelled "Filter by category" (`pos.categories.label`) and its
  first entry is "All categories" (`pos.categories.all`).

### 5.3 The search

| Element | Displayed label | i18n key |
| :--- | :--- | :--- |
| Field | "Search for a product" | `pos.search.label` |
| Hint | "Search by the beginning of the name or by barcode." | `pos.search.hint` |
| Clear | "Clear the search" | `pos.search.clear` |

The search accepts **the beginning of the name** or **the barcode**. The
application states which match mode was used: "Whole catalogue", "Barcode
recognised", "Match on the beginning of the name", "Match on the name or the
barcode" (`pos.matchModes.*`).

### 5.4 The scan

| Element | Displayed label | i18n key |
| :--- | :--- | :--- |
| Start | "Scan" | `pos.scan.start` |
| Stop | "Stop the scanner" | `pos.scan.stop` |
| Manual entry | "Enter the barcode" | `pos.scan.manualLabel` |
| Validate the entry | "Validate the code" | `pos.scan.manualSubmit` |

- **The camera only starts on request**: "The camera only starts when you ask
  for it." (`pos.scan.cameraHint`).
- If the camera is denied or unavailable, **manual entry remains available**:
  "Camera access denied: manual entry is still available."
  (`pos.scan.cameraDenied`), "No camera on this terminal: manual entry is
  still available." (`pos.scan.cameraUnavailable`).
- A **USB barcode reader** works without activation: "The USB scanner works
  without activation: simply scan the code." (`pos.scan.dongleHint`).
- An unknown code shows "Unknown barcode: no product matches."
  (`pos.scan.unknownCode`); a badly entered code shows "Invalid barcode."
  (`pos.scan.invalidCode`).
- After a successful scan, a "Scanned product" confirmation
  (`pos.scan.resultTitle`) is displayed.

---

## 6. The cart

**Screen**: `/pos` — "Cart" panel (`pos.cart.label`).

### 6.1 Adding a line

- Tap a tile in the grid: the line is added **immediately**, with a sound and
  a vibration.
- The quantity is adjusted with "Increase the quantity"
  (`pos.cart.quantityIncrease`) and "Decrease the quantity"
  (`pos.cart.quantityDecrease`).
- **Decimal quantities** are accepted (for example 1.5 kg): the field is
  labelled "Quantity" (`pos.cart.quantity`), and the sales unit is recalled
  by "Sales unit: {unit}" (`pos.cart.quantityUnit`).
- A line is removed with "Remove the line from the cart" (`pos.cart.remove`).
  On a narrow screen the cart opens as a **bottom sheet**: you never leave the
  checkout screen.

### 6.2 The line discount

1. Open the line details.
2. Choose "Discount type" (`cart.discountMode`), then "Discount in %"
   (`cart.discountPercent`) or "Discount in FCFA" (`cart.discountAmount`).
3. Enter the value in "Discount value" (`cart.discountValue`).
4. Validate with "Apply the discount" (`cart.applyDiscount`).

Two shortcuts exist: "Discount −5 %" (`pos.cart.quickDiscountFive`) and
"Discount −10 %" (`pos.cart.quickDiscountTen`).

The **line modal** — its validation, its rejections and what it confirms — is
described in § 6.6 "Editing a line".

### 6.3 The line note

The "Note" field (`pos.cart.note`) is for writing free information on the
line — delivery, preference, embargo. The hint reads "Free note: delivery,
preference, embargo…" (`pos.cart.noteHint`).

Entering the note in the **line modal** is described in § 6.6 "Editing a
line".

### 6.4 The ticket discount

The "Ticket discount" button (`pos.cart.ticketDiscount.button`) opens the
**global** ticket discount. It applies **after** the line discounts and it is
**capped at the ticket total**. The limit is announced in the dialog:
"Without a manager validation, the discount is limited to 10% of the total."
(`pos.cart.ticketDiscount.limitHint`).

### 6.5 The wholesale price

When the quantity reaches the configured wholesale threshold, the price
switches automatically and a badge appears: "Wholesale price applied —
{price}" (`pos.wholesale.badge`). The retail price stays displayed for
information: "Retail price: {price}" (`pos.wholesale.detailPrice`).

The **return to the retail price** is a sensitive action: it requires the
manager PIN validation (section 8). Once validated, the screen shows "Retail
price applied (authorized) — {price}" (`pos.wholesale.detailPriceBadge`).

### 6.6 Editing a line

Tap a cart line to open its **modal**: quantity, discount, note. It is the
most frequent gesture after the scan — the modal is **centred on screen**,
with a **dimmed overlay** behind it, and it stays **bounded** in the window:
when the content is taller than the screen (a small phone in the shop), it
is the **content** that scrolls, never the modal off-screen.

#### 6.6.1 Opening and closing the modal

- Tapping the line opens its modal; the line then carries
  `aria-haspopup="dialog"`, and the line's delete button stays within reach.
- The modal is **centred** in the window, above a **dimmed overlay**: it no
  longer shifts away from the line, and it stays readable even when the cart
  is long.
- The modal is **modal**: the background is **inert** — it can no longer be
  reached with the mouse or the keyboard while the modal is open, and the
  page background no longer scrolls. The manager PIN dialog, on the other
  hand, sits **above** the modal: it never covers it.
- To close it: the "Close" button (`pos.cart.closePopover`), the `Esc` key,
  or a click **on the overlay**. A click **inside** the modal does not
  close it.
- The focus **enters** the modal (quantity field), stays **trapped** there
  (the `Tab` key loops inside the modal, never reaching the background),
  and **returns** to the line on close.

#### 6.6.2 The quantity

- The "Quantity" field (`pos.cart.quantity`) accepts decimals.
- The step of the "Decrease the quantity" (`pos.cart.quantityDecrease`) and
  "Increase the quantity" (`pos.cart.quantityIncrease`) buttons **follows the
  selling unit**: 0.1 for an item sold by weight or by litre, 1 for an item
  sold by the unit. The hint says so: "Selling unit: {unit} — step of {step}
  {unit}." (`pos.cart.linePopover.quantityHint`).
- On the keyboard: `+` and `−` adjust the quantity, `Enter` validates the
  entry.
- An unreadable entry is **rejected** and reported in the field: "Rejected
  quantity: enter a number greater than zero."
  (`pos.cart.linePopover.errors.invalidQuantity`).

#### 6.6.3 The line discount (FCFA or %)

1. Choose the mode: "Discount in %" (`pos.cart.discountPercent`) or
   "Discount in FCFA" (`pos.cart.discountAmount`).
2. Enter the value in "Discount value" (`pos.cart.discountValue`).
3. "Apply" (`pos.cart.linePopover.apply`) is the **single primary action**
   of the modal: the other buttons are helpers or shortcuts.
4. Two shortcuts are offered: "Discount −5 %" (`pos.cart.quickDiscountFive`)
   and "Discount −10 %" (`pos.cart.quickDiscountTen`).

The entry is **checked on the spot**, before it is applied — the rejection is
**local** and **attached to the field**:

- empty entry: "Rejected: enter a discount."
  (`pos.cart.linePopover.errors.empty`);
- unreadable entry: "Rejected: enter a number, a decimal comma is accepted."
  (`pos.cart.linePopover.errors.invalidFormat`);
- two decimal separators: "Rejected: only one decimal separator is accepted."
  (`pos.cart.linePopover.errors.multipleSeparators`);
- percentage outside 0–100: "Rejected: the percentage must be between 0 and
  100." (`pos.cart.linePopover.errors.percentOutOfRange`);
- amount in FCFA above the line total: "Rejected: the discount cannot exceed
  the line total ({amount})." (`pos.cart.linePopover.errors.exceedsLine`).

A discount rejected **on the spot** leaves the entry **in place**: just
correct it and apply again.

#### 6.6.4 The note

The "Note" field (`pos.cart.note`) is for writing free information on the
line — delivery, preference, embargo. The hint reads "Free note: delivery,
preference, embargo…" (`pos.cart.noteHint`). The note is **validated when
the field is left**: it is never truncated at the first space.

#### 6.6.5 What the modal confirms

An "Applied state" block (`pos.cart.linePopover.appliedTitle`) states what
is **actually in force** — not what is being typed:

- "Applied quantity: {quantity} {unit}"
  (`pos.cart.linePopover.appliedQuantity`);
- "Applied discount: {discount}" (`pos.cart.linePopover.appliedDiscount`),
  with the **effective** discount and its mode: "none"
  (`pos.cart.linePopover.discountNone`), "−{percent}% ({amount})"
  (`pos.cart.linePopover.discountPercentValue`) or "−{amount}"
  (`pos.cart.linePopover.discountAmountValue`).

The "Line total" (`pos.cart.linePopover.totalTitle`) is the total **after**
discount; the total **before** discount is only shown when it differs:
"Total before discount: {amount}"
(`pos.cart.linePopover.totalBeforeDiscount`).

#### 6.6.6 The wholesale price and the derogation

In the modal of a line at the **wholesale price**, the badge "Wholesale price
applied — {price}" (`pos.wholesale.badge`) and the retail price
(`pos.wholesale.detailPrice`) stay visible, and a button allows **returning
to the retail price** (`pos.cart.detailPriceButton`): it is a sensitive
action, it requires the manager PIN (section 8) and its refusal stays
displayed.

Once the derogation is granted, the modal shows "Retail price applied
(authorized) — {price}" (`pos.wholesale.detailPriceBadge`) and "Retail price
authorized by {manager}" (`pos.wholesale.detailPriceAuthorized`).

If the **quantity** changes, the authorization no longer **holds**: the line
goes back to the automatic wholesale price and the modal says so
(`pos.wholesale.detailPriceInvalidated`).

#### 6.6.7 A discount above 10% and the manager PIN

The **10%** limit (`RG-009`) is not decided by the modal: a 15% discount is
entered normally, then **refused by the cart**, which asks for the **manager
PIN** validation (section 8). The refusal stays **displayed** in the modal —
it is never silent — and the entry is **kept**.

A discount can neither make the **line total negative**: the discount is
capped at the line total, whichever way it is applied (modal, gesture,
resumed ticket).

#### 6.6.8 The swipe gesture and its keyboard equivalent

The **swipe** on a line is an **alternative** path — never the only one:

- **swipe right** → **quick discount**: −5% on the first gesture, −10% on the
  second (the action is announced as "Discount",
  `pos.swipe.discountAction`);
- **swipe left** → **delete** the line ("Delete", `pos.swipe.deleteAction`);
- a **vertical** gesture is never a gesture: it scrolls the list.

The **keyboard** equivalent of each gesture is always available in the modal:
the "Decrease the quantity" / "Increase the quantity" buttons
(`pos.cart.quantityDecrease`, `pos.cart.quantityIncrease`) and the quick
discount buttons "Discount −5 %" / "Discount −10 %"
(`pos.cart.quickDiscountFive`, `pos.cart.quickDiscountTen`). Deletion has its
own button on the line. Gestures can be **disabled** from the cart panel
(`pos.cart.gesturesToggle`).

The modal's shortcuts are recalled at the bottom of the screen: "Shortcuts: +
and − for the quantity, Enter to apply, Esc to close."
(`pos.cart.linePopover.shortcuts`).

---

## 7. Suspending and resuming a ticket

### 7.1 Suspending

1. Button "Suspend" (`pos.tickets.suspend.button`).
2. The title is "Suspend the ticket" (`pos.tickets.suspend.title`) and the
   **name is mandatory**: "Two characters at least, for example “Customer
   Marie”." (`pos.tickets.suspend.nameHint`).
3. Validate with "Suspend the ticket" (`pos.tickets.suspend.submit`).

The suspended ticket **keeps its items, its discounts and its customer**: "The
suspended ticket keeps its items, its discounts and its customer."
(`pos.tickets.suspend.hint`). The operation is written to the audit log.

### 7.2 Resuming, merging, deleting

The "Tickets ({count})" button (`pos.tickets.panel.button`) opens the list of
pending tickets. On each ticket:

| Action | Displayed label | i18n key |
| :--- | :--- | :--- |
| Resume | "Resume" | `pos.tickets.panel.resume` |
| Merge | "Merge" | `pos.tickets.panel.merge` |
| Delete | "Delete" | `pos.tickets.panel.delete` |
| Cancel an item | "Cancel the item" | `pos.tickets.panel.cancelItem` |

- The **merge** groups the lines of both tickets onto a single ticket and
  deletes the other one: "The lines of both tickets will be grouped on a
  single ticket, and the other ticket will be deleted."
  (`pos.tickets.mergeConfirm.description`). It **re-prices** the cumulated
  lines on the current catalogue
  (`pos.tickets.mergeConfirm.repricingNotice`).
- The **cancellation of an item** already entered in a suspended ticket
  requires the **manager PIN validation** (section 8).
- A ticket held by a **closed** till can no longer be resumed: "Ticket cannot
  be resumed: the till that holds it has been closed."
  (`pos.tickets.panel.notResumable`).

---

## 8. Discounts: the 10% limit and the manager PIN

**Rule**: a discount **above 10%** is **refused** until a manager has
validated it. The refusal is explicit: "Discount refused: a discount above
10% requires the PIN Manager validation."
(`pos.cart.errors.discountRequiresPin`).

### 8.1 The refusal

1. Enter a line or ticket discount **above 10%**.
2. The application refuses: "Discount refused: a discount above 10% requires
   the PIN Manager validation." (`pos.cart.errors.discountRequiresPin`).
3. **Nothing is recorded**: no sale, no movement, no debt.

### 8.2 The manager PIN validation

1. The refusal opens the "Manager validation" dialog
   (`pos.pinManager.scope.discount.title`): "This discount exceeds 10%: a
   manager must validate it. Action concerned: {context}."
   (`pos.pinManager.scope.discount.description`).
2. Enter the **manager's PIN code** and the **reason** (`pos.pinManager.reason`)
   — the reason is **mandatory**: "Mandatory: the reason is written in the
   audit log together with the action. E.g. “loyal customer”."
   (`pos.pinManager.reasonHint`).
3. Validate with "Validate" (`pos.pinManager.submit`) or abandon with
   "Cancel" (`pos.pinManager.cancel`).

A **cashier's** PIN is refused: only a **manager** profile can validate. On
failure: "Validation refused: check the PIN code and the reason."
(`pos.pinManager.invalid`). After several attempts: "Too many attempts: wait
one minute before trying again." (`pos.pinManager.rateLimited`).

### 8.3 The other manager PIN scopes

| Gesture | Displayed label | i18n key |
| :--- | :--- | :--- |
| Discount > 10% | "Manager validation" | `pos.pinManager.scope.discount.title` |
| Cancelling an item | "Cancelling an item" | `pos.pinManager.scope.cancelItem.title` |
| Return to the retail price | "Return to the retail price" | `pos.pinManager.scope.detailPrice.title` |
| Refunding a sale | "Refund of a sale" | `pos.pinManager.scope.refund.title` |

### 8.4 The trace

Every validated discount is **written to the audit log** with its author, its
timestamp and its reason. The log is **append-only**: no entry can be
modified nor deleted. It is read in `/admin/audit` (administrator guide,
section 9).

---

## 9. Checkout: cash, MoMo/OM, credit, split payment

### 9.1 Opening the checkout

The checkout button is labelled "PAYER — {amount}"
(`pos.payment.pay.label`). The dialog is titled "Checkout"
(`pos.payment.title`); its subtitle states that "the change is computed and
displayed before any validation." (`pos.payment.subtitle`).

### 9.2 Choosing the payment method

| Method | Displayed label | i18n key |
| :--- | :--- | :--- |
| Cash | "Cash" | `pos.payment.modes.cash` |
| MTN MoMo | "MTN MoMo" | `pos.payment.modes.momo` |
| Orange Money | "Orange Money" | `pos.payment.modes.orange` |
| Credit | "Credit" | `pos.payment.modes.credit` |
| Split | "Split payment" | `pos.payment.modes.split` |

The add button is "Add the {method} payment" (`pos.payment.add`).

### 9.3 Cash

- The field is "Cash received" (`pos.payment.cash.amount`).
- Two aids are proposed: the **quick denominations** and the **touch keypad**
  ("Build the amount received with the quick denominations or the keypad.",
  `pos.payment.cash.hint`).
- The **change to give** is computed **in real time**, before any
  validation: "Total received" (`pos.payment.totals.received`) and "Change to
  give" (`pos.payment.totals.change`).
- As long as the plan does not cover the total, the application says so: "The
  payment is incomplete: the amount received is below the ticket total."
  (`pos.payment.totals.incomplete`).

### 9.4 MTN MoMo and Orange Money

- The field is "Amount received" (`pos.payment.mobile.amount`).
- The **transaction reference is mandatory**: "Transaction reference"
  (`pos.payment.mobile.reference`) and "Required: enter the reference
  received by SMS (MTN MoMo or Orange Money)."
  (`pos.payment.mobile.referenceHint`).
- Without a reference: "Transaction reference required: enter the reference
  received by SMS." (`pos.payment.errors.referenceRequired`).
- **Mobile overpayment is refused**: "Mobile overpayment refused: the Mobile
  Money amount exceeds the amount due. Only cash can create change."
  (`pos.payment.errors.mobileOverpayment`).
- The **floats** (MTN MoMo balance, Orange Money balance) are tracked
  separately from the till: "MTN MoMo float" / "Orange Money float"
  (`pos.payment.floats.*`).

> **Automatic verification of MoMo/OM payments through the official API is
> outside Version 1** (section 18): the reference is entered by hand.

### 9.5 Credit

- A credit sale **requires an identified customer**: "Credit refused: a
  credit sale requires an identified customer."
  (`pos.payment.errors.creditCustomerRequired`).
- The **due date is mandatory**: "Due date" (`pos.payment.credit.dueDate`);
  **thirty days** by default ("Thirty days by default. An unreadable or past
  date is refused.", `pos.payment.credit.dueDateHint`).
- The **credit limit** is enforced: "Credit refused: this customer has
  reached their credit limit." (`pos.payment.errors.creditLimitExceeded`).
- Credit **brings no money** to the till: "Credit brings no money to the
  register: it opens a customer debt." (`pos.payment.credit.amountHint`).
- A ticket can credit only **one customer**: "Credit refused: a ticket can
  credit only a single customer."
  (`pos.payment.errors.creditCustomerMismatch`).

### 9.6 Split payment

- The "Split payment" button (`pos.payment.modes.split`) opens the
  "Allocation of the total" (`pos.payment.split.title`).
- The plan states what is missing: "Total covered"
  (`pos.payment.split.covered`), "{amount} is still to be collected."
  (`pos.payment.split.remaining`) or "The plan covers the total: {amount} of
  change to give." (`pos.payment.split.change`).

### 9.7 Checking then validating

1. "Check the payment plan" (`pos.payment.validate.button`): the server
   recomputes the total and checks that the payment is complete
   (`pos.payment.validate.hint`).
2. "Validate the sale" (`pos.sale.validate`).
3. "The sale, the stock and the payment are recorded together: the sale is
   either fully validated or fully refused." (`pos.sale.validateHint`).
4. "New sale" (`pos.sale.close`) brings you back to the grid.

> **Important**: the receipt is printed **after** the sale is validated. The
> customer receipt must only be handed over once the sale is cashed in.

---

## 10. Loyalty

### 10.1 Attaching a customer

- The field is "Customer (optional)" (`pos.sale.customer.label`); the search
  is done **by name or by phone number**, with at least two characters
  (`pos.sale.customer.searchHint`).
- "Search a customer" (`pos.sale.customer.search`) opens the list of
  suggested customers (`pos.sale.customer.results`).
- The selected customer is confirmed by "Attached customer: {name}"
  (`pos.sale.customer.selected`), with their "Loyalty points"
  (`pos.sale.customer.loyalty`), "Outstanding" (`pos.sale.customer.outstanding`)
  and "Credit limit" (`pos.sale.customer.limit`).
- The customer is removed with "Remove the attached customer"
  (`pos.sale.customer.remove`).

### 10.2 Converting points

The conversion turns points into a **discount on the ticket**: the amount to
collect decreases.

1. Open "Loyalty conversion" (`pos.sale.loyaltyConversion.title`).
2. "Points to convert" (`pos.sale.loyaltyConversion.pointsLabel`) — the entry
   is capped at the maximum convertible amount
   (`pos.sale.loyaltyConversion.pointsHint`).
3. "Convert the maximum" (`pos.sale.loyaltyConversion.maxButton`) or enter a
   quantity, then "Apply the conversion"
   (`pos.sale.loyaltyConversion.applyButton`).
4. "Remove the conversion" (`pos.sale.loyaltyConversion.removeButton`) cancels
   the operation.

The point value is displayed: "1 point is worth {amount}"
(`pos.sale.loyaltyConversion.pointValue`). The customer balance is recalled:
"Available points: {points}" (`pos.sale.loyaltyConversion.balance`).

> **Offline**, the conversion is refused: it is computed by the server ("Sale
> refused offline: the loyalty points conversion is computed by the server.
> Remove the conversion or wait for the network to return.",
> `offline.errors.loyaltyNotAllowedOffline`).

### 10.3 The displayed loyalty discount

Once applied, the discount appears on the ticket: "Loyalty discount: −{amount}
({points} points)" (`pos.sale.loyaltyConversion.applied`).

---

## 11. The receipt and WhatsApp sharing

### 11.1 The receipt screen

- Title: "Sale receipt" (`pos.receipt.title`), preview "Receipt preview"
  (`pos.receipt.preview`).
- The **paper width** is adjustable: "58 mm" / "80 mm" (`pos.receipt.width58`,
  `pos.receipt.width80`).
- Printing is **non-blocking**: "Printing is non-blocking: a failure never
  cancels the sale." (`pos.receipt.hint`). On failure: "Printing failed: the
  sale is still recorded." (`pos.receipt.printFailed`).

### 11.2 The receipt actions

| Action | Displayed label | i18n key |
| :--- | :--- | :--- |
| Print | "Print the receipt" | `pos.receipt.print` |
| Share | "Share on WhatsApp" | `pos.receipt.whatsapp` |
| Download the stream | "Download the ESC/POS stream" | `pos.receipt.download` |
| Copy the stream | "Copy the ESC/POS stream" | `pos.receipt.copyStream` |
| Copy the receipt | "Copy the receipt" | `pos.receipt.copy` |

- If no number is available, the receipt is **copied to the clipboard**: "No
  number available: the receipt was copied to the clipboard."
  (`pos.receipt.whatsappUnavailable`).
- The ESC/POS stream is **copied as base64** if the clipboard refuses binary
  data: "ESC/POS stream copied as base64: the clipboard refuses binary data."
  (`pos.receipt.copyStreamBase64`).

### 11.3 After the sale

The confirmation screen shows "Sale cashed" (`pos.sale.successTitle`), the
"Receipt {invoiceNo}" (`pos.sale.invoiceNo`), the date "Sold on {date}"
(`pos.sale.date`), the "Items sold" (`pos.sale.lines`), the "Payment methods"
(`pos.sale.payments`), the "Change given" (`pos.sale.change`) and the "Loyalty
points earned: {count}" (`pos.sale.loyalty`).

If the sale was credited, a dedicated line announces it: "Customer debt
opened: {amount}, due on {date}" (`pos.sale.debt`).

---

## 12. Refunding a sale

**Screen**: `/pos/refunds`.

1. Search for the sale: "Search for a sale" (`refunds.searchLabel`), by
   **receipt number, customer name or phone number**
   (`refunds.searchPlaceholder`).
2. The list only contains the **last 30 days** ("Refundable sales (last 30
   days)", `refunds.listTitle`).
3. Button "Refund" (`refunds.refund`).

### 12.1 The conditions

- An **open till is mandatory**: "No till open: a refund requires an open
  till, because the money must leave an identified till." (`refunds.noShift`).
  The screen then shows "Source till: {register} — opened on {date}"
  (`refunds.shiftOpen`).
- Only a **paid sale** can be refunded: "Only a paid sale can be refunded."
  (`refunds.errors.sale-not-refundable`).
- An already refunded sale is refused: "This sale has already been refunded."
  (`refunds.errors.sale-already-refunded`).

### 12.2 The confirmation

- The **reason for the refund is mandatory**: "Reason for the refund"
  (`refunds.dialog.reason`); it is written to the audit log together with the
  refund (`refunds.dialog.reasonHint`).
- The **expiration date of the returned batch is mandatory** for each
  reintegrated item: "The date is mandatory: the returned stock goes into an
  identified batch, so that “Σ batches = stock” stays true."
  (`refunds.dialog.expirationHint`).
- The screen recaps: "What will be refunded" (`refunds.dialog.recapTitle`) —
  cash returned, MTN MoMo, Orange Money, credit debt settled, loyalty points
  restored, items reintegrated into stock.
- Validation: "Confirm the refund" (`refunds.dialog.confirm`).

### 12.3 The manager PIN

Refunding a sale **requires a manager validation**: the dialog is titled
"Refund of a sale" (`pos.pinManager.scope.refund.title`), with the context
"Refund of the sale {invoiceNo} — {total}" (`refunds.dialog.pinContext`).

---

## 13. ENEO Outage mode

This mode exists for **power cuts**: it switches the interface to a black OLED
theme, highly legible and energy saving.

- The mode is "ENEO Outage mode" (`offline.eneo.label`) and its tooltip reads
  "ENEO Outage mode — OLED black theme (#09090B)" (`offline.eneo.tooltip`).
- It is activated **in one click** from the checkout terminal.
- **This mode changes nothing to the sales logic**: same prices, same rules,
  same audit traces. It only changes the display.

---

## 14. Working offline

### 14.1 The network indicator

The indicator is permanent, at the top of the interface. It distinguishes
**three** states: the terminal's network, the **server's answer**, and the
exact number of sales waiting to be synchronized.

| State | Displayed label | i18n key |
| :--- | :--- | :--- |
| Network present, server answering | "Online" | `offline.indicator.online` |
| Network present, **server not answering** | "Server unreachable — {count} sales waiting for synchronization" | `offline.indicator.unreachable` |
| Network down | "Offline — {count} sales waiting for synchronization" | `offline.indicator.offline` |

> **What the "Server unreachable" state is for.** The terminal being plugged
> in does not mean the application answers: a stopped server, a broken tunnel
> or a dead DNS keep the network "present". The indicator therefore probes
> the server and **announces the outage** instead of pretending everything is
> fine. The pending sales stay **visible**: they are **never** lost.

The number of sales waiting is displayed **as soon as it is known and not
zero**, **including while online**: right after a reconnection, the queue may
still hold sales that have not been pushed, and hiding them would make the
cashier believe they were lost (`offline.indicator.onlinePending`).

The information banner states: "Offline — the local catalog is used and sales
are recorded on this terminal." (`offline.banner.offline`).

### 14.2 What is possible, what is not

- **Cash only.** "Offline payment: cash only. MTN MoMo and Orange Money are
  network terminals, and credit requires the credit-limit check (server-side):
  these modes are refused while the network is down."
  (`offline.banner.paymentModes`).
- **The tab is disabled before any input.** While offline, the "MTN MoMo",
  "Orange Money" and "Credit" tabs are **greyed out**: the cashier sees it
  **before** typing the amount, not when validating. The panel then states
  "Offline: payment is made in cash only."
  (`pos.payment.modes.offlineHint`) and "This payment method is not available
  offline: the network is down. Choose the cash payment."
  (`pos.payment.modes.offlineUnavailable`). If the plan already holds a
  payment that is not supported, the panel says so as well
  (`pos.payment.modes.offlinePlanUnsupported`).
- **The plan check is disabled**: it is a server-side read. The "Check the
  payment plan" button is greyed out while offline
  (`pos.payment.validate.offlineHint`), and a technical failure is named as
  such — "The payment plan check could not complete: the server could not be
  reached. Try again." (`pos.payment.validate.unreachable`).
- **A discount above 10 % cannot be validated**: the manager validation is a
  server-side act. The message is not "Invalid PIN" but "Manager validation
  is impossible offline: the network is down. The discount stays limited to
  10 % while the network is unavailable." (`pos.pinManager.offline`). While
  online, a technical failure is named "The server could not be reached: the
  manager validation did not complete. Try again."
  (`pos.pinManager.unreachable`).
- The refusal is explicit: "Sale refused offline: only cash payments are
  available (MTN MoMo and Orange Money are network terminals)."
  (`offline.errors.paymentNotAllowedOffline`) and "Sale refused offline:
  credit requires the credit-limit check, which is a server-side read. Record
  the credit sale once the network returns."
  (`offline.errors.creditNotAllowedOffline`).
- The offline sale is confirmed by "Sale recorded offline"
  (`offline.sale.title`): "Sale recorded offline — it will be synchronized
  when the network returns." (`offline.sale.message`).

### 14.3 The synchronisation

When the network returns, the application presents the "Offline sale
synchronisation" report (`offline.sync.title`):

| Element | Displayed label | i18n key |
| :--- | :--- | :--- |
| Summary | "{synced} sales recorded · {partial} partial sales · {conflicts} refusals." | `offline.sync.summary` |
| To be replayed | "{count} sales could not be pushed: they will be replayed." | `offline.sync.retryable` |
| Items not taken | "{count} items not taken: stock changed during the outage" | `offline.sync.refusedTitle` |
| Price difference | "Price difference: the server recalculated the prices" | `offline.sync.priceTitle` |

The offline sale carries a **provisional receipt** ("Provisional receipt:
{invoiceNo}", `offline.sale.invoiceNo`); the **final receipt** is regenerated
by the server after synchronisation ("The final receipt will be regenerated by
the server after synchronization.", `offline.sale.hint`).

On refusal, the cause is named: the till was closed before the sale, the
stock changed during the outage, the network was cut, the server refused the
sale (`offline.sync.reasons.*`).

**Every synchronisation is announced.** A short banner appears and disappears
on its own: "3 sales synchronized." (`offline.sync.toast.synced`), "1 sale
refused by the server — the reason is detailed in the report."
(`offline.sync.toast.conflicts`), "1 sale partially recorded — the difference
is detailed in the report." (`offline.sync.toast.partial`), "2 sales could
not be pushed — they will be replayed." (`offline.sync.toast.retryable`). A
sale is **never** lost silently: an **older** refusal stays visible in the
"Local history of refusals" (`offline.sync.history.title`), and it **reopens**
the synchronisation screen until it has been acknowledged.

### 14.4 The cut **during** the checkout

> If the network drops **while** validating, the sale is **not lost**: it is
> recorded **on the terminal**, like an offline sale, and will be pushed when
> the network returns.

This is the behaviour delivered in phase 11: before, the sale disappeared and
the cashier had to **redo** it. The ticket is **emptied** only if the local
write **succeeded**; if it is refused (unsupported payment method,
insufficient local stock), the ticket **stays intact** and the sale is **to
be redone**.

> **What the cashier must know.** A network cut does not say whether the sale
> **reached** the server: in that very rare case, the server may have
> recorded the sale **and** the terminal recorded it locally. The difference
> is **reported** in the synchronisation report — it is never swallowed
> silently. This is a **known residual risk** of the product, pending an
> idempotency key on the server side (`docs/PARITE_HORS_LIGNE.md` § 0.4).

---

## 15. Changing the interface language

- The 🇫🇷 / 🇬🇧 selector is present **permanently** in the interface.
- "Switch to French" (`languageSwitcher.switchToFr`) and "Switch to English"
  (`languageSwitcher.switchToEn`); the selector label is "Interface language"
  (`languageSwitcher.label`).
- The switch is **instant**: it does not reload the page.
- It applies to the whole interface: menus, buttons, error messages,
  **receipts** and **WhatsApp messages**.

> The interface language and the **customer's preferred language** are two
> different things. The customer language is used for the reminder message;
> it never changes the screen language (administrator guide, section 5).

---

## 16. Closing your till

**Screen**: `/pos/shift`.

1. Open "Blind close" (`pos.shift.close.title`).
2. Enter the **amount counted**: "Amount counted" (`pos.shift.close.counted`).
3. The **closing note is mandatory**: "Closing note"
   (`pos.shift.close.note`); "Mandatory: it explains the closing and, where
   applicable, the cash difference." (`pos.shift.close.noteHint`).
4. Validate with "Close the till" (`pos.shift.close.submit`).
5. Confirmation: "Till closed." (`pos.shift.close.success`).

> **The expected amount is never shown to the cashier.** "The expected amount
> stays hidden: only the administrator can consult it in the Z Report."
> (`pos.shift.close.blindNotice`). This is the principle of the **blind
> close**: the cashier declares, the administrator controls.

Quick notes proposed: "Normal closing", "Cash difference noted", "Count
verified" (`pos.shift.close.quickNotes.*`).

---

## 17. Troubleshooting

| Symptom | Cause | Action |
| :--- | :--- | :--- |
| "No sale can be recorded until a till is open." (`pos.shift.state.warning`) | No till open | Open the till with the opening float (`/pos/shift`) |
| "Suspension requires an open till." (`pos.tickets.errors.shift-required`) | Suspension attempted without a till | Open the till, then suspend |
| "The ticket name is mandatory." (`pos.tickets.errors.ticket-name-required`) | Unnamed ticket | Enter a name of at least two characters |
| "Discount refused: a discount above 10% requires the PIN Manager validation." (`pos.cart.errors.discountRequiresPin`) | Discount > 10% without validation | Ask the manager for validation (section 8) |
| "Validation refused: check the PIN code and the reason." (`pos.pinManager.invalid`) | Wrong PIN or reason | Start again; after several attempts, wait one minute (`pos.pinManager.rateLimited`) |
| "Credit refused: this customer has reached their credit limit." (`pos.payment.errors.creditLimitExceeded`) | Credit limit reached | Check out in cash, or have the debt settled |
| "Credit refused: a credit sale requires an identified customer." (`pos.payment.errors.creditCustomerRequired`) | No customer attached | Attach a customer before checking out on credit |
| "Mobile overpayment refused…" (`pos.payment.errors.mobileOverpayment`) | MoMo/OM overpayment | Adjust the amount, or give change in cash |
| "The payment is incomplete…" (`pos.payment.totals.incomplete`) | Amount received < total | Complete the payment plan |
| "Unknown barcode: no product matches." (`pos.scan.unknownCode`) | Code absent from the catalogue | Enter the code by hand, or ask for the product to be created (administrator guide) |
| "No camera on this terminal…" (`pos.scan.cameraUnavailable`) | No camera / permission denied | Use the manual entry "Enter the barcode" (`pos.scan.manualLabel`) |
| "Ticket cannot be resumed: the till that holds it has been closed." (`pos.tickets.panel.notResumable`) | Shift closed | Only a manager (the "management" permission) can delete such a ticket (`pos.tickets.errors.ticket-delete-forbidden`) |
| "No till open: a refund requires an open till." (`refunds.noShift`) | No till open | Open a till before refunding (`/pos/refunds`) |
| "Session expired: please sign in again." (`pos.errors.unauthenticated`) | Session closed | Sign in again with the PIN code (`/login`) |
| "Access denied: your profile cannot open the checkout screen." (`pos.errors.forbidden`) | Missing permission | Ask the administrator to review the role matrix (`/admin/roles`) |
| "Sale refused offline: only cash payments are available…" (`offline.errors.paymentNotAllowedOffline`) | Payment method unavailable offline | Check out in cash, or wait for the network to return |

> The **"Access denied"** page (`/unauthorized`) is displayed when the session
> is valid but the permission is missing: "Your role ({role}) does not allow
> access to this page." (`auth.unauthorizedHint`).

---

## 18. What is **outside Version 1 scope**

These features are **not** delivered. Do not look for them in the
application.

| Feature | Status |
| :--- | :--- |
| Automatic verification of MoMo/OM payments through the official API | Outside Version 1 — the **transaction reference** is entered by hand (section 9.4) |
| Multi-shop / franchise network | Outside Version 1 |
| Full general accounting (balance sheet, OHADA income statement) | Outside Version 1 |
| Native mobile application | Outside Version 1 — the **PWA** covers this need |
| E-commerce / online selling with delivery | Outside Version 1 |
| Employee payroll management | Outside Version 1 |

---

## Appendix — Where to find the information

| Question | Document |
| :--- | :--- |
| Manage accounts, roles, stock, debts, dashboard | [Administrator guide](GUIDE_ADMIN.md) |
| Acceptance state, evidence, reserves | [Acceptance journal](RECETTE.md) |
| Requirement coverage | [Coverage matrix](COUVERTURE.md) |
| Security, anti-fraud, audit log | [Hardening](DURCISSEMENT.md) |
| Performance measurements | [Performance](PERFORMANCE.md) |
| Touch targets and contrasts | [Accessibility](ACCESSIBILITE.md) |
| Automated checks and dead code | [Quality](QUALITE.md) |
| Installation, commands, architecture | [Project README](../README.md) |
