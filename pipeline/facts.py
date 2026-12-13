from settings import list_code_lists

HOSPITAL_PROCEDURE_TYPE = 38000251
HOSPITAL_CONDITION_TYPE = 38000200
HOSPITAL_VISIT = 9201

LISTED_CODES = """
	CREATE OR REPLACE TABLE listed_code AS
	SELECT DISTINCT list_id, replace(concept_code, '.', '') AS code, flag
	FROM concept JOIN code_pattern ON regexp_full_match(replace(concept_code, '.', ''), pattern) WHERE vocabulary_id = 'ICD9CM'
"""

DIAGNOSES = f"""
	CREATE OR REPLACE TABLE diagnosis AS
	SELECT person_id, condition_source_value AS code, condition_start_date AS diagnosis_date FROM condition_occurrence
	UNION SELECT person_id, procedure_source_value, procedure_date FROM procedure_occurrence
	WHERE procedure_type_concept_id <> {HOSPITAL_PROCEDURE_TYPE} AND regexp_full_match(procedure_source_value, '[0-9]{{3,4}}')
"""

DRUG_INGREDIENTS = """
	CREATE OR REPLACE TABLE drug_ingredient AS
	WITH stored_drug AS (SELECT DISTINCT drug_concept_id FROM drug_exposure WHERE drug_concept_id <> 0),
	reached AS (
		SELECT drug_concept_id, drug_concept_id AS reached_concept_id FROM stored_drug
		UNION SELECT drug_concept_id, concept_id_2 FROM stored_drug JOIN concept_relationship ON concept_id_1 = drug_concept_id AND relationship_id = 'Maps to' AND invalid_reason IS NULL)
	SELECT DISTINCT drug_concept_id, ancestor_concept_id AS ingredient_concept_id
	FROM reached JOIN concept_ancestor ON descendant_concept_id = reached_concept_id
	JOIN concept ON concept_id = ancestor_concept_id AND concept_class_id = 'Ingredient' AND standard_concept = 'S' AND vocabulary_id IN ('RxNorm', 'RxNorm Extension')
"""

DRUG_STARTS = """
	CREATE OR REPLACE TABLE drug_start AS
	SELECT person_id, ingredient_concept_id, min(drug_exposure_start_date) AS start_date FROM drug_exposure JOIN drug_ingredient USING (drug_concept_id) GROUP BY ALL
"""

HOSPITAL_STAYS = f"""
	CREATE OR REPLACE TABLE hospital_stay AS
	WITH stay_code AS (
		SELECT DISTINCT visit_occurrence_id, flag FROM condition_occurrence JOIN listed_code ON code = condition_source_value
		WHERE condition_type_concept_id = {HOSPITAL_CONDITION_TYPE} AND flag IS NOT NULL)
	SELECT person_id, visit_start_date AS stay_date, coalesce(bit_or(flag), 0) AS codes
	FROM visit_occurrence LEFT JOIN stay_code USING (visit_occurrence_id) WHERE visit_concept_id = {HOSPITAL_VISIT} GROUP BY ALL
"""


def store_code_patterns(connection, studies):
	connection.execute('CREATE OR REPLACE TABLE code_pattern (list_id VARCHAR, pattern VARCHAR, flag INTEGER)')
	rows = [(code_list['id'], code_list['icd9_code_pattern'], code_list.get('flag')) for code_list in list_code_lists(studies)]
	connection.executemany('INSERT INTO code_pattern VALUES (?, ?, ?)', rows)


def create_facts(connection, studies):
	"""Build the repaired general tables that the blocks and the data checks read.

	listed_code: list, code without dot, stay flag. diagnosis: patient, code, date (rule 2.3, R9, R10, decisions 8 and 13).
	drug_ingredient and drug_start: first use per patient and ingredient (R2, rule 2.4). hospital_stay: one per patient and start date, with the flags of the stay codes linked by visit (R9, 2.5).
	"""
	store_code_patterns(connection, studies)
	for statement in (LISTED_CODES, DIAGNOSES, DRUG_INGREDIENTS, DRUG_STARTS, HOSPITAL_STAYS):
		connection.execute(statement)
