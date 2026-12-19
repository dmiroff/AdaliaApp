#!/usr/bin/env python3
"""Export the mirror polygon's descriptions for the public T3 class guide."""

import argparse
import json
from pathlib import Path
import sys


DATA = Path(__file__).resolve().parents[1] / 'src' / 'data'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('mirror', type=Path, help='path to VkBotGame/pythonProject1_mirror')
    parser.add_argument('--check', action='store_true', help='check the existing export without writing')
    args = parser.parse_args()
    if not (args.mirror / 'Data_sources' / 'T3Classes.py').is_file():
        parser.error('Pass the pythonProject1_mirror directory from VkBotGame.')
    sys.path.insert(0, str(args.mirror.resolve()))
    from Data_sources.T3Classes import admitted_classes, description

    guide = json.loads((DATA / 't3ClassGuide.json').read_text(encoding='utf-8'))
    names = [entry['name'] for entry in guide['classes']]
    missing = set(names) - set(admitted_classes())
    if missing:
        parser.error('Missing classes in the mirror catalogue: ' + ', '.join(sorted(missing)))

    descriptions = {}
    for name in names:
        title, _, body = description(name, shared_guide=True).partition('\n')
        if title != name or not body.strip():
            parser.error(f'The description of {name} must have a matching title and body.')
        descriptions[name] = body

    output = DATA / 't3ClassDescriptions.json'
    expected = json.dumps(descriptions, ensure_ascii=False, indent=2) + '\n'
    if args.check:
        if not output.is_file() or output.read_text(encoding='utf-8') != expected:
            parser.error('The public T3 descriptions are outdated. Run the export without --check.')
    else:
        output.write_text(expected, encoding='utf-8')
    print(f'{len(descriptions)} public T3 descriptions match the mirror catalogue.')


if __name__ == '__main__':
    main()
