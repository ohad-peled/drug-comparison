import {hideTip, showTip} from './tip.js';
import {lastAxisDay, renderCurveDay} from './view_curve.js';

function showDay(panel, day, {result, settings, words}) {
	const day_line = panel.querySelector('.day_line');
	const day_choice = panel.querySelector('.day_choice');
	day_line.style.left = `${100 * day / lastAxisDay(result, settings)}%`;
	day_line.hidden = false;
	day_choice.value = day;
	showTip(renderCurveDay(result, words, day), day_line.getBoundingClientRect());
	day_choice.ariaValueText = document.querySelector('#tip').innerText;
}

function hideDay(panel) {
	const day_line = panel.querySelector('.day_line');
	if (day_line) {
		day_line.hidden = true;
		hideTip();
	}
}

/** Show the numbers of one day while the visitor points at the curve, or moves along it with the arrow keys. */
export function startCurvePointer(panel, getShown) {
	panel.addEventListener('pointermove', ({target, clientX}) => {
		const plot = target.closest('.plot');
		if (plot) {
			const {left, width} = plot.getBoundingClientRect();
			const {result, settings} = getShown();
			showDay(panel, Math.round(Math.max(0, Math.min(1, (clientX - left) / width)) * lastAxisDay(result, settings)), getShown());
		} else {
			hideDay(panel);
		}
	});
	['input', 'focusin'].forEach(event_name => panel.addEventListener(event_name, ({target}) => {
		showDay(panel, Number(target.value), getShown());
	}));
	['pointerleave', 'focusout'].forEach(event_name => panel.addEventListener(event_name, () => hideDay(panel)));
}
