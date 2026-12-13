const DAYS_PER_YEAR = 365.25;
const MOST_NEWTON_STEPS = 50;
const SETTLED_STEP = 1e-10;
const LARGEST_LOG_RATIO = 10;

export const NORMAL_VALUE_95 = 1.959964;

export function sum(numbers) {
	return numbers.reduce((total, number) => total + number, 0);
}

/** Outcomes per 100 patient-years. */
export function rateOf(outcomes, follow_up_days) {
	return 100 * DAYS_PER_YEAR * outcomes / follow_up_days;
}

/** For each group (0 and 1) and each day: the weighted patients still followed on that day, and their weighted outcomes. */
export function dailyTotals(groups, follow_up_days, has_outcome, weights) {
	const size = follow_up_days.reduce((longest, days) => Math.max(longest, days), 0) + 1;
	const [followed, outcomes] = [0, 1].map(() => [new Float64Array(size), new Float64Array(size)]);
	groups.forEach((group, row) => {
		followed[group][follow_up_days[row]] += weights[row];
		outcomes[group][follow_up_days[row]] += weights[row] * has_outcome[row];
	});
	followed.forEach(leaving => {
		for (let day = size - 2; day >= 0; day -= 1) {
			leaving[day] += leaving[day + 1];
		}
	});
	return {followed, outcomes};
}

/** Kaplan-Meier: the share of one group without the outcome after each day. */
export function survivalCurve(followed, outcomes) {
	let share = 1;
	return outcomes.map((count, day) => {
		share *= count > 0 ? 1 - count / followed[day] : 1;
		return share;
	});
}

function listOutcomeDays({followed, outcomes}) {
	const days = Array.from(outcomes[0].keys()).filter(day => outcomes[0][day] + outcomes[1][day] > 0);
	return days.map(day => ({followed_a: followed[0][day], followed_b: followed[1][day], outcomes: outcomes[0][day] + outcomes[1][day], outcomes_b: outcomes[1][day]}));
}

function newtonTerms(outcome_days, log_ratio) {
	const ratio = Math.exp(log_ratio);
	return outcome_days.reduce(({score, information}, day) => {
		const share_b = ratio * day.followed_b / (day.followed_a + ratio * day.followed_b);
		return {score: score + day.outcomes_b - day.outcomes * share_b, information: information + day.outcomes * share_b * (1 - share_b)};
	}, {score: 0, information: 0});
}

/** Cox model with one variable, group 1 against group 0, equal days after Breslow. Returns null when the hazard ratio cannot be calculated (study_specs 2.8). */
export function fitHazardRatio(totals) {
	const outcome_days = listOutcomeDays(totals);
	let log_ratio = 0;
	for (let count = 0; count < MOST_NEWTON_STEPS && Math.abs(log_ratio) <= LARGEST_LOG_RATIO; count += 1) {
		const {score, information} = newtonTerms(outcome_days, log_ratio);
		const step = Math.max(-1, Math.min(1, score / information));
		log_ratio += step;
		if (Math.abs(step) < SETTLED_STEP) {
			return {log_ratio, standard_error: 1 / Math.sqrt(information)};
		}
	}
	return null;
}

export function ratioInterval({log_ratio, standard_error}, normal_value) {
	const [estimate, lower, upper] = [0, -1, 1].map(direction => Math.exp(log_ratio + direction * normal_value * standard_error));
	return {estimate, lower, upper};
}

/** The Greenwood standard error of the share with the outcome by one day, divided by that share, squared. */
function relativeVariance(followed, outcomes, share, last_day) {
	const greenwood_sum = outcomes.subarray(0, last_day + 1).reduce((total, count, day) => total + (count > 0 ? count / (followed[day] * (followed[day] - count)) : 0), 0);
	return ((1 - share) / share) ** 2 * greenwood_sum;
}

/** The share of each group with the outcome by one day, read from the survival curves, and their ratio, group 1 against group 0, with its 95% interval (study_specs 2.8). A share is NaN when nobody of its group is followed on that day; ratio is null when it cannot be calculated. */
export function relativeRisk({followed, outcomes}, survival, last_day) {
	const shares = survival.map((curve, group) => followed[group][last_day] > 0 ? 1 - curve[last_day] : NaN);
	if (!shares.every(share => share > 0 && share < 1)) {
		return {shares, ratio: null};
	}
	const variances = shares.map((share, group) => relativeVariance(followed[group], outcomes[group], share, last_day));
	return {shares, ratio: ratioInterval({log_ratio: Math.log(shares[1] / shares[0]), standard_error: Math.sqrt(sum(variances))}, NORMAL_VALUE_95)};
}
