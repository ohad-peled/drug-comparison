import {eventsOf, valuesOf} from './blocks.js';

/** Each outcome lists the days, in order, on which it happened to a patient, and says whether it can happen before day 0 (F4). */
export const OUTCOMES = {
	hospital_stay: {
		can_happen_before: true,
		listEventDays: (blocks, patient) => eventsOf(blocks, 'hospital_stay', patient).map(stay => stay.day),
	},
	death: {
		can_happen_before: false,
		listEventDays: (blocks, patient) => [valuesOf(blocks, 'death_day')[patient]],
	},
};
