// Approved DZ Rewards economics for NEW Offerwall.GG credits only.
// Reversals never use this file: they replay the points stored with the credit.
export const POINTS_PER_USD = 10_000;
export const USER_SHARE_PERCENT = 40;

const USER_POINTS_PER_USD = (POINTS_PER_USD * USER_SHARE_PERCENT) / 100;
const USD_DECIMALS = 12;
const USD_SCALE = 10n ** BigInt(USD_DECIMALS);

// Returns the payout as a BigInt scaled by 10^12, or null when it is not a
// finite, nonnegative plain decimal. BigInt keeps 0.07-style values from
// drifting below a whole point before rounding down.
function parsePayoutUsd(value) {
  let text = value;
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    // JSON numbers this small print as "5e-7" and are worth less than a point.
    text = value < 1e-6 ? "0" : String(value);
  }
  if (typeof text !== "string" || !/^\d{1,9}(?:\.\d{1,12})?$/.test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole + fraction.padEnd(USD_DECIMALS, "0"));
}

// Whole points owed to the user, rounded down because withdrawals only accept
// whole points. Returns null for an invalid payout.
export function userPointsForPayout(payoutUsd) {
  const scaled = parsePayoutUsd(payoutUsd);
  if (scaled === null) return null;
  const points = (scaled * BigInt(USER_POINTS_PER_USD)) / USD_SCALE;
  return points <= 2_147_483_647n ? Number(points) : null;
}

// Estimated user points for an offer listing. `reward` is in the placement's
// own currency at 100% of our revenue, so `perUsd` converts it back to USD.
// Returns null when it cannot be converted, so the UI never shows the raw value.
export function userPointsForOffer({ reward, rewardPer }, perUsd) {
  const amount = Number(reward ?? NaN);
  const rate = Number(perUsd ?? NaN);
  if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(rate) || rate <= 0) return null;
  const points = (amount * USER_POINTS_PER_USD) / rate;
  // `rewardPer` marks a rate per unit spent or earned, which can be below 1.
  const precision = rewardPer ? 10_000 : 1;
  return Math.floor(points * precision + 1e-6) / precision;
}

// USD amount displayed to the user: only their 40% share, never the partner's gross reward.
export function userUsdForOffer({ reward }, perUsd) {
  const amount = Number(reward ?? NaN);
  const rate = Number(perUsd ?? NaN);
  if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(rate) || rate <= 0) return null;
  const value = (amount / rate) * (USER_SHARE_PERCENT / 100);
  return Math.round((value + Number.EPSILON) * 10000) / 10000;
}
