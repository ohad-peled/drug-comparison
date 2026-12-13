import {formatCount, formatRate, formatRatio, formatShare} from './format.js';
import {capitalize, fillText} from './wording.js';

export function renderNumber(title, number, note) {
	return `<h2>${title}</h2><p class='number'>${number}</p><p class='note'>${note}</p>`;
}

export function describeInterval(ratio, words) {
	return ratio ? fillText(words.interval, {lower: formatRatio(ratio.lower), upper: formatRatio(ratio.upper)}) : words.no_interval;
}

function renderCard(title, number, note) {
	return `<div class='card'>${renderNumber(title, number, note)}</div>`;
}

function renderRelativeRisk({shares, ratio}, words) {
	const note = `${describeInterval(ratio, words)}<br>${shares.map(formatShare).join(' | ')}`;
	return `<div class='card' data-tip='${fillText(words.relative_risk_tip, words)}'>${renderNumber(fillText(words.relative_risk, words), formatRatio(ratio?.estimate), note)}</div>`;
}

export function renderKeyNumbers({groups, together, relative_risk}, settings, words) {
	return [
		renderCard(words.patients, formatCount(together.patients), words.both_drugs),
		renderCard(words.number_title, formatCount(together.outcomes), words.number_note),
		renderCard(words.rate_title, groups.map(({rate}) => formatRate(rate)).join(' | '), `${capitalize(words.A)} | ${capitalize(words.B)}`),
		renderRelativeRisk(relative_risk, words),
	].join('');
}
