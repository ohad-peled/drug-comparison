import {analyse} from './analysis.js';
import {loadBlocks} from './blocks.js';
import {ageGroupOf, ageOnDay, dayOfDate} from './calendar.js';
import {formatRatio, formatShare} from './format.js';
import {NORMAL_VALUE_95, dailyTotals, fitHazardRatio, ratioInterval, relativeRisk, sum, survivalCurve} from './statistics.js';
import {SETTINGS_OFF, recommendedSettings} from './steps.js';

const SPEED_REPEATS = 20;
const COUNTS = ['patients', 'outcomes', 'follow_up_days'];

const round = (value, decimals) => Number(value.toFixed(decimals));
const listRates = ({groups, together}, decimals) => [...groups, together].map(({rate}) => round(rate, decimals));
const listRatio = (ratio, decimals) => ratio && [ratio.estimate, ratio.lower, ratio.upper].map(value => round(value, decimals));

function pickCounts(patients, expected_rows) {
	return expected_rows.map((row, group) => row.map((value, category) => value === null ? null : patients[group][category]));
}

/** The patients of each drug in the categories of the distribution graph where the expected answer gives a number; null where it gives none. */
function pickDistribution({distribution}, expected) {
	return Object.fromEntries(Object.entries(expected).map(([entry_id, expected_rows]) => [entry_id, pickCounts(distribution(entry_id).patients, expected_rows)]));
}

/** What a known answer can ask of a result, at the number of decimals of study_specs section 5. A measure may look at the shape of the expected answer. */
const MEASURES = {
	left_after_steps: result => result.funnel.map(step => step.left),
	patients: result => result.groups.map(group => group.patients),
	outcomes: result => result.groups.map(group => group.outcomes),
	follow_up_days: result => result.groups.map(group => group.follow_up_days),
	patients_together: result => result.together.patients,
	outcomes_together: result => result.together.outcomes,
	rates_1_decimal: result => listRates(result, 1),
	rates_2_decimals: result => listRates(result, 2),
	rate_together_1_decimal: result => round(result.together.rate, 1),
	hazard_ratio: ({hazard_ratio}) => listRatio(hazard_ratio, 2),
	hazard_ratio_4_decimals: ({hazard_ratio}) => listRatio(hazard_ratio, 4),
	shares_4_decimals: ({relative_risk}) => relative_risk.shares.map(share => round(100 * share, 4)),
	shares_shown: ({relative_risk}) => relative_risk.shares.map(formatShare),
	relative_risk_4_decimals: ({relative_risk}) => listRatio(relative_risk.ratio, 4),
	relative_risk_shown: ({relative_risk: {ratio}}) => [ratio?.estimate, ratio?.lower, ratio?.upper].map(formatRatio),
	moved_count: result => result.moved_count,
	distribution_patients: pickDistribution,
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

function analyseRecommended(blocks, study, question, changes) {
	return analyse(blocks, study, {...SETTINGS_OFF, ...recommendedSettings(study), ...question, ...changes});
}

function testStudy(id, blocks, study, {title, question, changes, expected}) {
	const result = analyseRecommended(blocks, study, question, changes);
	const found = Object.fromEntries(Object.keys(expected).map(name => [name, MEASURES[name](result, expected[name])]));
	return judge(id, title, expected, found);
}

function testHazardRatio({id, title, groups, days, has_outcome, expected, decimals}) {
	const fit = fitHazardRatio(dailyTotals(groups, days, has_outcome, groups.map(() => 1)));
	const {estimate, lower, upper} = ratioInterval(fit, NORMAL_VALUE_95);
	return judge(id, title, expected, [estimate, fit.standard_error, lower, upper, fit.log_ratio].slice(0, expected.length).map((value, position) => round(value, decimals[position])));
}

function testCurve({days, has_outcome, shown_days, expected}) {
	const {followed, outcomes} = dailyTotals(days.map(() => 0), days, has_outcome, days.map(() => 1));
	const share = survivalCurve(followed[0], outcomes[0]);
	return judge('T5', `Survival curve on days ${shown_days.join(', ')}: patients still followed, share without the outcome`, expected, {followed: shown_days.map(day => followed[0][day]), share: shown_days.map(day => round(share[day], 10))});
}

function testRelativeRisk({title, groups, days, has_outcome, last_day, expected}) {
	const totals = dailyTotals(groups, days, has_outcome, groups.map(() => 1));
	const survival = [0, 1].map(group => survivalCurve(totals.followed[group], totals.outcomes[group]));
	const {shares, ratio} = relativeRisk(totals, survival, last_day);
	return judge('T14', title, expected, {shares: shares.map(share => round(share, 10)), relative_risk: listRatio(ratio, 4)});
}

/** Known answers on made-up patients: a file in the layout of a disease file, and the study that names its drugs. */
async function testExamplePatients(id, {example_file, example_study}, example_patients) {
	const blocks = await loadBlocks(example_file);
	const question = {drug_a: 'drug_a', drug_b: 'drug_b', outcome: 'hospital_stay'};
	return example_patients.map(answer => testStudy(id, blocks, example_study, {...answer, question}));
}

/** The funnel of the reference pair, counted again here from the same numbers that the pipeline checks (D18). */
function testReferencePair(blocks, study) {
	const {reference_pair: [drug_a, drug_b], reference_funnel, reference_first_stays} = study.checks;
	const expected = {left_after_steps: reference_funnel, outcomes_together: reference_first_stays};
	return testStudy('D18', blocks, study, {title: `${study.label}, ${drug_a} and ${drug_b}: patients after each step, first hospital stays`, question: {drug_a, drug_b, outcome: 'hospital_stay'}, changes: {}, expected});
}

function testPartsOfTheWhole(blocks, study, {question, groupings}) {
	const listCounts = changes => COUNTS.map(name => analyseRecommended(blocks, study, question, changes).together[name]);
	return groupings.map(({title, changes}) => {
		const parts = changes.map(listCounts);
		return judge('T10', `${title} give all patients, outcomes and days`, listCounts({}), COUNTS.map((_, position) => sum(parts.map(counts => counts[position]))));
	});
}

function measureSpeed(blocks, study, question) {
	const times = Array.from({length: SPEED_REPEATS}, () => {
		const start = performance.now();
		analyse(blocks, study, {...SETTINGS_OFF, ...question});
		return performance.now() - start;
	}).sort((first, second) => first - second);
	const found = {middle_ms: round(times[SPEED_REPEATS / 2], 0), slowest_ms: round(times[SPEED_REPEATS - 1], 0)};
	return {id: 'Speed', title: `Calculation time on this device, ${study.label}, every filter off`, expected: 'at most 1000 ms', found, status: 'reported', as_expected: null};
}

function testAnswers(id, answers, blocks, study) {
	return answers.filter(answer => answer.question.disease === study.id).map(answer => testStudy(id, blocks, study, answer));
}

/** The tests on the published tables, one disease file at a time. */
async function testFullData({full_data, distribution, relative_risk, parts_of_the_whole, speed_question}) {
	const {diseases} = await fetchJson('studies.json');
	const results = [];
	for (const study of diseases) {
		const blocks = await loadBlocks(`tables/${study.id}.json`);
		results.push(testReferencePair(blocks, study), ...testAnswers('T10', full_data, blocks, study), ...testAnswers('T13', distribution, blocks, study), ...testAnswers('T14', relative_risk.full_data, blocks, study));
		results.push(...study.id === parts_of_the_whole.question.disease ? testPartsOfTheWhole(blocks, study, parts_of_the_whole) : []);
		results.push(...study.id === speed_question.disease ? [measureSpeed(blocks, study, speed_question)] : []);
	}
	return results;
}

/** Run every known-answer test of study_specs section 5 on the code that the tool uses; one result per line, in the form of checks.json. */
export async function runKnownAnswerTests() {
	const answers = await fetchJson('tests/known_answers.json');
	return [
		...answers.ages.map(testAge),
		...await testExamplePatients('T2', answers, answers.example_patients),
		...answers.hazard_ratios.map(testHazardRatio),
		testCurve(answers.curve),
		...answers.relative_risk.by_hand.map(testRelativeRisk),
		...await testExamplePatients('T14', answers, answers.relative_risk.example_patients),
		...await testExamplePatients('T16', answers.treatment_naive, answers.treatment_naive.example_patients),
		...await testFullData(answers),
		...answers.not_built.map(test => ({...test, expected: null, found: null, status: 'not built', as_expected: null})),
	];
}
