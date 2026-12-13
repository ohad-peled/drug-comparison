import {DESIGN_STEPS, SETTINGS_OFF} from './steps.js';
import {capitalize} from './wording.js';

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

/** The four choices and the swap button. */
export function renderQuestion(diseases, {frame, outcomes}) {
	return `${renderChoice('disease', frame.disease, diseases.map(({id, label}) => [id, label]), frame.choose)}
		${renderChoice('drug_a', frame.drug_a, [], frame.choose)}
		<button type='button' id='swap'>${frame.swap}</button>
		${renderChoice('drug_b', frame.drug_b, [], frame.choose)}
		${renderChoice('outcome', frame.outcome, Object.entries(outcomes).map(([id, {in_list}]) => [id, in_list]), frame.choose)}`;
}

function renderValue(setting_name, filter_name, filter_values) {
	return `<select name='${setting_name}' aria-label='${filter_name}'>${renderOptions(filter_values[setting_name])}</select>`;
}

/** One switch. A value that is part of the name (365 days history) is chosen inside the name; other values show next to the name while the filter is on. */
function renderFilter(filter_id, {name}, filter_values) {
	const setting_names = DESIGN_STEPS.find(step => step.id === filter_id).setting_names.filter(setting_name => typeof SETTINGS_OFF[setting_name] !== 'boolean');
	const plain_name = name.replace(/\[\w+\] /, '');
	const values = setting_names.map(setting_name => renderValue(setting_name, plain_name, filter_values));
	const label = name === plain_name ? name : name.replace(/\[\w+\]/, values[0]);
	const values_after = name === plain_name && values.length > 0 ? `<span class='values'>${values.join(' - ')}</span>` : '';
	return `<div class='filter'><label><input type='checkbox' name='${filter_id}'>${label}</label>${values_after}<button type='button' class='question_mark' id='help_${filter_id}'>?</button></div>`;
}

export function renderFilters({frame, filters, filter_values}) {
	return `<button type='button' id='recommended' data-tip='${frame.recommended_tip}'>${frame.recommended}</button>
		<button type='button' id='all_off'>${frame.all_off}</button>
		${Object.entries(filters).map(([filter_id, filter]) => renderFilter(filter_id, filter, filter_values)).join('')}`;
}
