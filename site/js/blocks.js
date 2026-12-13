/** Turn one event list (a count per patient, then one entry per event) into a list of events per patient. */
function splitByPatient({count, ...columns}) {
	const fields = Object.entries(columns);
	let next_event = 0;
	return count.map(size => {
		const first_event = next_event;
		next_event += size;
		return Array.from({length: size}, (_, offset) => Object.fromEntries(fields.map(([field, column]) => [field, column[first_event + offset]])));
	});
}

function mapEntries(object, transform) {
	return Object.fromEntries(Object.entries(object).map(([name, value]) => [name, transform(value)]));
}

/** Load the block file of one disease. An empty day becomes Infinity (it never happened), so it can be compared and passed to Math.min like any other day. */
export async function loadBlocks(url) {
	const response = await fetch(url);
	if (!response.ok) {
		throw new Error(`${url} could not be loaded (${response.status})`);
	}
	const {patients, values, events} = await response.json();
	return {
		patients,
		values: mapEntries(values, column => Float64Array.from(column, value => value ?? Infinity)),
		events: mapEntries(events, splitByPatient),
	};
}

export function valuesOf(blocks, name) {
	return blocks.values[name];
}

export function eventsOf(blocks, name, patient) {
	return blocks.events[name][patient];
}
