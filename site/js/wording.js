import {AGE_GROUP_STARTS} from './calendar.js';
import {earlierOutcomeDays, relativeRiskDays} from './steps.js';

/** The order in which the page lists the two drug groups: the target drug (group 1) first, then the comparator drug (group 0). */
export const GROUP_ORDER = [1, 0];

/** Put values in the places of a text that are written as [name]. */
export function fillText(text, values) {
	return text.replace(/\[(\w+)\]/g, (_, name) => values[name]);
}

export function capitalize(text) {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

function decapitalize(text) {
	return text.charAt(0).toLowerCase() + text.slice(1);
}

/** The words of study_specs 2.14 for the present choices: the texts of the results, those that change with the outcome, the drug names A and B, the days that F4 looks at, and the period of the relative risk. */
export function chooseWords(texts, study, settings) {
	const nameDrug = (drug_id, label) => study.drugs.find(drug => drug.id === drug_id)?.label ?? decapitalize(label);
	return {
		...texts.results,
		...texts.outcomes[settings.outcome || 'hospital_stay'],
		filters: texts.filters,
		filter_values: texts.filter_values,
		A: nameDrug(settings.drug_a, texts.frame.drug_a),
		B: nameDrug(settings.drug_b, texts.frame.drug_b),
		history_days: earlierOutcomeDays(settings, study),
		period: texts.results.periods[relativeRiskDays(settings)],
		period_name: texts.results.period_names[relativeRiskDays(settings)],
	};
}

/** The name of a filter without its menus: the words before the first one, for example 'Age' or 'Lookback'. */
export function plainName(name) {
	return name.split(/:? \[/)[0];
}

function describeAges({lowest_age_group, highest_age_group}) {
	if (lowest_age_group === 0) {
		return `under ${AGE_GROUP_STARTS[highest_age_group]}`;
	}
	const lowest_age = AGE_GROUP_STARTS[lowest_age_group - 1];
	return highest_age_group === AGE_GROUP_STARTS.length ? `${lowest_age} and over` : `${lowest_age}-${AGE_GROUP_STARTS[highest_age_group] - 1}`;
}

function describePeriod({first_half_year, last_half_year}, {filter_values}) {
	const [first, last] = [first_half_year, last_half_year].map(half_year => filter_values.first_half_year[half_year][1]);
	return first === last ? first : `${first} to ${last}`;
}

/** The name of a rule or filter with its present values, for example 'Age 65-74'. */
export function describeStep(step_id, settings, words) {
	const names = {
		...words.rules,
		F6: `${plainName(words.filters.F6.name)} ${describeAges(settings)}`,
		F7: words.filter_values.sex.find(([value]) => value === settings.sex)[1],
		F8: describePeriod(settings, words),
	};
	return names[step_id] ?? fillText(words.filters[step_id].name, settings);
}
