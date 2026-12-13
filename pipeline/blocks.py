from settings import STUDY_START

FEMALE = 8532
MALE = 8507

UNIVERSE = """
	universe AS (
		SELECT person_id, row_number() OVER (ORDER BY person_id) - 1 AS position FROM (
			SELECT person_id FROM diagnosis JOIN listed_code USING (code) WHERE list_id = $disease
			INTERSECT SELECT person_id FROM drug_start WHERE list_contains($ingredients, ingredient_concept_id)))
"""

PATIENT_VALUES = f"""
	WITH {UNIVERSE},
	diagnosis_day AS (SELECT person_id, list_id, diagnosis_date - DATE '{STUDY_START}' AS day FROM diagnosis JOIN listed_code USING (code) JOIN universe USING (person_id)),
	disease_days AS (SELECT person_id, list_sort(list(DISTINCT day)) AS days FROM diagnosis_day WHERE list_id = $disease GROUP BY 1),
	condition_days AS (SELECT person_id, {{condition_columns}} FROM diagnosis_day GROUP BY 1)
	SELECT make_date(year_of_birth, month_of_birth, day_of_birth) - DATE '{STUDY_START}' AS birth_day, CASE gender_concept_id WHEN {FEMALE} THEN 1 WHEN {MALE} THEN 0 END AS is_woman,
		observation_period_start_date - DATE '{STUDY_START}' AS first_record_day, observation_period_end_date - DATE '{STUDY_START}' AS last_record_day, death_date - DATE '{STUDY_START}' AS death_day,
		days[1] AS first_diagnosis_day, days[2] AS second_diagnosis_day, condition_days.* EXCLUDE (person_id)
	FROM universe LEFT JOIN person USING (person_id) LEFT JOIN observation_period USING (person_id) LEFT JOIN death USING (person_id)
		LEFT JOIN disease_days USING (person_id) LEFT JOIN condition_days USING (person_id)
	ORDER BY position
"""

DRUG_STARTS = f"""
	WITH {UNIVERSE},
	first_use AS (SELECT position, person_id, ingredient_concept_id, start_date FROM drug_start JOIN universe USING (person_id) WHERE list_contains($ingredients, ingredient_concept_id))
	SELECT position, start_date - DATE '{STUDY_START}' AS day, list_position($ingredients, ingredient_concept_id) - 1 AS drug, count(DISTINCT visit_occurrence_id) AS visits_before
	FROM first_use LEFT JOIN visit_occurrence AS visit ON visit.person_id = first_use.person_id AND visit_start_date BETWEEN start_date - 365 AND start_date - 1
	GROUP BY position, start_date, ingredient_concept_id ORDER BY position, day, drug
"""

HOSPITAL_STAYS = f"""
	WITH {UNIVERSE}
	SELECT position, stay_date - DATE '{STUDY_START}' AS day, codes FROM hospital_stay JOIN universe USING (person_id) ORDER BY position, day
"""


def fetch_columns(connection, query, parameters):
	"""Run a query and return {column name: list of values}, in the order of the rows."""
	result = connection.execute(query, parameters)
	names = [column[0] for column in result.description]
	columns = list(zip(*result.fetchall())) or [()] * len(names)
	return {name: list(column) for name, column in zip(names, columns)}


def condition_columns(studies):
	condition_ids = [condition['id'] for condition in studies['diseases'] + studies['conditions']]
	return ', '.join(f"min(day) FILTER (WHERE list_id = '{condition_id}') AS \"condition_day.{condition_id}\"" for condition_id in condition_ids)


def to_events(columns, patients):
	"""Turn rows with a patient position into an event list: one count per patient, then one entry per event."""
	counts = [0] * patients
	for position in columns['position']:
		counts[position] += 1
	return {'count': counts} | {name: column for name, column in columns.items() if name != 'position'}


def build_blocks(connection, studies, disease):
	"""Build blocks P, C, D and E of one disease from the fact tables (architecture 3.2); patients are ordered by their original ID."""
	parameters = {'disease': disease['id'], 'ingredients': [drug['ingredient_concept_id'] for drug in disease['drugs']]}
	values = fetch_columns(connection, PATIENT_VALUES.format(condition_columns=condition_columns(studies)), parameters)
	patients = len(values['birth_day'])
	drug_starts = to_events(fetch_columns(connection, DRUG_STARTS, parameters), patients)
	hospital_stays = to_events(fetch_columns(connection, HOSPITAL_STAYS, parameters), patients)
	return {'disease': disease['id'], 'patients': patients, 'values': values, 'events': {'drug_start': drug_starts, 'hospital_stay': hospital_stays}}
