import {capitalize, plainName} from './wording.js';

function renderOptions(options) {
	return options.map(([value, label]) => `<option value='${value}'>${label}</option>`).join('');
}

function renderChoice(name, label, options, choose) {
	return `<label class='choice'>${label}<select name='${name}'>${renderOptions([['', choose], ...options])}</select></label>`;
}

/** The drug list of a disease, with the note of a drug that is also used for something else. */
export function renderDrugOptions(study, {choose}) {
	return renderOptions([['', choose], ...study.drugs.map(({id, label, note}) => [id, capitalize(label) + (note ? ` (${note})` : '')])]);
}

/** The four choices. */
export function renderQuestion(diseases, {frame, outcomes}) {
	return `${renderChoice('disease', frame.disease, diseases.map(({id, label}) => [id, label]), frame.choose)}
		${renderChoice('drug_b', frame.drug_b, [], frame.choose)}
		${renderChoice('drug_a', frame.drug_a, [], frame.choose)}
		${renderChoice('outcome', frame.outcome, Object.entries(outcomes).map(([id, {in_list}]) => [id, in_list]), frame.choose)}`;
}

function renderValue(setting_name, filter_name, filter_values) {
	return `<select name='${setting_name}' aria-label='${filter_name}'>${renderOptions(filter_values[setting_name])}</select>`;
}

/** One tile: the switch and the name, with a menu in the place of each [setting] of the name. The menus are always shown. */
function renderFilter(filter_id, {name}, filter_values) {
	const label = name.replace(/\[(\w+)\]/g, (_, setting_name) => renderValue(setting_name, plainName(name), filter_values));
	return `<div class='filter'><label><input type='checkbox' name='${filter_id}' aria-describedby='tip'>${label}</label></div>`;
}

export function renderFilters({filters, filter_values}) {
	return Object.entries(filters).map(([filter_id, filter]) => renderFilter(filter_id, filter, filter_values)).join('');
}
