import {formatCount, formatRate} from './format.js';
import {capitalize} from './wording.js';

export function renderNumber(title, number, note) {
	return `<h2>${title}</h2><p class='number'>${number}</p><p class='note'>${note}</p>`;
}

function renderCard(title, number, note) {
	return `<div class='card'>${renderNumber(title, number, note)}</div>`;
}

export function renderKeyNumbers({groups, together}, settings, words) {
	return [
		renderCard(words.patients, formatCount(together.patients), words.both_drugs),
		renderCard(words.number_title, formatCount(together.outcomes), words.number_note),
		renderCard(words.rate_title, groups.map(({rate}) => formatRate(rate)).join(' | '), `${capitalize(words.A)} | ${capitalize(words.B)}`),
	].join('');
}
