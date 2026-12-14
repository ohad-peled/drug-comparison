import {MISSING, formatCount, formatRate, formatRatio, formatShare} from './format.js';
import {GROUP_ORDER, capitalize, fillText} from './wording.js';

export function renderNumber(title, number, note) {
	return `<h2>${title}</h2><p class='number'>${number}</p><p class='note'>${note}</p>`;
}

export function describeInterval(ratio, words) {
	return ratio ? fillText(words.interval, {lower: formatRatio(ratio.lower), upper: formatRatio(ratio.upper)}) : words.no_interval;
}

function renderCard(title, number, note) {
	return `<div class='card'>${renderNumber(title, number, note)}</div>`;
}

/** A ratio with half the width of its 95% interval next to it, for example 1.16 &plusmn; 0.13; only '-' without a ratio (study_specs 2.14). The one place that decides how a ratio and its interval are shown. */
export function renderRatio(ratio) {
	return ratio ? `${formatRatio(ratio.estimate)}<span class='plus_minus'> &plusmn; ${formatRatio((ratio.upper - ratio.lower) / 2)}</span>` : MISSING;
}

/** The size of the difference in risk, for example 'Glipizide: 14% higher risk', from the unrounded relative risk; nothing without one. */
function describeRisk(ratio, words) {
	if (!ratio) {
		return '';
	}
	const percent = Math.round(Math.abs(100 * (ratio.estimate - 1)));
	const text = percent === 0 ? words.same_risk : ratio.estimate > 1 ? words.higher_risk : words.lower_risk;
	return capitalize(fillText(text, {...words, percent}));
}

function renderRelativeRisk({shares, ratio}, words) {
	const tip = fillText(words.relative_risk_tip, {...words, interval: describeInterval(ratio, words), share_b: formatShare(shares[1]), share_a: formatShare(shares[0])});
	return `<div class='card' data-tip='${tip}'>${renderNumber(fillText(words.relative_risk, words), renderRatio(ratio), describeRisk(ratio, words))}</div>`;
}

export function renderKeyNumbers({groups, together, relative_risk}, settings, words) {
	return [
		renderCard(words.patients, formatCount(together.patients), words.both_drugs),
		renderCard(words.number_title, formatCount(together.outcomes), words.number_note),
		renderCard(words.rate_title, GROUP_ORDER.map(group => formatRate(groups[group].rate)).join(' | '), `${capitalize(words.B)} | ${capitalize(words.A)}`),
		renderRelativeRisk(relative_risk, words),
	].join('');
}
