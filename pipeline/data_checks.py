from raw_load import CLAIMS_TABLES, read_column_types

EXPECTED_ROWS = [['condition_occurrence', 12695221], ['death', 4635], ['drug_exposure', 5423469], ['observation_period', 90217], ['person', 100000], ['procedure_occurrence', 11897410], ['visit_occurrence', 4785453]]
UNIQUE_KEYS = {'person': 'person_id', 'observation_period': 'person_id', 'death': 'person_id', 'visit_occurrence': 'visit_occurrence_id', 'condition_occurrence': 'condition_occurrence_id', 'procedure_occurrence': 'procedure_occurrence_id', 'drug_exposure': 'drug_exposure_id'}
DATED_TABLES = (('visit_occurrence', 'visit_start_date', 'visit_end_date'), ('condition_occurrence', 'condition_start_date', 'condition_end_date'), ('procedure_occurrence', 'procedure_date', 'procedure_date'), ('drug_exposure', 'drug_exposure_start_date', 'drug_exposure_end_date'))
EXPECTED_DATE_PROBLEMS = [['condition_occurrence', 0, 0, 0, 0, 0, 0, 0], ['drug_exposure', 0, 0, 0, 0, 0, 146166, 7027], ['procedure_occurrence', 0, 0, 0, 0, 0, 0, 0], ['visit_occurrence', 0, 0, 0, 0, 0, 0, 0]]


def equal_to(expected):
	return lambda found: found == expected


def at_least(minimum):
	return lambda found: found >= minimum


def union_sorted(parts):
	"""Join queries of one row each and sort the rows on the first column, so the order never depends on how the database runs them."""
	return 'SELECT * FROM (' + ' UNION ALL '.join(parts) + ') ORDER BY 1'


def count_rows_query():
	return union_sorted(f"SELECT '{table}', count(*) FROM {table}" for table in CLAIMS_TABLES)


def repeated_keys_query():
	return union_sorted(f"SELECT '{table}', count(*) - count(DISTINCT {key}) FROM {table}" for table, key in UNIQUE_KEYS.items())


def broken_links_query():
	patient_links = [f"SELECT '{table} patient', count_if(person.person_id IS NULL) FROM {table} LEFT JOIN person USING (person_id)" for table in CLAIMS_TABLES[1:]]
	visit_links = [f"SELECT '{table} visit', count_if(record.visit_occurrence_id IS NOT NULL AND visit.person_id IS DISTINCT FROM record.person_id) FROM {table} AS record LEFT JOIN visit_occurrence AS visit USING (visit_occurrence_id)" for table in ('condition_occurrence', 'procedure_occurrence', 'drug_exposure')]
	return union_sorted(patient_links + visit_links)


def date_problems_query():
	"""Per table: no period, start outside the period, before birth, after death, end before start, end after the period, end after death."""
	parts = [f"""SELECT '{table}', count_if(observation_period_id IS NULL), count_if({start} NOT BETWEEN observation_period_start_date AND observation_period_end_date),
		count_if({start} < make_date(year_of_birth, month_of_birth, day_of_birth)), count_if({start} > death_date), count_if({end} < {start}),
		count_if({end} > observation_period_end_date), count_if({end} > death_date)
		FROM {table} JOIN person USING (person_id) LEFT JOIN observation_period USING (person_id) LEFT JOIN death USING (person_id)""" for table, start, end in DATED_TABLES]
	return union_sorted(parts)


def patients_without_records_query():
	return 'SELECT count(*) FROM person WHERE ' + ' AND '.join(f'person_id NOT IN (SELECT person_id FROM {table})' for table in CLAIMS_TABLES[1:])


def find_column_differences(connection):
	"""Tables whose columns, in order, differ from the official OMOP v5.2.2 definitions."""
	return [table for table in CLAIMS_TABLES if [row[0] for row in connection.execute(f'DESCRIBE {table}').fetchall()] != list(read_column_types(table))]


def list_raw_checks():
	"""D1 to D6 of study_specs section 4: (id, title, query, expected, accept, on_failure)."""
	return [
		('D1', 'Rows per table', count_rows_query(), EXPECTED_ROWS, equal_to(EXPECTED_ROWS), 'stop'),
		('D3', 'Repeated row IDs; repeated patients in person, death and observation_period', repeated_keys_query(), sorted([table, 0] for table in UNIQUE_KEYS), equal_to(sorted([table, 0] for table in UNIQUE_KEYS)), 'stop'),
		('D4', 'Records of unknown patients; visit IDs of a missing visit or another patient', broken_links_query(), '0 on every line', lambda found: all(row[1] == 0 for row in found), 'stop'),
		('D5', 'Per table: no period, start outside the period, before birth, after death, end before start, end after the period, end after death', date_problems_query(), EXPECTED_DATE_PROBLEMS, equal_to(EXPECTED_DATE_PROBLEMS), 'stop'),
		('D6', 'Patients without any record', patients_without_records_query(), 9783, equal_to(9783), 'known problem'),
	]


def describe_found(rows):
	return rows[0][0] if len(rows) == 1 and len(rows[0]) == 1 else [list(row) for row in rows]


def judge(check_id, title, found, expected, is_acceptable, on_failure):
	status = ('passed' if is_acceptable else 'failed') if on_failure == 'stop' else 'known problem'
	return {'id': check_id, 'title': title, 'expected': expected, 'found': found, 'status': status, 'as_expected': is_acceptable}


def run_query_check(connection, check):
	check_id, title, query, expected, accept, on_failure = check
	found = describe_found(connection.execute(query).fetchall())
	return judge(check_id, title, found, expected, accept(found), on_failure)


def run_raw_checks(connection):
	"""Run D1 to D6 on the loaded raw tables and return one result per check."""
	column_differences = find_column_differences(connection)
	column_check = judge('D2', 'Tables whose columns or column order differ from OMOP v5.2', column_differences, [], column_differences == [], 'stop')
	return sorted([column_check] + [run_query_check(connection, check) for check in list_raw_checks()], key=lambda result: int(result['id'][1:]))
