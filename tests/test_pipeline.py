import sys
from datetime import date
from pathlib import Path

TESTS_FOLDER = Path(__file__).resolve().parent
sys.path.insert(0, str(TESTS_FOLDER.parent / 'pipeline'))

import duckdb

from blocks import build_blocks
from facts import create_facts
from raw_load import CLAIMS_FORMAT, load_csv
from settings import STUDY_START, read_studies

RAW_ROWS_FOLDER = TESTS_FOLDER / 'raw_rows'
TEST_DISEASE = 'type_2_diabetes'
METFORMIN, GLIPIZIDE, ROSIGLITAZONE = 0, 2, 6
NOT_BUILT = ('k', 'l')


def to_day(text):
	return (date.fromisoformat(text) - date.fromisoformat(STUDY_START)).days


def list_patient_events(event_list, position):
	"""The events of one patient as rows of {field: value}."""
	first = sum(event_list['count'][:position])
	fields = [name for name in event_list if name != 'count']
	return [{field: event_list[field][index] for field in fields} for index in range(first, first + event_list['count'][position])]


def list_code_lists_of(connection, person_id):
	return [row[0] for row in connection.execute('SELECT DISTINCT list_id FROM diagnosis JOIN listed_code USING (code) WHERE person_id = ? ORDER BY 1', [person_id]).fetchall()]


def build_test_facts(connection, studies):
	"""Load the made-up raw rows of tests/raw_rows into the database, build the facts and the blocks of the test disease."""
	for path in sorted(RAW_ROWS_FOLDER.glob('*.csv')):
		load_csv(connection, path.stem, path, CLAIMS_FORMAT)
	create_facts(connection, studies)
	[disease] = [disease for disease in studies['diseases'] if disease['id'] == TEST_DISEASE]
	return build_blocks(connection, studies, disease)


def list_cases(connection, blocks):
	"""T1 of study_specs section 5: (case, title, found, expected). Patients are in the order of their original ID: persons 1 and 3 to 8."""
	drug_starts, hospital_stays, values = blocks['events']['drug_start'], blocks['events']['hospital_stay'], blocks['values']
	first_patient_drugs = list_patient_events(drug_starts, 0)
	pill_drugs = [[event['drug'], event['day']] for event in list_patient_events(drug_starts, 5)]
	return [
		('a', 'Three identical rows of 25000 on 1 Feb 2008: diagnosis rows, first and second diagnosis day', [connection.execute('SELECT count(*) FROM diagnosis WHERE person_id = 1').fetchone()[0], values['first_diagnosis_day'][0], values['second_diagnosis_day'][0]], [1, to_day('2008-02-01'), None]),
		('b', 'Condition 25001: code lists of the patient', list_code_lists_of(connection, 2), []),
		('c', 'Condition 25002: code lists of the patient', list_code_lists_of(connection, 3), [TEST_DISEASE]),
		('d', 'Procedure row 340, not hospital: code lists of the patient', list_code_lists_of(connection, 4), ['multiple_sclerosis', TEST_DISEASE]),
		('e', 'Procedure row 340, hospital: code lists of the patient', list_code_lists_of(connection, 5), [TEST_DISEASE]),
		('f', 'Procedure row 4019, not hospital: code lists of the patient', list_code_lists_of(connection, 6), ['high_blood_pressure', TEST_DISEASE]),
		('g', 'Pill with metformin and glipizide on 1 Mar 2009: drug and first use day', pill_drugs, [[METFORMIN, to_day('2009-03-01')], [GLIPIZIDE, to_day('2009-03-01')]]),
		('h', 'The same pill, pair metformin and rosiglitazone: metformin first use day, rosiglitazone used', [pill_drugs[0][1], ROSIGLITAZONE in [drug for drug, _ in pill_drugs]], [to_day('2009-03-01'), False]),
		('i', 'Metformin on 5 May and 1 Mar 2009: first use day', first_patient_drugs[0]['day'], to_day('2009-03-01')),
		('j', 'Two visits 9201 on the same day and one visit 9202: hospital stays', len(list_patient_events(hospital_stays, 6)), 1),
		('m', 'Visits 366, 365, 1 and 0 days before the first use: visits before', first_patient_drugs[0]['visits_before'], 2),
	]


def run_known_answer_tests():
	"""Run T1 on made-up raw rows through the same facts and blocks code as the pipeline; return one result per case."""
	with duckdb.connect() as connection:
		cases = list_cases(connection, build_test_facts(connection, read_studies()))
	results = [{'id': f'T1 {case}', 'title': title, 'expected': expected, 'found': found, 'status': 'passed' if found == expected else 'failed', 'as_expected': found == expected} for case, title, found, expected in cases]
	return results + [{'id': f'T1 {case}', 'title': 'Age at day 0, calculated in the browser', 'expected': None, 'found': None, 'status': 'not built', 'as_expected': None} for case in NOT_BUILT]


if __name__ == '__main__':
	test_results = run_known_answer_tests()
	for result in test_results:
		print(result['id'], result['status'], result['found'])
	assert all(result['status'] != 'failed' for result in test_results)
