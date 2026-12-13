from data_checks import at_least, equal_to, run_query_check
from facts import HOSPITAL_CONDITION_TYPE, HOSPITAL_PROCEDURE_TYPE, HOSPITAL_VISIT
from settings import list_code_lists

EXPECTED_DIFFERENT_CODES = 166
EXPECTED_STAY_RATES = [['2008 Q1', 40.3], ['2008 Q2', 32.4], ['2008 Q3', 30.1], ['2008 Q4', 28.0], ['2009 Q1', 27.3], ['2009 Q2', 26.1], ['2009 Q3', 24.3], ['2009 Q4', 23.1], ['2010 Q1', 21.0], ['2010 Q2', 19.1], ['2010 Q3', 15.7], ['2010 Q4', 11.3]]
METFORMIN = 1503297
FEMALE = 8532
QUARTER_FIRST_DAYS = "SELECT quarter_start::DATE AS quarter_start, (quarter_start + INTERVAL 3 MONTH)::DATE AS next_start FROM generate_series(DATE '2008-01-01', DATE '2010-10-01', INTERVAL 3 MONTH) AS series(quarter_start)"

UNCLEAR_HOSPITAL_ROWS = f"""
	WITH diagnosis_code AS (SELECT replace(concept_code, '.', '') AS code, concept_class_id LIKE '%billing%' AS is_valid_diagnosis FROM concept WHERE vocabulary_id = 'ICD9CM'),
	procedure_code AS (SELECT replace(concept_code, '.', '') AS code, concept_class_id LIKE '%billing%' AS is_valid_procedure FROM concept WHERE vocabulary_id = 'ICD9Proc')
	SELECT count(*) FROM procedure_occurrence JOIN diagnosis_code ON diagnosis_code.code = procedure_source_value LEFT JOIN procedure_code ON procedure_code.code = procedure_source_value
	WHERE procedure_type_concept_id = {HOSPITAL_PROCEDURE_TYPE} AND regexp_full_match(procedure_source_value, '[0-9]{{3,4}}')
		AND NOT coalesce(is_valid_diagnosis AND NOT is_valid_procedure, false) AND NOT coalesce(is_valid_procedure AND NOT is_valid_diagnosis, false)
"""

STAY_RATES = f"""
	WITH quarter AS ({QUARTER_FIRST_DAYS}),
	observed AS (SELECT quarter_start, sum(greatest(0, least(observation_period_end_date, next_start - 1) - greatest(observation_period_start_date, quarter_start) + 1)) AS observed_days FROM quarter, observation_period GROUP BY 1),
	stays AS (SELECT quarter_start, count(stay_date) AS stays FROM quarter LEFT JOIN hospital_stay ON stay_date >= quarter_start AND stay_date < next_start GROUP BY 1)
	SELECT strftime(quarter_start, '%Y') || ' Q' || quarter(quarter_start), round(100 * 365.25 * stays / observed_days, 1) FROM stays JOIN observed USING (quarter_start) ORDER BY quarter_start
"""

UNLINKED_STAY_ROWS = f"""
	SELECT list_id, count_if(visit_concept_id IS DISTINCT FROM {HOSPITAL_VISIT}), count(*), round(100 * count_if(visit_concept_id IS DISTINCT FROM {HOSPITAL_VISIT}) / count(*), 1)
	FROM condition_occurrence AS record JOIN listed_code ON code = condition_source_value AND flag IS NOT NULL LEFT JOIN visit_occurrence AS visit ON visit.visit_occurrence_id = record.visit_occurrence_id
	WHERE condition_type_concept_id = {HOSPITAL_CONDITION_TYPE} GROUP BY 1 ORDER BY 1
"""

DIABETES_BY_METFORMIN = f"""
	WITH medicated AS (SELECT person_id, bool_or(ingredient_concept_id = {METFORMIN}) AS uses_metformin FROM drug_start GROUP BY 1),
	diabetic AS (SELECT DISTINCT person_id FROM diagnosis JOIN listed_code USING (code) WHERE list_id = 'type_2_diabetes')
	SELECT round(100 * count(diabetic.person_id) FILTER (WHERE uses_metformin) / count_if(uses_metformin), 1), round(100 * count(diabetic.person_id) FILTER (WHERE NOT uses_metformin) / count_if(NOT uses_metformin), 1)
	FROM medicated LEFT JOIN diabetic ON diabetic.person_id = medicated.person_id
"""


def patients_per_disease_query(disease_ids):
	quoted_ids = ', '.join(f"'{disease_id}'" for disease_id in disease_ids)
	return f'SELECT list_id, count(DISTINCT person_id) FROM diagnosis JOIN listed_code USING (code) WHERE list_id IN ({quoted_ids}) GROUP BY 1 ORDER BY 1'


def parent_codes_query(parent_checks):
	"""Codes by rule against ICD-9-CM codes whose valid 'Maps to' target lies under the parent concept: [disease, by rule, by parent, in both]."""
	parent_rows = ', '.join(f"('{disease_id}', {parent_concept_id})" for disease_id, parent_concept_id, _ in parent_checks)
	return f"""WITH parent(list_id, parent_concept_id) AS (VALUES {parent_rows}),
		by_rule AS (SELECT list_id, code FROM listed_code JOIN parent USING (list_id)),
		by_parent AS (SELECT DISTINCT list_id, replace(source.concept_code, '.', '') AS code FROM parent JOIN concept_ancestor ON ancestor_concept_id = parent_concept_id
			JOIN concept_relationship ON concept_id_2 = descendant_concept_id AND relationship_id = 'Maps to' AND concept_relationship.invalid_reason IS NULL
			JOIN concept AS source ON source.concept_id = concept_id_1 AND source.vocabulary_id = 'ICD9CM')
		SELECT coalesce(by_rule.list_id, by_parent.list_id) AS list_id, count(by_rule.code), count(by_parent.code), count(by_rule.code) FILTER (WHERE by_parent.code IS NOT NULL)
		FROM by_rule FULL JOIN by_parent ON by_parent.list_id = by_rule.list_id AND by_parent.code = by_rule.code GROUP BY 1 ORDER BY 1"""


def vocabulary_coverage_query(ingredient_ids):
	return f"""SELECT * FROM (SELECT list_id, count(*) FROM listed_code GROUP BY 1
		UNION ALL SELECT 'different codes', count(DISTINCT code) FROM listed_code
		UNION ALL SELECT 'ingredients', count(*) FROM concept WHERE concept_id IN ({', '.join(map(str, ingredient_ids))}) AND concept_class_id = 'Ingredient' AND standard_concept = 'S') ORDER BY 1"""


def list_ingredient_ids(studies):
	return sorted({drug['ingredient_concept_id'] for disease in studies['diseases'] for drug in disease['drugs']})


def list_parent_checks(studies):
	return [(disease['id'], disease['checks']['parent_concept_id_with_same_codes'], disease['expected_code_count']) for disease in studies['diseases'] if 'parent_concept_id_with_same_codes' in disease['checks']]


def list_fact_checks(studies):
	"""D7 to D17 and D19 of study_specs section 4: (id, title, query, expected, accept, on_failure)."""
	patients_expected = sorted([disease['id'], disease['checks']['patients_with_diagnosis']] for disease in studies['diseases'])
	parent_expected = sorted([disease_id, count, count, count] for disease_id, _, count in list_parent_checks(studies))
	unlinked_expected = sorted([stay_code['id'], 0] for stay_code in studies['stay_codes'])
	ingredient_ids = list_ingredient_ids(studies)
	coverage_expected = sorted([[code_list['id'], code_list['expected_code_count']] for code_list in list_code_lists(studies)] + [['different codes', EXPECTED_DIFFERENT_CODES], ['ingredients', len(ingredient_ids)]])
	return [
		('D7', 'Patients per disease after the repair', patients_per_disease_query([disease['id'] for disease in studies['diseases']]), patients_expected, equal_to(patients_expected), 'stop'),
		('D8', 'Codes by rule against codes by OMOP parent: disease, by rule, by parent, in both', parent_codes_query(list_parent_checks(studies)), parent_expected, equal_to(parent_expected), 'stop'),
		('D9', 'Codes per list found in the vocabulary, different codes, ingredients found', vocabulary_coverage_query(ingredient_ids), coverage_expected, equal_to(coverage_expected), 'stop'),
		('D10', 'Share of drug rows given during a visit that lead to an ingredient, %', 'SELECT round(100 * count_if(drug_concept_id IN (SELECT drug_concept_id FROM drug_ingredient)) / count(*), 1) FROM drug_exposure WHERE visit_occurrence_id IS NOT NULL', 84.2, at_least(80), 'stop'),
		('D11', 'Exact copies in condition_occurrence (all columns but the row ID), %', 'SELECT round(100 * (count(*) - (SELECT count(*) FROM (SELECT DISTINCT * EXCLUDE (condition_occurrence_id) FROM condition_occurrence))) / count(*), 1) FROM condition_occurrence', 19.1, equal_to(19.1), 'known problem'),
		('D12', 'Hospital stays: rows, patients', f'SELECT count(*), count(DISTINCT person_id) FROM visit_occurrence WHERE visit_concept_id = {HOSPITAL_VISIT}', [[56990, 32320]], equal_to([[56990, 32320]]), 'stop'),
		('D13', 'Death dates on day 1 of the month, %', 'SELECT round(100 * count_if(day(death_date) = 1) / count(*), 1) FROM death', 100.0, equal_to(100.0), 'known problem'),
		('D13', 'Deaths whose date is not the end of the observation period', 'SELECT count_if(death_date IS DISTINCT FROM observation_period_end_date) FROM death LEFT JOIN observation_period USING (person_id)', 0, equal_to(0), 'stop'),
		('D14', 'Unclear hospital rows of misplaced codes, left out', UNCLEAR_HOSPITAL_ROWS, 114601, equal_to(114601), 'known problem'),
		('D15', 'Hospital stays per 100 patient-years in each quarter, all patients', STAY_RATES, EXPECTED_STAY_RATES, equal_to(EXPECTED_STAY_RATES), 'known problem'),
		('D16', 'Women among patients with prostate cancer (185), %', f"SELECT round(100 * count_if(gender_concept_id = {FEMALE}) / count(*), 1) FROM (SELECT DISTINCT person_id FROM diagnosis WHERE code = '185') JOIN person USING (person_id)", 56.1, equal_to(56.1), 'known problem'),
		('D17', 'Type 2 diabetes among metformin users and among other drug users, %', DIABETES_BY_METFORMIN, [[78.3, 76.8]], equal_to([[78.3, 76.8]]), 'known problem'),
		('D19', 'Hospital diagnosis rows with a stay code and no hospital stay to link to: list, rows without a stay, all rows, %', UNLINKED_STAY_ROWS, '0 rows without a stay on every line', lambda found: [row[:2] for row in found] == unlinked_expected, 'stop'),
	]


def run_fact_checks(connection, studies):
	"""Run D7 to D17 and D19 on the fact tables and the raw tables; return one result per check."""
	return [run_query_check(connection, check) for check in list_fact_checks(studies)]
