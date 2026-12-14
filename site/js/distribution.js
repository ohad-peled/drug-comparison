import {ageGroupOf, ageOnDay, countStartsReached, halfYearOfDay} from './calendar.js';
import {prepareFacts} from './cohort.js';
import {countEarlierOutcomes} from './steps.js';

const MOST_EARLIER_OUTCOMES = 3;

/** One entry per filter (study_specs 2.15): the number of categories, and the category of a kept patient. Category limits lie on the values the filters offer. */
const ENTRIES = {
	F1: {categories: 2, categoryOf: facts => Number(facts.start_day_a < facts.start_day_b)},
	F2: {categories: 4, categoryOf: facts => countStartsReached([-365, 1, 366], facts.first_diagnosis_day - facts.day_zero)},
	F3: {categories: 4, categoryOf: facts => countStartsReached([90, 180, 365], facts.day_zero - facts.first_record_day)},
	F14: {categories: 3, categoryOf: facts => countStartsReached([0, 1], facts.day_zero - facts.first_other_drug_day)},
	F4: {categories: 4, categoryOf: (facts, settings, study) => Math.min(MOST_EARLIER_OUTCOMES, countEarlierOutcomes(facts, settings, study))},
	F5: {categories: 4, categoryOf: facts => countStartsReached([91, 181, 366], facts.follow_up_days)},
	F6: {categories: 6, categoryOf: facts => ageGroupOf(ageOnDay(facts.birth_day, facts.day_zero))},
	F7: {categories: 2, categoryOf: facts => 1 - facts.is_woman},
	F8: {categories: 6, categoryOf: facts => halfYearOfDay(facts.day_zero)},
	F10: {categories: 6, categoryOf: facts => halfYearOfDay(facts.day_zero + facts.follow_up_days)},
};

/** For one entry and each drug group (0 = A, 1 = B): the patients and their weights in each category. Only the patients the analysis keeps, in the group it gives them, with the follow-up of the cohort table. */
export function countDistribution(blocks, study, settings, cohort, entry_id) {
	const {categories, categoryOf} = ENTRIES[entry_id];
	const factsOf = prepareFacts(blocks, study, settings);
	const patients = [0, 1].map(() => new Uint32Array(categories));
	const weights = [0, 1].map(() => new Float64Array(categories));
	cohort.removed_by.forEach((removed_by, patient) => {
		if (removed_by === 0) {
			const category = categoryOf({...factsOf(patient), follow_up_days: cohort.follow_up_days[patient]}, settings, study);
			patients[cohort.group[patient]][category] += 1;
			weights[cohort.group[patient]][category] += cohort.weight[patient];
		}
	});
	return {patients, weights};
}
