import gzip
import re
import zipfile
from pathlib import Path

from settings import DATA_FOLDER, DEFINITIONS_PATH, TEMPORARY_FOLDER, open_database

CLAIMS_TABLES = ('person', 'observation_period', 'death', 'visit_occurrence', 'condition_occurrence', 'procedure_occurrence', 'drug_exposure')
VOCABULARY_TABLES = ('concept', 'concept_relationship', 'concept_ancestor')
DATABASE_TYPES = {'INTEGER': 'INTEGER', 'BIGINT': 'BIGINT', 'NUMERIC': 'DOUBLE', 'DATE': 'DATE', 'TIMESTAMP': 'TIMESTAMP'}
CLAIMS_FORMAT = {'delimiter': ',', 'quote': '"', 'date': '%Y-%m-%d', 'timestamp': '%Y-%m-%d %H:%M:%S'}
VOCABULARY_FORMAT = {'delimiter': '\t', 'quote': '', 'date': '%Y%m%d', 'timestamp': '%Y%m%d'}


def read_column_types(table_name):
	"""Return {column name: database type} of one table, in the order of the official OMOP v5.2.2 definitions."""
	definitions = DEFINITIONS_PATH.read_text(encoding='utf-8')
	table_body = re.search(rf'CREATE TABLE {table_name}\s*\((.*?)\)\s*;', definitions, re.DOTALL)[1]
	column_matches = (re.match(r'\s*(\w+)\s+(\w+)', line) for line in table_body.split('\n'))
	return {match[1]: DATABASE_TYPES.get(match[2], 'VARCHAR') for match in column_matches if match}


def read_header(csv_path, delimiter):
	opener = gzip.open if csv_path.suffix == '.gz' else open
	with opener(csv_path, 'rt', encoding='utf-8') as stream:
		return stream.readline().rstrip('\n').split(delimiter)


def load_csv(connection, table_name, csv_path, file_format):
	"""Create one table from a text file with the official column types; a value that does not convert stops the load."""
	official_types = read_column_types(table_name)
	column_types = {name.lower(): official_types.get(name.lower(), 'VARCHAR') for name in read_header(csv_path, file_format['delimiter'])}
	options = f"header=true, auto_detect=false, delim='{file_format['delimiter']}', quote='{file_format['quote']}', escape='{file_format['quote']}', dateformat='{file_format['date']}', timestampformat='{file_format['timestamp']}', columns={column_types}"
	connection.execute(f"CREATE TABLE {table_name} AS SELECT * FROM read_csv('{csv_path.as_posix()}', {options})")


def load_vocabulary_table(connection, table_name, archive_path):
	"""Unpack one vocabulary file into the temporary folder, load it, and delete the unpacked file."""
	with zipfile.ZipFile(archive_path) as archive:
		unpacked_path = Path(archive.extract(f'{table_name.upper()}.csv', TEMPORARY_FOLDER))
	try:
		load_csv(connection, table_name, unpacked_path, VOCABULARY_FORMAT)
	finally:
		unpacked_path.unlink()


def load_raw_tables(database_path):
	"""Load the claims tables and the vocabulary tables the pipeline uses from data/ into a new database file.

	The database is built under another name and renamed at the end, so a stopped load never leaves a half-built database.
	"""
	loading_path = database_path.with_name(f'{database_path.stem}_loading.duckdb')
	loading_path.unlink(missing_ok=True)
	TEMPORARY_FOLDER.mkdir(parents=True, exist_ok=True)
	[archive_path] = DATA_FOLDER.glob('*.zip')
	with open_database(loading_path, read_only=False) as connection:
		for table_name in CLAIMS_TABLES:
			load_csv(connection, table_name, DATA_FOLDER / f'{table_name}.csv.gz', CLAIMS_FORMAT)
		for table_name in VOCABULARY_TABLES:
			load_vocabulary_table(connection, table_name, archive_path)
	loading_path.rename(database_path)
