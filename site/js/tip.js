const DISTANCE = 10;

const tip = document.querySelector('#tip');

/** Show a small box next to a rectangle of the screen, always fully inside the window. */
export function showTip(content, {left, right, top, bottom}) {
	tip.innerHTML = content;
	tip.hidden = false;
	const {width, height} = tip.getBoundingClientRect();
	const centered_left = (left + right - width) / 2;
	const fits_below = bottom + DISTANCE + height <= document.documentElement.clientHeight;
	tip.style.left = `${Math.max(DISTANCE, Math.min(centered_left, document.documentElement.clientWidth - width - DISTANCE))}px`;
	tip.style.top = `${fits_below ? bottom + DISTANCE : top - DISTANCE - height}px`;
}

export function hideTip() {
	tip.hidden = true;
}

/** Show the text of every element with a data-tip when it is pointed at or reached with the keyboard; Escape closes it. */
export function startTips() {
	['pointerover', 'focusin'].forEach(event_name => document.addEventListener(event_name, ({target}) => {
		const owner = target.closest('[data-tip]');
		owner && showTip(owner.dataset.tip, owner.getBoundingClientRect());
	}));
	['pointerout', 'focusout'].forEach(event_name => document.addEventListener(event_name, ({target}) => {
		target.closest('[data-tip]') && hideTip();
	}));
	document.addEventListener('keydown', ({key}) => {
		key === 'Escape' && hideTip();
	});
}
