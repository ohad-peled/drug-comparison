import gzip
from itertools import accumulate

from block_file import FILE_FORMAT, read_block_file
from settings import SITE_FOLDER, TABLES_FOLDER

FOLLOW_UP_DAYS = 365
SIZE_LIMIT_BYTES = 100 * 1000 * 1000
FILE_KEYS = ['format', 'disease', 'patients', 'values', 'events']


def split_events(event_list, field):
	"""One field of an event list, cut into one list per patient."""
	ends = list(accumulate(event_list['count']))
	return [event_list[field][end - count:end] for count, end in zip(event_list['count'], ends)]


def follow_patient(values, position, pair_days, stay_days, history_days):
	"""For one user of the reference pair: the steps R4, F2, F3 and F4 passed so far, and whether a first stay falls in the F5 follow-up (R5, R6)."""
	day_zero = min(pair_days)
	steps = (not (len(pair_days) == 2 and pair_days[0] == pair_days[1]), values['first_diagnosis_day'][position] <= day_zero,
		day_zero - values['first_record_day'][position] >= history_days, not any(day_zero - history_days <= day <= day_zero for day in stay_days))
	end_day = min(day for day in (values['last_record_day'][position], values['death_day'][position], day_zero + FOLLOW_UP_DAYS) if day is not None)
	return list(accumulate(steps, lambda passed, step: passed and step)), any(day_zero < day <= end_day for day in stay_days)


def count_reference_pair(blocks, disease):
	"""D18 for one disease, both drugs of the reference pair together: [disease, used either drug, R4, F2, F3, F4, first stays with F2 to F5 on]."""
	drug_ids = [drug['id'] for drug in disease['drugs']]
	pair_positions = [drug_ids.index(drug_id) for drug_id in disease['checks']['reference_pair']]
	drugs, days = split_events(blocks['events']['drug_start'], 'drug'), split_events(blocks['events']['drug_start'], 'day')
	stays = split_events(blocks['events']['hospital_stay'], 'day')
	followed = [follow_patient(blocks['values'], position, [day for drug, day in zip(drugs[position], days[position]) if drug in pair_positions], stays[position], disease['standard_history_days'])
		for position in range(blocks['patients']) if any(drug in pair_positions for drug in drugs[position])]
	return [disease['id'], len(followed)] + [sum(steps[index] for steps, _ in followed) for index in range(4)] + [sum(steps[-1] and has_stay for steps, has_stay in followed)]


def list_format_problems(blocks, disease_id):
	"""Ways in which a block file read back differs from the layout of architecture 3.2; an empty list when it is right."""
	patients, event_lists = blocks['patients'], blocks['events'].items()
	checks = [('keys', list(blocks) != FILE_KEYS), ('format number', blocks['format'] != FILE_FORMAT), ('disease', blocks['disease'] != disease_id)]
	checks += [(f'{name}: length', len(column) != patients) for name, column in blocks['values'].items()]
	checks += [(f'{name}.count: length', len(event_list['count']) != patients) for name, event_list in event_lists]
	checks += [(f'{name}.{field}: length', len(column) != sum(event_list['count'])) for name, event_list in event_lists for field, column in event_list.items() if field != 'count']
	checks += [(f'{name}.day: not sorted within a patient', any(days != sorted(days) for days in split_events(event_list, 'day'))) for name, event_list in event_lists]
	return [f'{disease_id}: {description}' for description, is_problem in checks if is_problem]


def measure_file(path):
	content = path.read_bytes()
	return [path.name, len(content), len(gzip.compress(content, mtime=0))]


def measure_site(tables_folder):
	"""Sizes of the new table files, stored and compressed for download, and the total of the site with them in place of site/tables."""
	table_sizes = [measure_file(path) for path in sorted(tables_folder.glob('*.json'))]
	other_sizes = [path.stat().st_size for path in SITE_FOLDER.rglob('*') if path.is_file() and TABLES_FOLDER not in path.parents]
	return table_sizes + [['site total', sum(size for _, size, _ in table_sizes) + sum(other_sizes), None]]


def judge_block_check(check_id, title, found, expected, is_acceptable):
	return {'id': check_id, 'title': title, 'expected': expected, 'found': found, 'status': 'passed' if is_acceptable else 'failed', 'as_expected': is_acceptable}


def run_block_checks(studies, tables_folder):
	"""D18, the file format and the size limit, on the block files written to tables_folder; one result per check."""
	files = {disease['id']: read_block_file(tables_folder / f"{disease['id']}.json") for disease in studies['diseases']}
	pair_counts = [count_reference_pair(files[disease['id']], disease) for disease in studies['diseases']]
	pair_expected = [[disease['id']] + disease['checks']['reference_funnel'] + [disease['checks']['reference_first_stays']] for disease in studies['diseases']]
	format_problems = [problem for disease_id, blocks in files.items() for problem in list_format_problems(blocks, disease_id)]
	sizes = measure_site(tables_folder)
	return [
		judge_block_check('D18', 'Reference pair: disease, used either drug, R4, F2, F3, F4, first stays with F2 to F5 on', pair_counts, pair_expected, pair_counts == pair_expected),
		judge_block_check('Format', 'Block files read back: problems with the layout', format_problems, [], format_problems == []),
		judge_block_check('Size', 'Bytes per file, stored and compressed for download; site total at most 100 MB', sizes, SIZE_LIMIT_BYTES, sizes[-1][1] <= SIZE_LIMIT_BYTES),
	]
