import {runKnownAnswerTests} from './known_answers.js';

function describeTotals(results) {
	const counts = Object.groupBy(results, result => result.status);
	return Object.entries(counts).map(([status, members]) => `${members.length} ${status}`).join(', ');
}

function renderRow({id, title, expected, found, status}) {
	const cells = [id, title, JSON.stringify(expected), JSON.stringify(found), status];
	return `<tr class='${status.replace(' ', '_')}'>${cells.map(cell => `<td>${cell}</td>`).join('')}</tr>`;
}

const results = await runKnownAnswerTests();
document.querySelector('#totals').textContent = describeTotals(results);
document.querySelector('#results').innerHTML = results.map(renderRow).join('');
