import {buildCohort} from './cohort.js';
import {countDistribution} from './distribution.js';
import {NORMAL_VALUE_95, dailyTotals, fitHazardRatio, rateOf, ratioInterval, relativeRisk, sum, survivalCurve} from './statistics.js';
import {DESIGN_STEPS, relativeRiskDays} from './steps.js';

function listKeptRows({removed_by, ...columns}) {
	return Object.fromEntries(Object.entries(columns).map(([name, column]) => [name, column.filter((_, patient) => removed_by[patient] === 0)]));
}

function buildFunnel(cohort, settings) {
	const removed_by_step = new Uint32Array(DESIGN_STEPS.length + 1);
	cohort.removed_by.forEach(step_number => {
		removed_by_step[step_number] += 1;
	});
	let left = cohort.removed_by.length;
	return DESIGN_STEPS.map((step, position) => ({step, removed: removed_by_step[position + 1]})).filter(({step}) => step.keeps && step.isOn(settings)).map(({step, removed}) => {
		left -= removed;
		return {id: step.id, removed, left};
	});
}

function describeCounts({patients, outcomes, follow_up_days}) {
	return {patients, outcomes, follow_up_days, rate: rateOf(outcomes, follow_up_days)};
}

function countGroup(rows, group) {
	const is_member = (_, row) => rows.group[row] === group;
	const follow_up_days = rows.follow_up_days.filter(is_member);
	return {patients: follow_up_days.length, outcomes: sum(rows.has_outcome.filter(is_member)), follow_up_days: sum(follow_up_days)};
}

function countTogether([group_a, group_b]) {
	return Object.fromEntries(Object.keys(group_a).map(name => [name, group_a[name] + group_b[name]]));
}

/** The only entry point for results: everything the page shows for one disease file, one study and one set of choices (architecture 4.4). The distribution graph is counted only for the entry asked for, because the page shows one at a time. */
export function analyse(blocks, study, settings) {
	const cohort = buildCohort(blocks, study, settings);
	const rows = listKeptRows(cohort);
	const counts = [0, 1].map(group => countGroup(rows, group));
	const totals = dailyTotals(rows.group, rows.follow_up_days, rows.has_outcome, rows.weight);
	const fit = fitHazardRatio(totals);
	const survival = [0, 1].map(group => survivalCurve(totals.followed[group], totals.outcomes[group]));
	return {
		funnel: buildFunnel(cohort, settings),
		groups: counts.map(describeCounts),
		together: describeCounts(countTogether(counts)),
		curve: {followed: totals.followed, survival},
		relative_risk: relativeRisk(totals, survival, relativeRiskDays(settings)),
		hazard_ratio: fit && {...fit, ...ratioInterval(fit, NORMAL_VALUE_95)},
		moved_count: sum(rows.is_moved),
		distribution: entry_id => countDistribution(blocks, study, settings, cohort, entry_id),
	};
}
