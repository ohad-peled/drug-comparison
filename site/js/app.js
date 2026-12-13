import {analyse} from './analysis.js';
import {loadBlocks} from './blocks.js';
import {findFilter, followChange, isQuestionComplete, readSettings, refreshControls, switchAllOff, switchOnRecommended, writeStandardHistory} from './choices.js';
import {startCurvePointer} from './curve_pointer.js';
import {PANELS} from './panels.js';
import {startTips} from './tip.js';
import {renderDrugOptions, renderFilters, renderQuestion} from './view_controls.js';
import {chooseWords} from './wording.js';

const NO_STUDY = {standard_history_days: 365, drugs: []};

const find = selector => document.querySelector(selector);
const form = find('#choices');
const [texts, {diseases}] = await Promise.all(['texts.json', 'studies.json'].map(async url => (await fetch(url)).json()));
let disease = {study: NO_STUDY, blocks: null};
let shown = null;
let distribution_entry = '';

function showMessage(text) {
	find('#message').textContent = text;
	find('#message').hidden = text === '';
	find('#results').hidden = text !== '';
}

function drawResults(result, settings, words) {
	shown = {result, settings, words};
	PANELS.forEach(({id, render}) => {
		find(`#${id}`).innerHTML = render(result, settings, words);
	});
}

/** Bring the whole page in line with the present choices. */
function refreshPage() {
	const {study, blocks} = disease;
	const settings = readSettings(form);
	const words = chooseWords(texts, study, settings);
	refreshControls(form, words);
	if (!blocks || !isQuestionComplete(settings)) {
		showMessage(texts.frame.nothing_chosen);
		return;
	}
	const result = analyse(blocks, study, settings);
	drawResults(result, {...settings, distribution_entry}, words);
	showMessage(result.together.patients === 0 ? texts.frame.nobody_left : '');
}

function showDisease(study) {
	disease = {study, blocks: null};
	['drug_a', 'drug_b'].forEach(name => {
		form.elements[name].innerHTML = renderDrugOptions(study, texts.frame);
	});
	writeStandardHistory(form, study);
	refreshPage();
}

/** Show the drugs of the chosen disease at once, and its results when its file has arrived, unless another disease was chosen meanwhile. */
async function openDisease() {
	const study = diseases.find(({id}) => id === form.elements.disease.value) ?? NO_STUDY;
	showDisease(study);
	const blocks = study === NO_STUDY ? null : await loadBlocks(`tables/${study.id}.json`);
	if (disease.study === study) {
		disease = {study, blocks};
		refreshPage();
	}
}

const BUTTONS = {
	recommended: () => switchOnRecommended(form, disease.study),
	all_off: () => switchAllOff(form, disease.study),
};

find('#question').innerHTML = renderQuestion(diseases, texts);
find('#filters').innerHTML = renderFilters(texts);
find('#results').innerHTML = PANELS.map(({id}) => `<section id='${id}' class='panel'></section>`).join('');
switchAllOff(form, disease.study);
form.addEventListener('change', ({target}) => {
	if (target.name === 'disease') {
		openDisease();
	} else {
		followChange(form, target, disease.study);
		distribution_entry = findFilter(target.name)?.id ?? distribution_entry;
		refreshPage();
	}
});
find('#distribution').addEventListener('change', ({target}) => {
	distribution_entry = target.value;
	refreshPage();
	find('#distribution select').focus();
});
Object.entries(BUTTONS).forEach(([id, act]) => find(`#${id}`).addEventListener('click', () => {
	act();
	refreshPage();
}));
startTips();
startCurvePointer(find('#curve'), () => shown);
refreshPage();
