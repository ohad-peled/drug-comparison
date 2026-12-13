import {formatCount, formatRate, formatRatio} from './format.js';
import {capitalize, fillText} from './wording.js';

function renderCard(title, number, note) {
	return `<div class='card'><h2>${title}</h2><p class='number'>${number}</p><p class='note'>${note}</p></div>`;
}

export function renderInterval({lower, upper}, words) {
	return fillText(words.interval, {lower: formatRatio(lower), upper: formatRatio(upper)});
}

export function renderKeyNumbers({groups, together, hazard_ratio}, settings, words) {
	return [
		renderCard(words.patients, formatCount(together.patients), words.both_drugs),
		renderCard(words.number_title, formatCount(together.outcomes), words.number_note),
		renderCard(words.rate_title, groups.map(({rate}) => formatRate(rate)).join(' | '), `${capitalize(words.A)} | ${capitalize(words.B)}`),
		renderCard(words.hazard_ratio, formatRatio(hazard_ratio?.estimate), hazard_ratio ? renderInterval(hazard_ratio, words) : words.no_interval),
	].join('');
}
