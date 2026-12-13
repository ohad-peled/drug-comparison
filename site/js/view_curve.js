import {formatCount, formatRate} from './format.js';
import {capitalize, fillText} from './wording.js';

const GROUPS = ['a', 'b'];
const GRID_STEPS = [1, 2, 5, 10, 20, 25];
const MOST_GRID_STEPS = 4;
const DAYS_WITH_LIMIT = [0, 90, 180, 270, 365];
const DAYS_WITHOUT_LIMIT = [0, 365, 730, 1095];

/** The last day of the bottom axis: the follow-up limit, or the last day anyone is followed (study_specs 2.10). */
export function lastAxisDay({curve}, {follow_up_days}) {
	return follow_up_days || Math.max(1, curve.followed[0].length - 1);
}

/** The side axis ends at the first whole grid line below the lowest curve, in percent. */
function chooseSideAxis({survival}) {
	const lowest = 100 * Math.min(...survival.map(shares => shares.at(-1)));
	const step = GRID_STEPS.find(size => (100 - lowest) / size <= MOST_GRID_STEPS);
	const bottom = Math.max(0, (Math.ceil(lowest / step) - 1) * step);
	return {bottom, lines: Array.from({length: (100 - bottom) / step + 1}, (_, position) => 100 - position * step)};
}

function drawPath(followed, shares, last_day, bottom) {
	const last_followed_day = followed.findLastIndex(patients => patients > 0);
	const toX = day => (100 * day / last_day).toFixed(3);
	const toY = share => (100 * (100 - 100 * share) / (100 - bottom)).toFixed(3);
	const steps = Array.from(shares.subarray(1, last_followed_day + 1), (share, position) => share === shares[position] ? '' : `H${toX(position + 1)}V${toY(share)}`);
	return last_followed_day < 0 ? '' : `M0 0${steps.join('')}H${toX(last_followed_day)}`;
}

function renderLine(group, path) {
	return `<path class='line_${group}' d='${path}'/>`;
}

function renderSample(group) {
	return `<svg class='sample' viewBox='0 0 34 8' aria-hidden='true'>${renderLine(group, 'M0 4H34')}</svg>`;
}

function renderLegend(words) {
	return `<p class='legend'>${[words.A, words.B].map((drug, group) => `<span>${renderSample(GROUPS[group])}${capitalize(drug)}</span>`).join('')}</p>`;
}

function renderAcross(days, last_day, describe) {
	return `<div class='across'>${days.map(day => `<span style='left: ${100 * day / last_day}%'>${describe(day)}</span>`).join('')}</div>`;
}

function renderFollowed(followed, days, last_day, words) {
	return [words.A, words.B].map((drug, group) => `<span class='row_name'>${capitalize(drug)}</span>${renderAcross(days, last_day, day => formatCount(followed[group][day] ?? 0))}`).join('');
}

function renderPlot({survival, followed}, {bottom, lines}, last_day, words) {
	const toTop = percentage => 100 * (100 - percentage) / (100 - bottom);
	return `<div class='side_axis'>${lines.map(percentage => `<span style='top: ${toTop(percentage)}%'>${percentage}%</span>`).join('')}</div>
		<div class='plot'>
			<svg viewBox='0 0 100 100' preserveAspectRatio='none' aria-hidden='true'>
				${lines.map(percentage => `<path class='grid_line' d='M0 ${toTop(percentage)}H100'/>`).join('')}
				${survival.map((shares, group) => renderLine(GROUPS[group], drawPath(followed[group], shares, last_day, bottom))).join('')}
			</svg>
			<div class='day_line' hidden></div>
			<input type='range' class='day_choice' min='0' max='${last_day}' value='0' aria-label='${words.curve_title}'>
		</div>`;
}

export function renderCurve(result, settings, words) {
	const last_day = lastAxisDay(result, settings);
	const days = (settings.follow_up_days ? DAYS_WITH_LIMIT : DAYS_WITHOUT_LIMIT).filter(day => day <= last_day);
	const side_axis = chooseSideAxis(result.curve);
	return `<div class='panel_head'><h2>${words.curve_title}</h2><span class='note'>${side_axis.bottom > 0 ? fillText(words.side_axis, {percentage: side_axis.bottom}) : ''}</span>${renderLegend(words)}</div>
		<div class='curve_grid'>
			${renderPlot(result.curve, side_axis, last_day, words)}
			<span></span>${renderAcross(days, last_day, formatCount)}
			<span class='note'>${words.still_followed}</span><span class='note axis_title'>${words.bottom_axis}</span>
			${renderFollowed(result.curve.followed, days, last_day, words)}
		</div>`;
}

/** The exact numbers of one day, shown when the visitor points at the curve. */
export function renderCurveDay({curve}, words, day) {
	const rows = [words.A, words.B].map((drug, group) => `<tr><th>${renderSample(GROUPS[group])}${capitalize(drug)}</th><td>${formatRate(100 * (curve.survival[group][day] ?? curve.survival[group].at(-1)))}%</td><td>${formatCount(curve.followed[group][day] ?? 0)}</td></tr>`);
	return `<table><tr><th>${words.day} ${formatCount(day)}</th><td></td><td>${words.still_followed}</td></tr>${rows.join('')}</table>`;
}
