import assert from "node:assert/strict";
import test from "node:test";
import {
  BookingError,
  blocksGuest,
  breakfastUpdate,
  canCancel,
  hasStayConflict,
  orderLines,
  quoteStay,
  toStayDay,
} from "./booking-rules.js";

const cabin1 = {
  id: 1,
  type: "cabin",
  regularPrice: 3000,
  discount: 10,
  maxCapacity: 3,
};
const cabin2 = {
  id: 2,
  type: "cabin",
  regularPrice: 2000,
  discount: 0,
  maxCapacity: 3,
};
const room3 = {
  id: 3,
  type: "room",
  regularPrice: 1500,
  discount: null,
  maxCapacity: 2,
};
const stay = {
  startDate: "2027-03-10",
  endDate: "2027-03-13",
  extraGuestPrice: 500,
};

test("a stay day is the calendar day in India, however it was stored", () => {
  assert.equal(toStayDay("2027-03-10"), "2027-03-10");
  assert.equal(toStayDay("2027-03-10T00:00:00"), "2027-03-10");
  assert.equal(toStayDay("2027-03-10T00:00:00+00:00"), "2027-03-10");
  // Midnight in India, saved by the old package form
  assert.equal(toStayDay("2027-03-09T18:30:00.000Z"), "2027-03-10");
  assert.equal(toStayDay("2027-03-09T18:30:00"), "2027-03-10");
  assert.equal(toStayDay("nonsense"), null);
  assert.equal(toStayDay("2027-02-31"), null);
  assert.equal(toStayDay(""), null);
});

test("overlapping confirmed, checked-in, blocked and travel-site stays conflict", () => {
  for (const status of ["confirmed", "checked-in", "blocked"]) {
    const booked = [{ startDate: "2027-03-12", endDate: "2027-03-15", status }];
    assert.equal(hasStayConflict(booked, "2027-03-10", "2027-03-13", 7), true);
  }
});

test("guests can arrive on a checkout day and leave on an arrival day", () => {
  const booked = [
    { startDate: "2027-03-08", endDate: "2027-03-10", status: "confirmed" },
    { startDate: "2027-03-13", endDate: "2027-03-15", status: "confirmed" },
  ];
  assert.equal(hasStayConflict(booked, "2027-03-10", "2027-03-13", 7), false);
});

test("an unconfirmed request only blocks the guest who made it", () => {
  const booked = [
    {
      startDate: "2027-03-10",
      endDate: "2027-03-13",
      status: "unconfirmed",
      guestId: 7,
    },
  ];
  assert.equal(hasStayConflict(booked, "2027-03-10", "2027-03-13", "7"), true);
  assert.equal(hasStayConflict(booked, "2027-03-10", "2027-03-13", 8), false);
});

test("the price covers every night, with the discount applied", () => {
  const quote = quoteStay({ ...stay, units: [cabin1], numGuests: 2 });
  assert.equal(quote.numNights, 3);
  assert.equal(quote.totalPrice, 2700 * 3);
  assert.deepEqual(quote.units, [
    { id: 1, type: "cabin", pricePerNight: 2700, isFull: false },
  ]);
});

test("a third guest in a cabin is charged for every night", () => {
  const quote = quoteStay({ ...stay, units: [cabin1], numGuests: 3 });
  assert.equal(quote.totalPrice, (2700 + 500) * 3);
  assert.equal(quote.units[0].isFull, true);
});

test("a package adds up all its units and extra guests", () => {
  const quote = quoteStay({
    ...stay,
    units: [room3, cabin1, cabin2],
    numGuests: 7,
  });
  assert.equal(quote.totalPrice, (1500 + 2700 + 2000 + 500) * 3);
  assert.deepEqual(
    quote.units.map((u) => u.isFull),
    [false, true, false],
  );
});

test("the extra bed goes to the cabin the guest saw it on", () => {
  const quote = quoteStay({
    ...stay,
    units: [cabin1, cabin2],
    numGuests: 5,
    fullCabinIds: [2],
  });
  assert.deepEqual(
    quote.units.map((u) => u.isFull),
    [false, true],
  );
});

test("impossible stays are refused", () => {
  const refuse = (over) =>
    assert.throws(() =>
      quoteStay({ ...stay, units: [cabin1], numGuests: 2, ...over }),
    );
  refuse({ numGuests: 4 });
  refuse({ numGuests: 0 });
  refuse({ numGuests: 1.5 });
  refuse({ numGuests: Number.NaN });
  refuse({ units: [room3], numGuests: 3 });
  refuse({ units: [] });
  refuse({ endDate: "2027-03-10" });
  refuse({ startDate: "2027-03-14" });
  refuse({ startDate: null });
});

test("breakfast is charged for every guest and night", () => {
  const booking = {
    numGuests: 2,
    hasBreakfast: false,
    numNights: 3,
    extrasPrice: 0,
    totalPrice: 8100,
  };
  assert.deepEqual(breakfastUpdate(booking, true, 225), {
    hasBreakfast: true,
    extrasPrice: 1350,
    totalPrice: 9450,
  });
  const withBreakfast = {
    ...booking,
    hasBreakfast: true,
    extrasPrice: 1350,
    totalPrice: 9450,
  };
  assert.deepEqual(breakfastUpdate(withBreakfast, false, 225), {
    hasBreakfast: false,
    extrasPrice: 0,
    totalPrice: 8100,
  });
  assert.deepEqual(breakfastUpdate(withBreakfast, true, 300), {});
});

test("food orders use menu prices, not submitted ones", () => {
  const menu = [
    { id: 1, price: 120 },
    { id: 2, price: 80 },
  ];
  const { lines, totalPrice } = orderLines(menu, [
    { menuItemId: 1, quantity: 2, unitPrice: 1 },
    { menuItemId: 2, quantity: 1, unitPrice: 1 },
  ]);
  assert.equal(totalPrice, 320);
  assert.deepEqual(lines[0], { menuItemId: 1, quantity: 2, unitPrice: 120 });
  for (const item of [
    { menuItemId: 9, quantity: 1 },
    { menuItemId: 1, quantity: -1 },
    { menuItemId: 1, quantity: 0.5 },
  ])
    assert.throws(() => orderLines(menu, [item]));
  assert.throws(() => orderLines(menu, []));
});

test("a stay cannot start in the past", () => {
  const quote = (startDate, endDate) => () =>
    quoteStay({
      ...stay,
      units: [room3],
      numGuests: 2,
      startDate,
      endDate,
      today: "2026-12-30",
    });
  assert.throws(quote("2026-12-29", "2026-12-31"), /valid check-in/);
  assert.doesNotThrow(quote("2026-12-30", "2026-12-31"));
});

test("a stay must respect the minimum and maximum length", () => {
  const quote = (endDate) => () =>
    quoteStay({
      ...stay,
      units: [room3],
      numGuests: 2,
      startDate: "2027-01-10",
      endDate,
      minNights: 2,
      maxNights: 5,
    });
  assert.throws(quote("2027-01-11"), /between 2 and 5 nights/);
  assert.throws(quote("2037-01-11"), /between 2 and 5 nights/);
  assert.doesNotThrow(quote("2027-01-12"));
});

test("a date with an unusual year is not a valid day", () => {
  assert.equal(toStayDay("+012027-01-01T00:00:00Z"), null);
});

test("another guest's unconfirmed request does not block a guest", () => {
  const request = { status: "unconfirmed", guestId: 7 };
  assert.equal(blocksGuest(request, 8), false);
  assert.equal(blocksGuest(request, undefined), false);
  assert.equal(blocksGuest(request, 7), true);
  assert.equal(blocksGuest({ status: "confirmed", guestId: 7 }, 8), true);
});

test("breakfast cannot be removed once the guest has checked in", () => {
  for (const status of ["checked-in", "checked-out"]) {
    const booking = {
      status,
      numGuests: 2,
      hasBreakfast: true,
      extrasPrice: 450,
      totalPrice: 8550,
    };
    assert.throws(() => breakfastUpdate(booking, false, 225), BookingError);
    assert.deepEqual(breakfastUpdate(booking, true, 225), {});
  }
});

test("a stay can be cancelled only before check-in and over 7 days ahead", () => {
  const today = "2027-03-01";
  const booking = { status: "confirmed", startDate: "2027-03-09" };
  assert.equal(canCancel(booking, today), true);
  assert.equal(canCancel({ ...booking, status: "unconfirmed" }, today), true);
  assert.equal(
    canCancel({ ...booking, startDate: "2027-03-08" }, today),
    false,
  );
  assert.equal(canCancel({ ...booking, status: "checked-in" }, today), false);
  assert.equal(canCancel({ ...booking, status: "checked-out" }, today), false);
});
