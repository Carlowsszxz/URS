"""Validate that tracked web text is clean UTF-8 without replacement characters."""

from pathlib import Path
import re
import subprocess
import sys


TEXT_SUFFIXES = {'.html', '.css', '.js', '.json', '.md', '.sql', '.txt', '.svg', '.xml'}
MOJIBAKE_MARKERS = (
    '\u00c3',
    '\u00c2',
    '\u00e2\u20ac',
    '\u00e2\u20ac\u2122',
    '\u00e2\u20ac\u0153',
    '\u00e2\u20ac\u201d',
)
CHARSET_PATTERN = re.compile(r'<meta\s+charset=["\']utf-8["\']', re.IGNORECASE)


def tracked_files():
    output = subprocess.check_output(['git', 'ls-files'], text=True)
    return (Path(name) for name in output.splitlines())


def main():
    problems = []

    for path in tracked_files():
        if not path.is_file() or path.suffix.lower() not in TEXT_SUFFIXES:
            continue

        raw = path.read_bytes()
        if raw.startswith(b'\xef\xbb\xbf'):
            problems.append(f'{path}: UTF-8 BOM is not permitted')

        try:
            text = raw.decode('utf-8-sig')
        except UnicodeDecodeError as error:
            problems.append(f'{path}: invalid UTF-8 ({error})')
            continue

        if '\ufffd' in text:
            problems.append(f'{path}: contains {text.count(chr(0xfffd))} replacement character(s)')

        markers = [marker for marker in MOJIBAKE_MARKERS if marker in text]
        if markers:
            problems.append(f'{path}: contains likely mojibake {markers!r}')

        if path.suffix.lower() == '.html' and not CHARSET_PATTERN.search(text[:1000]):
            problems.append(f'{path}: missing <meta charset="UTF-8"> near the document start')

    if problems:
        print('\n'.join(problems), file=sys.stderr)
        return 1

    print('UTF-8 validation passed for all tracked web text files.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
