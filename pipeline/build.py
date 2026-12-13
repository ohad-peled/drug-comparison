import json
import shutil
import sys
import time
from pathlib import Path

PIPELINE_FOLDER = Path(__file__).resolve().parent
sys.path.insert(0, str(PIPELINE_FOLDER))
sys.path.insert(0, str(PIPELINE_FOLDER.parent / 'tests'))

from block_checks import run_block_checks
from block_file import write_block_file
from blocks import build_blocks
from data_checks import run_raw_checks
from fact_checks import run_fact_checks
from facts import create_facts
from raw_load import load_raw_tables
from settings import DATABASE_PATH, TABLES_FOLDER, WORK_FOLDER, open_database, read_studies
from test_pipeline import run_known_answer_tests

NEW_TABLES_FOLDER = WORK_FOLDER / 'tables'
CHECKS_PATH = NEW_TABLES_FOLDER / 'checks.json'


def timed(title, function, *arguments):
	"""Run one step and print its real start and end time."""
	started = time.time()
	print(f"{time.strftime('%H:%M:%S')} start {title}", flush=True)
	output = function(*arguments)
	print(f"{time.strftime('%H:%M:%S')} end {title}: {time.time() - started:.1f} s", flush=True)
	return output


def report(results):
	"""Print every result; stop the build when a stop check or test failed."""
	for result in results:
		print(f"  {result['id']} {result['status']}: {json.dumps(result['found'])}", flush=True)
	failed = [result['id'] for result in results if result['status'] == 'failed']
	if failed:
		raise SystemExit(f"Build stopped. Failed: {', '.join(failed)}")
	return results


def write_tables(connection, studies):
	if NEW_TABLES_FOLDER.exists():
		shutil.rmtree(NEW_TABLES_FOLDER)
	NEW_TABLES_FOLDER.mkdir()
	for disease in studies['diseases']:
		write_block_file(NEW_TABLES_FOLDER / f"{disease['id']}.json", build_blocks(connection, studies, disease))


def check_and_build(studies):
	"""D1 to D6, the facts, D7 to D19 and the block files, on the work database."""
	with open_database(DATABASE_PATH, read_only=False) as connection:
		results = report(timed('data checks D1 to D6', run_raw_checks, connection))
		timed('facts', create_facts, connection, studies)
		results += report(timed('data checks D7 to D19', run_fact_checks, connection, studies))
		timed('block files', write_tables, connection, studies)
	return results


def publish_tables(results):
	"""Write checks.json next to the new block files, then put the whole new set in place of site/tables."""
	CHECKS_PATH.write_text(json.dumps(results, indent='\t'), encoding='utf-8', newline='\n')
	if TABLES_FOLDER.exists():
		shutil.rmtree(TABLES_FOLDER)
	shutil.move(NEW_TABLES_FOLDER, TABLES_FOLDER)


def build():
	"""Run the pipeline in order and stop at the first failure: T1, loading when the database is missing, checks, facts, blocks, block checks."""
	studies = read_studies()
	results = report(timed('known-answer tests T1', run_known_answer_tests))
	if not DATABASE_PATH.exists():
		timed('loading', load_raw_tables, DATABASE_PATH)
	results += check_and_build(studies)
	results += report(timed('block checks', run_block_checks, studies, NEW_TABLES_FOLDER))
	publish_tables(results)


if __name__ == '__main__':
	timed('build', build)
