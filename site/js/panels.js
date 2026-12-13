import {renderCurve} from './view_curve.js';
import {renderDistribution} from './view_distribution.js';
import {renderFunnel} from './view_funnel.js';
import {renderHazardRatio} from './view_hazard_ratio.js';
import {renderKeyNumbers} from './view_key_numbers.js';

/** Every result in the order of the page: the id of its section, and the function that writes it from the result, the settings and the words. A result added after the curve stands to the right of it. */
export const PANELS = [
	{id: 'funnel', render: renderFunnel},
	{id: 'curve', render: renderCurve},
	{id: 'distribution', render: renderDistribution},
	{id: 'key_numbers', render: renderKeyNumbers},
	{id: 'hazard_ratio', render: renderHazardRatio},
];
