import { test, expect } from '@playwright/test';

const BASE_URL      = 'https://eventhub.rahulshettyacademy.com';
const USER_EMAIL    = 'rahulshetty1@gmail.com';
const USER_PASSWORD = 'Magiclife1!';

// ── Helpers ────────────────────────────────────────────────────────────────────

async function login(page) {
  await page.goto(`${BASE_URL}/login`);
  await page.getByPlaceholder('you@email.com').fill(USER_EMAIL);
  await page.getByLabel('Password').fill(USER_PASSWORD);
  await page.locator('#login-btn').click();
  // Home page loads after login — "Browse Events →" link confirms successful auth
  await expect(page.getByRole('link', { name: /Browse Events/i }).first()).toBeVisible();
}

/**
 * Books the first available (non-sold-out) event on the events page.
 * Returns { bookingRef, eventTitle } from the confirmation card.
 * Precondition: user must be logged in before calling.
 */
async function bookEvent(page) {
  return bookEventWithQuantity(page, 1);
}

/**
 * Books the first available event with the given ticket quantity.
 * Returns { bookingRef, eventTitle } from the confirmation card.
 * Precondition: user must be logged in before calling.
 */
async function bookEventWithQuantity(page, quantity = 1) {
  await page.goto(`${BASE_URL}/events`);

  // Pick the first card that has a visible "Book Now" button (not sold out)
  const firstCard = page.getByTestId('event-card').filter({
    has: page.getByTestId('book-now-btn'),
  }).first();
  await expect(firstCard).toBeVisible();

  // Capture title before navigating away
  const eventTitle = (await firstCard.locator('h3').textContent())?.trim() ?? '';
  console.log(`Booking event (qty=${quantity}): "${eventTitle}"`);

  await firstCard.getByTestId('book-now-btn').click();
  await expect(page).toHaveURL(/\/events\/\d+/);

  // Increment quantity above the default of 1 by clicking "+"
  for (let i = 1; i < quantity; i++) {
    await page.getByRole('button', { name: '+' }).click();
  }
  if (quantity > 1) {
    await expect(page.locator('#ticket-count')).toHaveText(String(quantity));
  }

  // Fill customer form
  await page.getByLabel('Full Name').fill('Test User');
  await page.locator('#customer-email').fill('testuser@example.com');
  await page.getByPlaceholder('+91 98765 43210').fill('9876543210');
  await page.locator('.confirm-booking-btn').click();

  // Wait for confirmation card
  const refEl = page.locator('.booking-ref').first();
  await expect(refEl).toBeVisible();
  const bookingRef = (await refEl.textContent())?.trim() ?? '';
  console.log(`Booking confirmed (qty=${quantity}). Ref: ${bookingRef}`);
  return { bookingRef, eventTitle };
}

/**
 * Clears all bookings. Safe to call when already empty.
 */
async function clearBookings(page) {
  await page.goto(`${BASE_URL}/bookings`);
  const alreadyEmpty = await page.getByText('No bookings yet').isVisible().catch(() => false);
  if (alreadyEmpty) return;

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: /clear all bookings/i }).click();
  await expect(page.getByText('No bookings yet')).toBeVisible();
}

// ── Test Suite ─────────────────────────────────────────────────────────────────

test.describe('Booking Management — Critical Happy Paths', () => {

  // TC-001 ───────────────────────────────────────────────────────────────────
  test('TC-001: displays booking card on bookings list page', async ({ page }) => {
    // -- Step 1: Login, clear state, create one booking --
    await login(page);
    await clearBookings(page);
    const { bookingRef, eventTitle } = await bookEvent(page);

    // -- Step 2: Navigate to /bookings --
    await page.goto(`${BASE_URL}/bookings`);

    // -- Step 3: Assert booking card appears with correct data --
    const card = page.getByTestId('booking-card').filter({ hasText: bookingRef });
    await expect(card).toBeVisible();
    await expect(card).toContainText(eventTitle);
    await expect(card).toContainText('confirmed');
    await expect(card).toContainText(bookingRef);
  });

  // TC-002 ───────────────────────────────────────────────────────────────────
  test('TC-002: shows all sections on booking detail page', async ({ page }) => {
    // -- Step 1: Login, clear state, create one booking --
    await login(page);
    await clearBookings(page);
    const { bookingRef, eventTitle } = await bookEvent(page);

    // -- Step 2: Navigate to /bookings and click View Details --
    await page.goto(`${BASE_URL}/bookings`);
    const card = page.getByTestId('booking-card').filter({ hasText: bookingRef });
    await card.getByRole('link', { name: 'View Details' }).click();
    await expect(page).toHaveURL(/\/bookings\/\d+/);

    // -- Step 3: Verify breadcrumb shows booking ref --
    await expect(page.locator('span.font-mono.font-bold').first()).toContainText(bookingRef);

    // -- Step 4: Verify event details section --
    await expect(page.getByText('Event Details')).toBeVisible();
    await expect(page.getByText(eventTitle).first()).toBeVisible();

    // -- Step 5: Verify customer details section --
    await expect(page.getByText('Customer Details')).toBeVisible();
    await expect(page.getByText('Test User')).toBeVisible();

    // -- Step 6: Verify payment summary section --
    await expect(page.getByText('Payment Summary')).toBeVisible();
    await expect(page.getByText('Total Paid')).toBeVisible();

    // -- Step 7: Verify refund eligibility check button is present --
    await expect(page.locator('#check-refund-btn')).toBeVisible();
  });

  // TC-006 ───────────────────────────────────────────────────────────────────
  test('TC-006: navigates to bookings list after booking via View My Bookings link', async ({ page }) => {
    // -- Step 1: Login and clear state --
    await login(page);
    await clearBookings(page);

    // -- Step 2: Book the first available event --
    await page.goto(`${BASE_URL}/events`);
    const firstCard = page.getByTestId('event-card').filter({
      has: page.getByTestId('book-now-btn'),
    }).first();
    await expect(firstCard).toBeVisible();
    await firstCard.getByTestId('book-now-btn').click();
    await expect(page).toHaveURL(/\/events\/\d+/);

    await page.getByLabel('Full Name').fill('Test User');
    await page.locator('#customer-email').fill('testuser@example.com');
    await page.getByPlaceholder('+91 98765 43210').fill('9876543210');
    await page.locator('.confirm-booking-btn').click();

    // -- Step 3: Confirm booking ref appears on confirmation card --
    const refEl = page.locator('.booking-ref').first();
    await expect(refEl).toBeVisible();
    const bookingRef = (await refEl.textContent())?.trim() ?? '';
    console.log(`Booking confirmed. Ref: ${bookingRef}`);

    // -- Step 4: Click "View My Bookings" link on confirmation card --
    await page.getByRole('link', { name: 'View My Bookings' }).click();
    await expect(page).toHaveURL(`${BASE_URL}/bookings`);

    // -- Step 5: Assert the new booking appears in the list --
    const bookingCard = page.getByTestId('booking-card').filter({ hasText: bookingRef });
    await expect(bookingCard).toBeVisible();
  });

  // TC-102 ───────────────────────────────────────────────────────────────────
  test('TC-102: booking reference starts with first letter of event title (uppercase)', async ({ page }) => {
    // -- Step 1: Login and clear state --
    await login(page);
    await clearBookings(page);

    // -- Step 2: Book first available event and capture title --
    const { bookingRef, eventTitle } = await bookEvent(page);

    // -- Step 3: Assert ref starts with the event title's first char --
    const expectedPrefix = eventTitle[0].toUpperCase();
    expect(bookingRef).toMatch(new RegExp(`^${expectedPrefix}-[A-Z0-9]{6}$`));
    console.log(`Ref "${bookingRef}" correctly starts with "${expectedPrefix}-" (event: "${eventTitle}")`);
  });

  // TC-003 + TC-506 ──────────────────────────────────────────────────────────
  test('TC-003: cancels booking from detail page — shows toast and redirects', async ({ page }) => {
    // -- Step 1: Login, clear state, create one booking --
    await login(page);
    await clearBookings(page);
    const { bookingRef } = await bookEvent(page);

    // -- Step 2: Navigate to booking detail via View Details --
    await page.goto(`${BASE_URL}/bookings`);
    const card = page.getByTestId('booking-card').filter({ hasText: bookingRef });
    await card.getByRole('link', { name: 'View Details' }).click();
    await expect(page).toHaveURL(/\/bookings\/\d+/);

    // -- Step 3: Click Cancel Booking button on detail page --
    await page.getByRole('button', { name: 'Cancel Booking' }).click();

    // -- Step 4: Assert React confirmation dialog appears --
    await expect(page.getByText('Cancel this booking?')).toBeVisible();
    await expect(page.locator('#confirm-dialog-yes')).toBeVisible();

    // -- Step 5: Confirm cancellation --
    await page.locator('#confirm-dialog-yes').click();

    // -- Step 6: Assert redirect to /bookings and success toast --
    await expect(page).toHaveURL(`${BASE_URL}/bookings`);
    await expect(page.getByText('Booking cancelled successfully')).toBeVisible();

    // -- Step 7: Assert booking is no longer in the list --
    await expect(page.getByText('No bookings yet')).toBeVisible();
  });

  // TC-004 ───────────────────────────────────────────────────────────────────
  test('TC-004: clears all bookings and shows empty state', async ({ page }) => {
    // -- Step 1: Login, clear state, create one booking --
    await login(page);
    await clearBookings(page);
    await bookEvent(page);

    // -- Step 2: Navigate to /bookings and verify booking exists --
    await page.goto(`${BASE_URL}/bookings`);
    await expect(page.getByTestId('booking-card').first()).toBeVisible();

    // -- Step 3: Click "Clear all bookings" and accept browser confirm dialog --
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /clear all bookings/i }).click();

    // -- Step 4: Assert empty state --
    await expect(page.getByText('No bookings yet')).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Browse Events' })).toBeVisible();
  });

});

// ── Navigation ─────────────────────────────────────────────────────────────────

test.describe('Booking Management — Navigation', () => {

  // TC-005 ───────────────────────────────────────────────────────────────────
  test('TC-005: navigates back to bookings list via Back to My Bookings button', async ({ page }) => {
    // -- Step 1: Login, clear state, create one booking --
    await login(page);
    await clearBookings(page);
    const { bookingRef } = await bookEvent(page);

    // -- Step 2: Open the booking detail page --
    await page.goto(`${BASE_URL}/bookings`);
    const card = page.getByTestId('booking-card').filter({ hasText: bookingRef });
    await card.getByRole('link', { name: 'View Details' }).click();
    await expect(page).toHaveURL(/\/bookings\/\d+/);

    // -- Step 3: Click "← Back to My Bookings" link --
    await page.getByRole('link', { name: /Back to My Bookings/i }).click();

    // -- Step 4: Assert redirect to /bookings --
    await expect(page).toHaveURL(`${BASE_URL}/bookings`);
  });

});

// ── Refund Eligibility ─────────────────────────────────────────────────────────

test.describe('Booking Management — Refund Eligibility', () => {

  // TC-103 (covers TC-105 and TC-508) ───────────────────────────────────────
  test('TC-103: single-ticket booking is eligible for refund — spinner then result, button hidden', async ({ page }) => {
    // -- Step 1: Login, clear state, create a 1-ticket booking --
    await login(page);
    await clearBookings(page);
    const { bookingRef } = await bookEvent(page);

    // -- Step 2: Navigate to booking detail page --
    await page.goto(`${BASE_URL}/bookings`);
    const card = page.getByTestId('booking-card').filter({ hasText: bookingRef });
    await card.getByRole('link', { name: 'View Details' }).click();
    await expect(page).toHaveURL(/\/bookings\/\d+/);

    // -- Step 3: Check eligibility button is visible in idle state (TC-508) --
    await expect(page.locator('#check-refund-btn')).toBeVisible();

    // -- Step 4: Click check refund and assert spinner appears (TC-105) --
    await page.locator('#check-refund-btn').click();
    await expect(page.locator('#refund-spinner')).toBeVisible();
    await expect(page.locator('#check-refund-btn')).not.toBeVisible();

    // -- Step 5: Wait for spinner to disappear and eligible result to show --
    await expect(page.locator('#refund-spinner')).not.toBeVisible({ timeout: 6000 });
    await expect(page.locator('#refund-result')).toBeVisible();
    await expect(page.locator('#refund-result')).toContainText('Eligible for refund');
    await expect(page.locator('#refund-result')).toContainText('Single-ticket bookings qualify for a full refund');
  });

  // TC-104 (covers TC-404 boundary: qty=2) ──────────────────────────────────
  test('TC-104: multi-ticket booking (qty 2) is not eligible — shows group booking message with count', async ({ page }) => {
    // -- Step 1: Login, clear state, create a 2-ticket booking --
    await login(page);
    await clearBookings(page);
    const { bookingRef } = await bookEventWithQuantity(page, 2);

    // -- Step 2: Navigate to booking detail page --
    await page.goto(`${BASE_URL}/bookings`);
    const card = page.getByTestId('booking-card').filter({ hasText: bookingRef });
    await card.getByRole('link', { name: 'View Details' }).click();
    await expect(page).toHaveURL(/\/bookings\/\d+/);

    // -- Step 3: Click check refund --
    await expect(page.locator('#check-refund-btn')).toBeVisible();
    await page.locator('#check-refund-btn').click();

    // -- Step 4: Wait for spinner then assert not-eligible result --
    await expect(page.locator('#refund-spinner')).toBeVisible();
    await expect(page.locator('#refund-spinner')).not.toBeVisible({ timeout: 6000 });
    await expect(page.locator('#refund-result')).toBeVisible();
    await expect(page.locator('#refund-result')).toContainText('Not eligible for refund');
    await expect(page.locator('#refund-result')).toContainText('Group bookings (2 tickets) are non-refundable');
  });

});

// ── Cancel Dialog ──────────────────────────────────────────────────────────────

test.describe('Booking Management — Cancel Dialog', () => {

  // TC-503 ───────────────────────────────────────────────────────────────────
  test('TC-503: cancel booking dialog shows correct title, booking ref in description, and action buttons', async ({ page }) => {
    // -- Step 1: Login, clear state, create one booking --
    await login(page);
    await clearBookings(page);
    const { bookingRef } = await bookEvent(page);

    // -- Step 2: Navigate to booking detail page --
    await page.goto(`${BASE_URL}/bookings`);
    const card = page.getByTestId('booking-card').filter({ hasText: bookingRef });
    await card.getByRole('link', { name: 'View Details' }).click();
    await expect(page).toHaveURL(/\/bookings\/\d+/);

    // -- Step 3: Click Cancel Booking button --
    await page.getByRole('button', { name: 'Cancel Booking' }).click();

    // -- Step 4: Assert dialog content --
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Cancel this booking?')).toBeVisible();
    await expect(dialog.getByText(new RegExp(bookingRef))).toBeVisible();
    await expect(dialog.locator('#confirm-dialog-yes')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeVisible();
  });

  // TC-504 ───────────────────────────────────────────────────────────────────
  test('TC-504: dismissing cancel dialog via Cancel button does NOT cancel the booking', async ({ page }) => {
    // -- Step 1: Login, clear state, create one booking --
    await login(page);
    await clearBookings(page);
    const { bookingRef } = await bookEvent(page);

    // -- Step 2: Open booking detail and trigger cancel dialog --
    await page.goto(`${BASE_URL}/bookings`);
    const card = page.getByTestId('booking-card').filter({ hasText: bookingRef });
    await card.getByRole('link', { name: 'View Details' }).click();
    await expect(page).toHaveURL(/\/bookings\/\d+/);
    await page.getByRole('button', { name: 'Cancel Booking' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();

    // -- Step 3: Dismiss dialog via Cancel button (not the confirm button) --
    await page.getByRole('dialog').getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).not.toBeVisible();

    // -- Step 4: Booking still exists — Cancel Booking button still shown --
    await expect(page.getByRole('button', { name: 'Cancel Booking' })).toBeVisible();
  });

});

// ── UI States ──────────────────────────────────────────────────────────────────

test.describe('Booking Management — UI States', () => {

  // TC-501 ───────────────────────────────────────────────────────────────────
  test('TC-501: bookings page shows empty state when user has no bookings', async ({ page }) => {
    // -- Step 1: Login and ensure no bookings exist --
    await login(page);
    await clearBookings(page);

    // -- Step 2: Navigate to /bookings --
    await page.goto(`${BASE_URL}/bookings`);

    // -- Step 3: Assert empty state UI --
    await expect(page.getByText('No bookings yet')).toBeVisible();
    await expect(page.getByText(/You haven't booked any events yet/)).toBeVisible();
    await expect(page.getByRole('main').getByRole('link', { name: 'Browse Events' })).toBeVisible();
  });

  // TC-300 ───────────────────────────────────────────────────────────────────
  test('TC-300: non-existent booking ID shows Booking not found page', async ({ page }) => {
    // -- Step 1: Login --
    await login(page);

    // -- Step 2: Navigate to a booking ID that cannot exist --
    await page.goto(`${BASE_URL}/bookings/99999`);

    // -- Step 3: Assert not-found empty state --
    await expect(page.getByText('Booking not found')).toBeVisible();
    await expect(page.getByText(/This booking doesn't exist or may have been cancelled/)).toBeVisible();
    await expect(page.getByRole('link', { name: 'View My Bookings' })).toBeVisible();
  });

});

// ── Business Rules ─────────────────────────────────────────────────────────────

test.describe('Booking Management — Business Rules', () => {

  // TC-106 ───────────────────────────────────────────────────────────────────
  test('TC-106: Payment Summary — total paid equals price per ticket × quantity', async ({ page }) => {
    // -- Step 1: Login, clear state, create a 3-ticket booking --
    await login(page);
    await clearBookings(page);
    const { bookingRef } = await bookEventWithQuantity(page, 3);

    // -- Step 2: Navigate to booking detail page --
    await page.goto(`${BASE_URL}/bookings`);
    const card = page.getByTestId('booking-card').filter({ hasText: bookingRef });
    await card.getByRole('link', { name: 'View Details' }).click();
    await expect(page).toHaveURL(/\/bookings\/\d+/);

    // -- Step 3: Verify Payment Summary section is present --
    await expect(page.getByText('Payment Summary')).toBeVisible();
    await expect(page.getByText('Price per ticket')).toBeVisible();
    await expect(page.getByText('Total Paid')).toBeVisible();

    // -- Step 4: Read quantity, per-ticket price, and total paid --
    const ticketsRow = page.getByText('Tickets', { exact: true }).locator('..');
    const qtyText    = (await ticketsRow.locator('span').last().textContent())?.trim() ?? '0';

    const priceRow   = page.getByText('Price per ticket', { exact: true }).locator('..');
    const priceText  = (await priceRow.locator('span').last().textContent())?.trim() ?? '$0';

    const totalText  = (await page.locator('.text-indigo-700').textContent())?.trim() ?? '$0';

    const qty   = parseInt(qtyText, 10);
    const price = parseFloat(priceText.replace(/[$,]/g, ''));
    const total = parseFloat(totalText.replace(/[$,]/g, ''));

    console.log(`Qty: ${qty}, Price per ticket: ${priceText}, Total Paid: ${totalText}`);

    // -- Step 5: Assert total ≈ price × quantity (business rule TC-106) --
    expect(qty).toBe(3);
    expect(price).toBeGreaterThan(0);
    expect(total).toBeCloseTo(price * qty, 0);
  });

});
