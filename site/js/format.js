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
