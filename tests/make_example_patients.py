import sys
from datetime import date
from pathlib import Path

PROJECT_FOLDER = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PROJECT_FOLDER / 'pipeline'))

from block_file import write_block_file
from settings import STUDY_START

OUTPUT_PATH = PROJECT_FOLDER / 'site' / 'tests' / 't2_patients.json'
USUAL_START = '2009-03-01'
USUAL = {'first_record': '2008-01-01', 'diagnoses': ('2008-02-01', '2008-03-01'), 'drug_a': None, 'drug_b': None, 'stays': (), 'last_record': '2010-12-31', 'death': None}
PATIENTS = {
	'Ann': {'drug_a': USUAL_START, 'drug_b': '2009-09-01', 'stays': ('2009-12-01',)},
	'Bob': {'drug_a': USUAL_START, 'stays': ('2009-06-01',), 'diagnoses': ('2008-02-01',)},
	'Cora': {'drug_a': USUAL_START, 'drug_b': USUAL_START},
	'Dan': {'drug_a': '2009-04-01', 'drug_b': USUAL_START, 'last_record': '2009-09-01'},
	'Eve': {'drug_a': USUAL_START, 'drug_b': '2009-06-01', 'stays': ('2009-06-01',)},
	'Finn': {'drug_a': USUAL_START, 'stays': ('2009-05-01',), 'diagnoses': ('2009-04-01', '2009-05-01')},
	'Gail': {'drug_b': USUAL_START, 'stays': ('2009-04-01',), 'first_record': '2008-12-01', 'diagnoses': ('2008-12-01', '2009-01-01')},
	'Hugo': {'drug_a': USUAL_START, 'stays': (USUAL_START, '2009-05-10')},
	'Ida': {'drug_b': USUAL_START, 'stays': ('2008-03-01',)},
	'Jon': {'drug_b': USUAL_START, 'stays': ('2008-02-29', '2010-03-01')},
	'Kim': {'drug_a': USUAL_START, 'stays': ('2010-03-02',)},
	'Leo': {'drug_a': USUAL_START, 'death': '2009-07-01', 'last_record': '2009-07-01'},
	'Mia': {'drug_b': USUAL_START, 'last_record': USUAL_START},
	'Nils': {'drug_a': USUAL_START, 'diagnoses': ()},
	'Olga': {'drug_a': '2010-02-01', 'drug_b': '2010-03-01', 'stays': ('2010-09-01',)},
	'Pia': {'drug_b': '2010-08-01', 'last_record': '2010-10-01'},
	'Quin': {'drug_a': USUAL_START, 'stays': ('2009-03-11', '2009-04-10', '2010-04-05')},
	'Rosa': {'drug_a': USUAL_START, 'drug_b': '2009-04-30', 'stays': ('2009-03-31',), 'death': '2010-01-01', 'last_record': '2010-01-01'},
}


def to_day(text):
	return (date.fromisoformat(text) - date.fromisoformat(STUDY_START)).days if text else None


def list_drug_starts(patient):
	return sorted((to_day(patient[name]), drug) for drug, name in enumerate(('drug_a', 'drug_b')) if patient[name])


def make_example_blocks():
	"""The 18 patients of test T2 (study_specs section 5) in the layout of a disease file, in alphabetical order."""
	patients = [USUAL | changes for changes in PATIENTS.values()]
	starts = [list_drug_starts(patient) for patient in patients]
	stay_days = [to_day(text) for patient in patients for text in patient['stays']]
	values = {
		'birth_day': [to_day('1940-01-01')] * len(patients), 'is_woman': [1] * len(patients),
		'first_record_day': [to_day(patient['first_record']) for patient in patients], 'last_record_day': [to_day(patient['last_record']) for patient in patients],
		'death_day': [to_day(patient['death']) for patient in patients],
		'first_diagnosis_day': [to_day((*patient['diagnoses'], None)[0]) for patient in patients], 'second_diagnosis_day': [to_day((*patient['diagnoses'], None, None)[1]) for patient in patients],
	}
	drug_start = {'count': [len(days) for days in starts], 'day': [day for days in starts for day, _ in days], 'drug': [drug for days in starts for _, drug in days], 'visits_before': [0 for days in starts for _ in days]}
	hospital_stay = {'count': [len(patient['stays']) for patient in patients], 'day': stay_days, 'codes': [0] * len(stay_days)}
	return {'disease': 'example', 'patients': len(patients), 'values': values, 'events': {'drug_start': drug_start, 'hospital_stay': hospital_stay}}


if __name__ == '__main__':
	write_block_file(OUTPUT_PATH, make_example_blocks())
