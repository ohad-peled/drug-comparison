import {DESIGN_STEPS, SETTINGS_OFF, recommendedSettings} from './steps.js';
import {capitalize, fillText} from './wording.js';

const FILTERS = DESIGN_STEPS.filter(step => step.setting_names);
const QUESTION = ['disease', 'drug_a', 'drug_b', 'outcome'];

function isSwitchOnly(setting_name) {
	return typeof SETTINGS_OFF[setting_name] === 'boolean';
}

function readValue(form, setting_name) {
	const {value} = form.elements[setting_name];
	return typeof SETTINGS_OFF[setting_name] === 'number' ? Number(value) : value;
}

function readFilter(form, {id, setting_names}) {
	const is_on = form.elements[id].checked;
	return setting_names.map(name => [name, is_on ? isSwitchOnly(name) || readValue(form, name) : SETTINGS_OFF[name]]);
}

/** The present choices as one settings object; a choice that is not made yet is an empty text. */
export function readSettings(form) {
	const question = QUESTION.map(name => [name, form.elements[name].value]);
	return Object.fromEntries([...question, ...FILTERS.flatMap(filter => readFilter(form, filter))]);
}

export function isQuestionComplete(settings) {
	return QUESTION.every(name => settings[name] !== '');
}

function writeFilter(form, {id, setting_names}, is_on, study) {
	const standard = {...SETTINGS_OFF, ...recommendedSettings(study)};
	form.elements[id].checked = is_on;
	setting_names.filter(name => !isSwitchOnly(name)).forEach(name => {
		form.elements[name].value = standard[name];
	});
}

/** Switch on F1 to F5 with the standard values of the disease; the other filters stay as they are. */
export function switchOnRecommended(form, study) {
	const recommended_names = Object.keys(recommendedSettings(study));
	FILTERS.filter(filter => filter.setting_names.every(name => recommended_names.includes(name))).forEach(filter => writeFilter(form, filter, true, study));
}

export function switchAllOff(form, study) {
	FILTERS.forEach(filter => writeFilter(form, filter, false, study));
}

export function writeStandardHistory(form, study) {
	form.elements.history_days.value = study.standard_history_days;
}

function keepRangeInOrder(form, changed, [first_name, last_name]) {
	const [first, last] = [form.elements[first_name], form.elements[last_name]];
	if (Number(first.value) > Number(last.value)) {
		[first, last].forEach(select => {
			select.value = changed.value;
		});
	}
}

/** The filter that a switch or a value belongs to; nothing for the other choices. */
export function findFilter(control_name) {
	return FILTERS.find(({id, setting_names}) => id === control_name || setting_names.includes(control_name));
}

/** After a change by the visitor: a filter switched off goes back to its standard value, choosing a value switches its filter on, and a range never runs backwards. */
export function followChange(form, changed, study) {
	const filter = findFilter(changed.name);
	if (filter?.id === changed.name && !changed.checked) {
		writeFilter(form, filter, false, study);
	}
	if (filter?.setting_names.includes(changed.name)) {
		form.elements[filter.id].checked = true;
		filter.setting_names.length === 2 && keepRangeInOrder(form, changed, filter.setting_names);
	}
}

function forbidSameDrug(form) {
	[['drug_a', 'drug_b'], ['drug_b', 'drug_a']].forEach(([name, other_name]) => {
		Array.from(form.elements[name].options).forEach(option => {
			option.disabled = option.value !== '' && option.value === form.elements[other_name].value;
		});
	});
}

/** The text shown when the element is pointed at; an empty text shows nothing. */
function writeTip(element, text) {
	if (text) {
		element.dataset.tip = text;
	} else {
		delete element.dataset.tip;
	}
}

/** Bring the form in line with the choices: no drug twice, filters that the outcome makes useless are grey without any text, and the text of each filter speaks about the present drugs and days. */
export function refreshControls(form, words) {
	const values = {...words, history_days: form.elements.history_days.value, follow_up_days: form.elements.follow_up_days.value};
	forbidSameDrug(form);
	['drug_a', 'drug_b'].forEach(name => {
		form.elements[name].disabled = form.elements.disease.value === '';
	});
	FILTERS.forEach(({id}) => {
		const is_locked = words.locked_filters.includes(id);
		form.elements[id].disabled = is_locked;
		writeTip(form.elements[id].closest('.filter'), is_locked ? '' : capitalize(fillText(words.filters[id].tip, values)));
	});
}
