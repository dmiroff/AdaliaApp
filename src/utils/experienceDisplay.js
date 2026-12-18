/* global BigInt */
export function formatExperienceProgress(experience, required, mode) {
  const numeric = `${experience ?? 0} / ${required ?? "—"}`;
  if (mode !== "percent") return numeric;

  try {
    const current = BigInt(experience ?? 0);
    const next = BigInt(required ?? 0);
    if (current < 0n || next <= 0n) return numeric;

    // Match the game bot: truncate progress to thousandths of a percent.
    const units = current * 100000n / next;
    if (current > 0n && units === 0n) return "<0,001%";
    const decimals = String(units % 1000n).padStart(3, "0").replace(/0+$/, "");
    return decimals ? `${units / 1000n},${decimals}%` : `${units / 1000n}%`;
  } catch {
    return numeric;
  }
}
