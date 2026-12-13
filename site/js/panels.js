import {renderCurve} from './view_curve.js';
import {renderFunnel} from './view_funnel.js';
import {renderHazardRatio} from './view_hazard_ratio.js';
import {renderKeyNumbers} from './view_key_numbers.js';

/** Every result on the page: the element it fills, and the function that writes it from the result, the settings and the words. */
export const PANELS = [
	{id: 'key_numbers', render: renderKeyNumbers},
	{id: 'curve', render: renderCurve},
	{id: 'funnel', render: renderFunnel},
	{id: 'hazard_ratio', render: renderHazardRatio},
];
