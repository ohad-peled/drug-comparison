import {formatCount} from './format.js';
import {sum} from './statistics.js';
import {GROUP_ORDER, capitalize, fillText} from './wording.js';

const GROUPS = ['a', 'b'];
const GRID_STEPS = [1, 2, 5, 10, 20, 25];
const MOST_GRID_STEPS = 4;

/** The entry shown: the chosen one, or the first while nothing is chosen yet or the chosen one is grey (study_specs 2.15). */
function chooseEntry(entry_ids, distribution_entry, locked_filters) {
	return entry_ids.includes(distribution_entry) && !locked_filters.includes(distribution_entry) ? distribution_entry : entry_ids[0];
}

/** Per drug the share of its patients in each category, in percent, from the weights so that matching applies (G3). A drug without patients gets no number. */
function listShares(weights) {
	return weights.map(drug_weights => {
		const total = sum(drug_weights);
		return Array.from(drug_weights, weight => 100 * weight / total);
	});
}

/** The grid lines of the side axis: from 0% to the first line at or above the highest bar. */
function chooseSideAxis(shares) {
	const highest = Math.max(0, ...shares.flat().filter(Number.isFinite));
	const step = GRID_STEPS.find(size => highest / size <= MOST_GRID_STEPS);
	return Array.from({length: Math.max(1, Math.ceil(highest / step)) + 1}, (_, position) => position * step);
}

function toTop(percentage, lines) {
	return 100 * (lines.at(-1) - percentage) / lines.at(-1);
}

function renderOption(entry_id, title, shown_entry, is_locked) {
	return `<option value='${entry_id}'${entry_id === shown_entry ? ' selected' : ''}${is_locked ? ' disabled' : ''}>${title}</option>`;
}

function renderHead(entry_ids, shown_entry, words, values) {
	const {menu_name, tip, entries} = words.distribution;
	const options = entry_ids.map(entry_id => renderOption(entry_id, capitalize(fillText(entries[entry_id].title, values)), shown_entry, words.locked_filters.includes(entry_id)));
	const drugs = [values.A, values.B];
	const legend = GROUP_ORDER.map(group => `<span><span class='swatch bar_${GROUPS[group]}'></span>${drugs[group]}</span>`);
	return `<div class='panel_head'>
			<h2><select aria-label='${menu_name}' aria-describedby='tip' data-tip='${tip}'>${options.join('')}</select></h2>
			<p class='legend'>${legend.join('')}</p>
		</div>`;
}

function renderBar(share, group, lines) {
	return `<div class='bar_${GROUPS[group]}' style='height: ${Number.isFinite(share) ? 100 * share / lines.at(-1) : 0}%'></div>`;
}

/** One category: its bars, its name, and the exact numbers shown when it is pointed at. */
function renderCategory(name, counts, shares, lines, {A, B}, columns) {
	const drugs = [A, B];
	const rows = GROUP_ORDER.map(group => `<tr><th>${drugs[group]}</th><td>${formatCount(counts[group])}</td><td>${formatCount(shares[group])}</td></tr>`);
	const tip = `<table><tr><th>${name}</th><td>${columns.join('</td><td>')}</td></tr>${rows.join('')}</table>`;
	return `<div class='category' tabindex='0' data-tip='${tip}'><div class='bar_pair'>${GROUP_ORDER.map(group => renderBar(shares[group], group, lines)).join('')}</div><p class='note'>${name}</p></div>`;
}

/** How the patients of each drug are spread over the categories of the chosen entry, in percent of the drug's patients (study_specs 2.15). */
export function renderDistribution({distribution}, settings, words) {
	const entry_ids = Object.keys(words.distribution.entries);
	const shown_entry = chooseEntry(entry_ids, settings.distribution_entry, words.locked_filters);
	const values = {...words, A: capitalize(words.A), B: capitalize(words.B)};
	const {patients, weights} = distribution(shown_entry);
	const shares = listShares(weights);
	const lines = chooseSideAxis(shares);
	const categories = words.distribution.entries[shown_entry].categories.map((name, category) => renderCategory(fillText(name, values), patients.map(counts => counts[category]), shares.map(drug_shares => drug_shares[category]), lines, values, words.distribution.columns));
	return `${renderHead(entry_ids, shown_entry, words, values)}
		<div class='bars_grid'>
			<p class='note side_title'>${words.distribution.side_axis}</p>
			<div class='side_axis'>${lines.map(percentage => `<span style='top: ${toTop(percentage, lines)}%'>${percentage}%</span>`).join('')}</div>
			<div class='bars'>
				<svg viewBox='0 0 100 100' preserveAspectRatio='none' aria-hidden='true'>${lines.map(percentage => `<path class='grid_line' d='M0 ${toTop(percentage, lines)}H100'/>`).join('')}</svg>
				${categories.join('')}
			</div>
		</div>`;
}
