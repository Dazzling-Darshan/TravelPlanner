/**
 * Calculates the required token commitment deposit for joining a trip.
 * 
 * Smart Rule for Organiser Trips with Fixed Prices:
 * - If the trip has an organiser-set price (price > 0), the token amount is 10% of the price,
 *   rounded to the nearest ₹50 (minimum ₹500).
 * 
 * Tiered Rule for Budget Tiers (when price is not fixed):
 * - Budget / Cheap: ₹1,000
 * - Standard / Moderate: ₹2,000
 * - Luxury: ₹5,000
 */
export function calculateTokenAmount(trip) {
  if (!trip) {
    return {
      amount: 2000,
      formattedAmount: '2,000',
      label: 'Standard Reservation Token',
      detail: 'Standard seat commitment deposit',
      isOrganiserFixed: false
    };
  }

  const customToken = Number(trip.tokenAmount || 0);
  const fixedPrice = Number(trip.price || 0);

  // 0. Explicit Custom Token Override set by Organiser
  if (customToken > 0) {
    return {
      amount: customToken,
      formattedAmount: customToken.toLocaleString('en-IN'),
      label: 'Organiser Set Token Deposit',
      detail: fixedPrice > 0
        ? `Fixed deposit set by organiser for ₹${fixedPrice.toLocaleString('en-IN')} package`
        : 'Fixed seat commitment deposit set by organiser',
      fullPrice: fixedPrice > 0 ? fixedPrice.toLocaleString('en-IN') : null,
      isOrganiserFixed: fixedPrice > 0,
      isCustomToken: true
    };
  }

  // 1. Smart Rule: 10% of Organiser fixed package price
  if (fixedPrice > 0) {
    const rawToken = Math.round((fixedPrice * 0.1) / 50) * 50;
    const token = Math.max(500, rawToken);
    return {
      amount: token,
      formattedAmount: token.toLocaleString('en-IN'),
      label: '10% Advance Token Deposit',
      detail: `10% advance deposit for ₹${fixedPrice.toLocaleString('en-IN')} package`,
      fullPrice: fixedPrice.toLocaleString('en-IN'),
      isOrganiserFixed: true
    };
  }

  // 2. Tiered Rule based on trip budget
  const budget = String(trip.budget || '').toLowerCase();
  if (budget.includes('cheap') || budget.includes('budget')) {
    return {
      amount: 1000,
      formattedAmount: '1,000',
      label: 'Budget Reservation Token',
      detail: 'Standard seat deposit for Budget tier trip',
      isOrganiserFixed: false
    };
  }

  if (budget.includes('luxury')) {
    return {
      amount: 5000,
      formattedAmount: '5,000',
      label: 'Luxury Reservation Token',
      detail: 'Premium seat deposit for Luxury tier trip',
      isOrganiserFixed: false
    };
  }

  // Default: Standard
  return {
    amount: 2000,
    formattedAmount: '2,000',
    label: 'Standard Reservation Token',
    detail: 'Standard seat deposit for trip',
    isOrganiserFixed: false
  };
}

