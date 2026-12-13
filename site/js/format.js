export const MISSING = '-';

function formatNumber(value, decimals) {
	return Number.isFinite(value) ? value.toLocaleString('en-US', {minimumFractionDigits: decimals, maximumFractionDigits: decimals}) : MISSING;
}

export function formatCount(value) {
	return formatNumber(value, 0);
}

export function formatRate(value) {
	return formatNumber(value, 1);
}

export function formatRatio(value) {
	return formatNumber(value, 2);
}

/** A share between 0 and 1 as a percentage. */
export function formatShare(share) {
	return Number.isFinite(share) ? `${formatRate(100 * share)}%` : MISSING;
}
