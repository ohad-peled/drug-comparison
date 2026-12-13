import {formatCount} from './format.js';
import {describeStep} from './wording.js';

function renderStep({id, removed, left}, position, first_left, settings, words) {
	const share = first_left > 0 ? 100 * left / first_left : 0;
	return `<li style='--share: ${share}%'><span>${describeStep(id, settings, words)}</span><span class='note'>${position > 0 ? formatCount(0 - removed) : ''}</span><b>${formatCount(left)}</b></li>`;
}

/** Patients left after each rule and filter that is on, and how many each removes. The first line is where the study starts. */
export function renderFunnel({funnel}, settings, words) {
	return `<h2>${words.funnel_title}</h2><ol>${funnel.map((step, position) => renderStep(step, position, funnel[0].left, settings, words)).join('')}</ol>`;
}
