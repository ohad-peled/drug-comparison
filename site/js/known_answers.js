import {analyse} from './analysis.js';
import {loadBlocks} from './blocks.js';
import {ageGroupOf, ageOnDay, dayOfDate} from './calendar.js';
import {NORMAL_VALUE_95, dailyTotals, fitHazardRatio, ratioInterval, survivalCurve} from './statistics.js';
import {SETTINGS_OFF, recommendedSettings} from './steps.js';

const round = (value, decimals) => Number(value.toFixed(decimals));
const listRates = ({groups, together}, decimals) => [...groups, together].map(({rate}) => round(rate, decimals));

/** What a known answer can ask of a result, at the number of decimals of study_specs section 5. */
const MEASURES = {
	left_after_steps: result => result.funnel.map(step => step.left),
	patients: result => result.groups.map(group => group.patients),
	outcomes: result => result.groups.map(group => group.outcomes),
	follow_up_days: result => result.groups.map(group => group.follow_up_days),
	rates_2_decimals: result => listRates(result, 2),
	hazard_ratio: ({hazard_ratio}) => hazard_ratio && [hazard_ratio.estimate, hazard_ratio.lower, hazard_ratio.upper].map(value => round(value, 2)),
	moved_count: result => result.moved_count,
};

async function fetchJson(url) {
	return (await fetch(url)).json();
}

function judge(id, title, expected, found) {
	const as_expected = JSON.stringify(expected) === JSON.stringify(found);
	return {id, title, expected, found, status: as_expected ? 'passed' : 'failed', as_expected};
}

function testAge({id, birth, day_zero, expected}) {
	const age = ageOnDay(dayOfDate(birth), dayOfDate(day_zero));
	return judge(id, `Born ${birth}, day 0 on ${day_zero}: age and age group (0 = under 65, 1 = 65-69)`, expected, {age, age_group: ageGroupOf(age)});
}

function testStudy(id, blocks, study, question, {title, changes, expected}) {
	const result = analyse(blocks, study, {...SETTINGS_OFF, ...recommendedSettings(study), ...question, ...changes});
	const found = Object.fromEntries(Object.keys(expected).map(name => [name, MEASURES[name](result)]));
	return judge(id, title, expected, found);
}

function testHazardRatio({id, title, groups, days, has_outcome, expected, decimals}) {
	const fit = fitHazardRatio(dailyTotals(groups, days, has_outcome, groups.map(() => 1)));
	const {estimate, lower, upper} = ratioInterval(fit, NORMAL_VALUE_95);
	return judge(id, title, expected, [estimate, fit.standard_error, lower, upper].slice(0, expected.length).map((value, position) => round(value, decimals[position])));
}

function testCurve({days, has_outcome, shown_days, expected}) {
	const {followed, outcomes} = dailyTotals(days.map(() => 0), days, has_outcome, days.map(() => 1));
	const share = survivalCurve(followed[0], outcomes[0]);
	return judge('T5', `Survival curve on days ${shown_days.join(', ')}: patients still followed, share without the outcome`, expected, {followed: shown_days.map(day => followed[0][day]), share: shown_days.map(day => round(share[day], 10))});
}

async function testExamplePatients({example_study, example_patients}) {
	const blocks = await loadBlocks('tests/t2_patients.json');
	const question = {drug_a: 'drug_a', drug_b: 'drug_b', outcome: 'hospital_stay'};
	return example_patients.map(answer => testStudy('T2', blocks, example_study, question, {...answer, title: `18 patients: ${answer.title}`}));
}

/** Run every known-answer test of study_specs section 5 on the code that the tool uses; one result per line, in the form of checks.json. */
export async function runKnownAnswerTests() {
	const answers = await fetchJson('tests/known_answers.json');
	return [
		...answers.ages.map(testAge),
		...await testExamplePatients(answers),
		...answers.hazard_ratios.map(testHazardRatio),
		testCurve(answers.curve),
		...answers.not_built.map(test => ({...test, expected: null, found: null, status: 'not built', as_expected: null})),
	];
}
