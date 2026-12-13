const MILLISECONDS_PER_DAY = 86400000;
const STUDY_START = Date.UTC(2008, 0, 1);
export const AGE_GROUP_STARTS = [65, 70, 75, 80, 85];
const HALF_YEAR_STARTS = ['2008-07-01', '2009-01-01', '2009-07-01', '2010-01-01', '2010-07-01'].map(dayOfDate);

/** Whole days since 1 January 2008 of a date written as year-month-day. */
export function dayOfDate(date_text) {
	return (Date.parse(date_text) - STUDY_START) / MILLISECONDS_PER_DAY;
}

function dateOfDay(day) {
	return new Date(STUDY_START + day * MILLISECONDS_PER_DAY);
}

/** The number of the group that a value falls in: how many group starts it has reached. */
export function countStartsReached(starts, value) {
	return starts.filter(start => start <= value).length;
}

/** Age in full years. */
export function ageOnDay(birth_day, day) {
	const birth = dateOfDay(birth_day);
	const date = dateOfDay(day);
	const months = (date.getUTCFullYear() - birth.getUTCFullYear()) * 12 + date.getUTCMonth() - birth.getUTCMonth();
	return Math.floor((months - (date.getUTCDate() < birth.getUTCDate() ? 1 : 0)) / 12);
}

/** 0 = under 65, then five-year groups, 5 = 85 and over. */
export function ageGroupOf(age) {
	return countStartsReached(AGE_GROUP_STARTS, age);
}

/** 0 = first half of 2008 (or earlier), 5 = second half of 2010. */
export function halfYearOfDay(day) {
	return countStartsReached(HALF_YEAR_STARTS, day);
}
