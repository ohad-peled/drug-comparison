import {formatRatio} from './format.js';
import {renderNumber} from './view_key_numbers.js';
import {capitalize, fillText} from './wording.js';

const SMALLEST_HALF_WIDTH = Math.log(2);
const ROOM_AROUND_INTERVAL = 1.1;

function chooseSentence(hazard_ratio, words) {
	if (!hazard_ratio) {
		return words.no_hazard_ratio;
	}
	if (hazard_ratio.lower <= 1 && hazard_ratio.upper >= 1) {
		return words.no_clear_difference;
	}
	return hazard_ratio.estimate > 1 ? words.outcome_sooner : words.outcome_later;
}

function describeInterval({lower, upper}, words) {
	return fillText(words.interval, {lower: formatRatio(lower), upper: formatRatio(upper)});
}

/** The interval on an axis where half as fast and twice as fast are equally far from 1. */
function renderIntervalLine({estimate, lower, upper}) {
	const half_width = Math.max(SMALLEST_HALF_WIDTH, ROOM_AROUND_INTERVAL * Math.max(-Math.log(lower), Math.log(upper)));
	const [middle, start, end] = [estimate, lower, upper].map(ratio => 50 + 50 * Math.log(ratio) / half_width);
	return `<div class='interval' style='left: ${start}%; width: ${end - start}%'></div><div class='dot' style='left: ${middle}%'></div>`;
}

export function renderHazardRatio({hazard_ratio}, settings, words) {
	const names = {B: words.B, A: words.A, outcome: words.outcome};
	return `<div>${renderNumber(words.hazard_ratio, formatRatio(hazard_ratio?.estimate), hazard_ratio ? describeInterval(hazard_ratio, words) : words.no_interval)}</div>
		<div class='ratio_graph'>
			<p class='sentence'>${capitalize(fillText(chooseSentence(hazard_ratio, words), names))}</p>
			<div class='ratio_plot' role='img' aria-label='${capitalize(fillText(words.hazard_ratio_title, names))}'>${hazard_ratio ? renderIntervalLine(hazard_ratio) : ''}</div>
			<p class='ratio_axis note'><span>${words.later}</span><span>1</span><span>${words.sooner}</span></p>
		</div>`;
}
