import test from "node:test";
import assert from "node:assert/strict";
import { userPointsForOffer, userPointsForPayout, userUsdForOffer } from "../lib/reward-policy.js";

test("credits 40% of payoutUsd at 10,000 points per USD, rounded down", () => {
  for (const [payout, points] of [
    [0.084, 336], ["0.084", 336], ["0.084000", 336], [1, 4000], ["1.750000", 7000],
    [0.07, 280], [0.29, 1160], [0.0003, 1], ["0.000499", 1], ["0.00025", 1], ["0.000249", 0]
  ]) assert.equal(userPointsForPayout(payout), points, `payoutUsd ${payout}`);
});

test("treats a zero payout as valid and worth nothing", () => {
  for (const payout of [0, "0", "0.000000", 5e-7]) assert.equal(userPointsForPayout(payout), 0);
});

test("rejects invalid, negative and non-finite payouts", () => {
  for (const payout of [
    -0.084, "-0.084", -5e-7, NaN, Infinity, "NaN", "Infinity", "", " ", "abc", "1e3", "0x10",
    "1,5", "1.", ".5", "{payoutUsd}", null, undefined, true, {}, [1], 1e21, "999999999"
  ]) assert.equal(userPointsForPayout(payout), null, `payoutUsd ${String(payout)}`);
});

test("shows offers at the user's share whatever the placement's currency rate is", () => {
  assert.equal(userPointsForOffer({ reward: 840 }, 10000), 336);
  assert.equal(userPointsForOffer({ reward: 336 }, 4000), 336);
  assert.equal(userPointsForOffer({ reward: 23.1 }, 70), 1320);
  assert.equal(userPointsForOffer({ reward: 1.5, rewardPer: "ZER" }, 10000), 0.6);
  for (const rate of [undefined, null, 0, -1, "x"]) assert.equal(userPointsForOffer({ reward: 1 }, rate), null);
  assert.equal(userPointsForOffer({ reward: null }, 10000), null);
});


test("shows only the user's 40% USD share for an offer", () => {
  assert.equal(userUsdForOffer({ reward: 1 }, 1), 0.4);
  assert.equal(userUsdForOffer({ reward: 5 }, 1), 2);
  assert.equal(userUsdForOffer({ reward: 840 }, 10000), 0.0336);
  assert.equal(userUsdForOffer({ reward: 1.5 }, 10000), 0.0001);
  for (const rate of [undefined, null, 0, -1, "x"]) assert.equal(userUsdForOffer({ reward: 1 }, rate), null);
  assert.equal(userUsdForOffer({ reward: null }, 1), null);
});
