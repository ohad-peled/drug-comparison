import json

FILE_FORMAT = 1


def write_block_file(path, blocks):
	"""Write the blocks of one disease as the file of architecture 3.2: format number first, keys in a fixed order, no spaces."""
	path.write_text(json.dumps({'format': FILE_FORMAT} | blocks, separators=(',', ':')), encoding='utf-8')


def read_block_file(path):
	return json.loads(path.read_text(encoding='utf-8'))
