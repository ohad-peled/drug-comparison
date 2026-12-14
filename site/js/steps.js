import {ageGroupOf, ageOnDay, dayOfDate, halfYearOfDay} from './calendar.js';
import {OUTCOMES} from './outcomes.js';

const END_OF_JUNE_2010 = dayOfDate('2010-06-30');
const STANDARD_FOLLOW_UP_DAYS = 365;
const LAST_AGE_GROUP = 5;
const LAST_HALF_YEAR = 5;

/** Every filter off. A number of days that is 0 means no limit. */
export const SETTINGS_OFF = {
	group_by_first_drug: false,
	diagnosis_first: false,
	history_days: 0,
	treatment_naive: false,
	no_earlier_outcome: false,
	follow_up_days: 0,
	lowest_age_group: 0,
	highest_age_group: LAST_AGE_GROUP,
	sex: 'both',
	first_half_year: 0,
	last_half_year: LAST_HALF_YEAR,
	stop_in_june_2010: false,
};

/** The settings that the recommended design switches on (F1 to F5). */
export function recommendedSettings(study) {
	return {group_by_first_drug: true, diagnosis_first: true, history_days: study.standard_history_days, no_earlier_outcome: true, follow_up_days: STANDARD_FOLLOW_UP_DAYS};
}

/** The days of the relative risk: those of F5, or the standard while F5 is off. */
export function relativeRiskDays(settings) {
	return settings.follow_up_days || STANDARD_FOLLOW_UP_DAYS;
}

function isWithin(value, lowest, highest) {
	return lowest <= value && value <= highest;
}

/** The days before day 0 that F4 looks at: those of F3, or the standard of the disease while F3 is off. */
export function earlierOutcomeDays(settings, study) {
	return settings.history_days || study.standard_history_days;
}

/** The outcomes that F4 looks at: from day 0 minus those days up to day 0, both included. */
export function countEarlierOutcomes(facts, settings, study) {
	const history_days = earlierOutcomeDays(settings, study);
	return facts.outcome_days.filter(day => isWithin(day, facts.day_zero - history_days, facts.day_zero)).length;
}

/** The rules and filters of study_specs 2.1 and 2.6 in their fixed order. setting_names: the settings of a filter that a visitor can switch. keeps: does the patient stay in the study. lastDay: the last day on which the patient can be followed. */
export const DESIGN_STEPS = [
	{id: 'R1', isOn: () => true, keeps: facts => facts.first_diagnosis_day < Infinity && facts.day_zero < Infinity},
	{id: 'R4', isOn: () => true, keeps: facts => facts.start_day_a !== facts.start_day_b},
	{id: 'F8', setting_names: ['first_half_year', 'last_half_year'], isOn: settings => settings.first_half_year > 0 || settings.last_half_year < LAST_HALF_YEAR, keeps: (facts, settings) => isWithin(halfYearOfDay(facts.day_zero), settings.first_half_year, settings.last_half_year)},
	{id: 'F6', setting_names: ['lowest_age_group', 'highest_age_group'], isOn: settings => settings.lowest_age_group > 0 || settings.highest_age_group < LAST_AGE_GROUP, keeps: (facts, settings) => isWithin(ageGroupOf(ageOnDay(facts.birth_day, facts.day_zero)), settings.lowest_age_group, settings.highest_age_group)},
	{id: 'F7', setting_names: ['sex'], isOn: settings => settings.sex !== 'both', keeps: (facts, settings) => facts.is_woman === Number(settings.sex === 'women')},
	{id: 'F2', setting_names: ['diagnosis_first'], isOn: settings => settings.diagnosis_first, keeps: facts => facts.first_diagnosis_day <= facts.day_zero},
	{id: 'F3', setting_names: ['history_days'], isOn: settings => settings.history_days > 0, keeps: (facts, settings) => facts.day_zero - facts.first_record_day >= settings.history_days},
	{id: 'F14', setting_names: ['treatment_naive'], isOn: settings => settings.treatment_naive, keeps: facts => facts.first_other_drug_day >= facts.day_zero},
	{id: 'F4', setting_names: ['no_earlier_outcome'], isOn: settings => settings.no_earlier_outcome && OUTCOMES[settings.outcome].can_happen_before, keeps: (facts, settings, study) => countEarlierOutcomes(facts, settings, study) === 0},
	{id: 'F10', setting_names: ['stop_in_june_2010'], isOn: settings => settings.stop_in_june_2010, keeps: facts => facts.day_zero <= END_OF_JUNE_2010, lastDay: () => END_OF_JUNE_2010},
	{id: 'F5', setting_names: ['follow_up_days'], isOn: settings => settings.follow_up_days > 0, lastDay: (facts, settings) => facts.day_zero + settings.follow_up_days},
	{id: 'F1', setting_names: ['group_by_first_drug'], isOn: settings => settings.group_by_first_drug},
];
