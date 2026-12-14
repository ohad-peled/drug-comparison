import {eventsOf, valuesOf} from './blocks.js';
import {OUTCOMES} from './outcomes.js';
import {DESIGN_STEPS} from './steps.js';

const PATIENT_VALUES = ['birth_day', 'is_woman', 'first_record_day', 'last_record_day', 'death_day', 'first_diagnosis_day'];
const REMOVED_ROW = {group: 0, is_moved: 0, weight: 0, day_zero: 0, follow_up_days: 0, has_outcome: 0};

function createTable(patients) {
	return {
		removed_by: new Uint8Array(patients),
		group: new Uint8Array(patients),
		is_moved: new Uint8Array(patients),
		weight: new Float64Array(patients),
		day_zero: new Int32Array(patients),
		follow_up_days: new Int32Array(patients),
		has_outcome: new Uint8Array(patients),
	};
}

/** The facts of one patient for the chosen pair and outcome; a drug that was never used starts on day Infinity (R2, R3). first_other_drug_day: the first use of any listed drug outside the pair (F14). */
function gatherFacts(blocks, patient, pair, outcome) {
	const drug_starts = eventsOf(blocks, 'drug_start', patient);
	const [start_day_a, start_day_b] = pair.map(drug => drug_starts.find(start => start.drug === drug)?.day ?? Infinity);
	const first_other_drug_day = Math.min(...drug_starts.filter(start => !pair.includes(start.drug)).map(start => start.day));
	const facts = {start_day_a, start_day_b, first_other_drug_day, day_zero: Math.min(start_day_a, start_day_b), outcome_days: outcome.listEventDays(blocks, patient)};
	PATIENT_VALUES.forEach(name => {
		facts[name] = valuesOf(blocks, name)[patient];
	});
	return facts;
}

/** A function that gives the facts of one patient for the chosen pair and outcome. */
export function prepareFacts(blocks, study, settings) {
	const pair = [settings.drug_a, settings.drug_b].map(drug_id => study.drugs.findIndex(drug => drug.id === drug_id));
	const outcome = OUTCOMES[settings.outcome];
	return patient => gatherFacts(blocks, patient, pair, outcome);
}

/** Follow one patient from the day after day 0 to the first outcome or the last possible day (R5 to R8), and give the group (F1). */
function followPatient(facts, steps, settings) {
	const last_day = steps.filter(step => step.lastDay).reduce((day, step) => Math.min(day, step.lastDay(facts, settings)), Math.min(facts.last_record_day, facts.death_day));
	const outcome_day = facts.outcome_days.find(day => day > facts.day_zero && day <= last_day) ?? Infinity;
	const starts_with_a = facts.start_day_a < facts.start_day_b;
	const is_moved = starts_with_a && !settings.group_by_first_drug && facts.start_day_b <= last_day && facts.start_day_b < outcome_day;
	return {
		removed_by: 0,
		group: Number(!starts_with_a || is_moved),
		is_moved: Number(is_moved),
		weight: 1,
		day_zero: facts.day_zero,
		follow_up_days: Math.min(last_day, outcome_day) - facts.day_zero,
		has_outcome: Number(outcome_day < Infinity),
	};
}

function describePatient(facts, steps, study, settings) {
	const removing_step = steps.find(step => step.keeps && !step.keeps(facts, settings, study));
	return removing_step ? {...REMOVED_ROW, removed_by: removing_step.number} : followPatient(facts, steps, settings);
}

/** One row per patient of the disease file: the number of the step that removed the patient (0 = kept), group (0 = A, 1 = B), weight, day 0, follow-up and outcome. */
export function buildCohort(blocks, study, settings) {
	const factsOf = prepareFacts(blocks, study, settings);
	const steps = DESIGN_STEPS.map((step, position) => ({...step, number: position + 1})).filter(step => step.isOn(settings));
	const cohort = createTable(blocks.patients);
	const columns = Object.entries(cohort);
	for (let patient = 0; patient < blocks.patients; patient += 1) {
		const row = describePatient(factsOf(patient), steps, study, settings);
		columns.forEach(([name, column]) => {
			column[patient] = row[name];
		});
	}
	return cohort;
}
