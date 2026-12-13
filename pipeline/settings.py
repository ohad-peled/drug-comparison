import json
from pathlib import Path

import duckdb

PIPELINE_FOLDER = Path(__file__).resolve().parent
PROJECT_FOLDER = PIPELINE_FOLDER.parent
DATA_FOLDER = PROJECT_FOLDER / 'data'
WORK_FOLDER = PROJECT_FOLDER / 'work'
TEMPORARY_FOLDER = WORK_FOLDER / 'temporary'
DATABASE_PATH = WORK_FOLDER / 'work.duckdb'
SITE_FOLDER = PROJECT_FOLDER / 'site'
TABLES_FOLDER = SITE_FOLDER / 'tables'
STUDIES_PATH = SITE_FOLDER / 'studies.json'
DEFINITIONS_PATH = PIPELINE_FOLDER / 'omop_cdm_5_2_2.sql'
CONNECTION_SETTINGS = {'memory_limit': '8GB', 'temp_directory': str(TEMPORARY_FOLDER)}
STUDY_START = '2008-01-01'


def read_studies():
	return json.loads(STUDIES_PATH.read_text(encoding='utf-8'))


def list_code_lists(studies):
	"""Every list of diagnosis codes in the study settings: the diseases, the other conditions and the stay codes."""
	return [code_list for group in ('diseases', 'conditions', 'stay_codes') for code_list in studies[group]]


def open_database(database_path, read_only):
	connection = duckdb.connect(str(database_path), read_only=read_only, config=CONNECTION_SETTINGS)
	connection.execute('SET enable_progress_bar = false')
	return connection
