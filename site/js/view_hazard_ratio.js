import {formatRatio} from './format.js';
import {capitalize, fillText} from './wording.js';

const SMALLEST_HALF_WIDTH = Math.log(2);
const ROOM_FOR_NUMBERS = 1.5;

function chooseSentence(hazard_ratio, words) {
	if (!hazard_ratio) {
		return words.no_hazard_ratio;
	}
	if (hazard_ratio.lower <= 1 && hazard_ratio.upper >= 1) {
		return words.no_clear_difference;
	}
	return hazard_ratio.estimate > 1 ? words.outcome_sooner : words.outcome_later;
}

/** The interval on an axis where half as fast and twice as fast are equally far from 1. */
function renderIntervalLine({estimate, lower, upper}) {
	const half_width = Math.max(SMALLEST_HALF_WIDTH, ROOM_FOR_NUMBERS * Math.max(-Math.log(lower), Math.log(upper)));
	const [middle, start, end] = [estimate, lower, upper].map(ratio => 50 + 50 * Math.log(ratio) / half_width);
	return `<div class='interval' style='left: ${start}%; width: ${end - start}%'><span class='lower'>${formatRatio(lower)}</span><span class='upper'>${formatRatio(upper)}</span></div>
		<div class='estimate' style='left: ${middle}%'><b>${formatRatio(estimate)}</b></div>`;
}

export function renderHazardRatio({hazard_ratio}, settings, words) {
	const names = {B: words.B, A: words.A, outcome: words.outcome};
	return `<h2>${capitalize(fillText(words.hazard_ratio_title, names))}</h2>
		<p class='sentence'>${capitalize(fillText(chooseSentence(hazard_ratio, words), names))}</p>
		<div class='ratio_plot'>${hazard_ratio ? renderIntervalLine(hazard_ratio) : ''}</div>
		<p class='ratio_axis note'><span>${words.later}</span><span>1</span><span>${words.sooner}</span></p>`;
}
