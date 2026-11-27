#!/usr/bin/env python3
"""Read the YAML frontmatter block at the top of a Markdown note.

Only the small subset of YAML a note header needs is supported, and anything
unexpected raises an error with the line number instead of being guessed:

    key: value
    key: "quoted: value"
    key: 'single quoted'
    key: [one, two, three]
    key:
      - one
      - two
    key: |
      literal block, newlines kept
    key: >
      folded block, wrapped into one line
    key: true / false / 12 / 3.5 / null
"""
from __future__ import annotations

import re

KEY_RE = re.compile(r'^([A-Za-z_][\w-]*):(?:\s+(.*))?$')
LIST_ITEM_RE = re.compile(r'^\s*-\s+(.*)$')


class FrontmatterError(ValueError):
    """Raised for frontmatter that cannot be parsed unambiguously."""


def _scalar(value: str, line_number: int):
    value = value.strip()
    if not value:
        return None
    if value.startswith('"'):
        if len(value) < 2 or not value.endswith('"'):
            raise FrontmatterError(f'line {line_number}: unterminated double-quoted value')
        body = value[1:-1]
        return re.sub(r'\\(["\\/nrt])', lambda m: {'n': '\n', 'r': '\r', 't': '\t'}.get(m.group(1), m.group(1)), body)
    if value.startswith("'"):
        if len(value) < 2 or not value.endswith("'"):
            raise FrontmatterError(f'line {line_number}: unterminated single-quoted value')
        return value[1:-1].replace("''", "'")
    if value.lower() in ('true', 'yes'):
        return True
    if value.lower() in ('false', 'no'):
        return False
    if value.lower() in ('null', '~'):
        return None
    if re.fullmatch(r'-?\d+', value):
        return int(value)
    if re.fullmatch(r'-?\d+\.\d+', value):
        return float(value)
    if value.startswith('['):
        if not value.endswith(']'):
            raise FrontmatterError(f'line {line_number}: unterminated inline list')
        inner = value[1:-1].strip()
        if not inner:
            return []
        items, current, quote = [], '', None
        for char in inner:
            if quote:
                current += char
                if char == quote:
                    quote = None
            elif char in '"\'':
                quote = char
                current += char
            elif char == ',':
                items.append(current)
                current = ''
            else:
                current += char
        items.append(current)
        return [_scalar(item, line_number) for item in items if item.strip()]
    return value


def _block_scalar(style: str, lines: list[str], index: int, base_indent: int) -> tuple[str, int]:
    collected: list[str] = []
    while index < len(lines):
        line = lines[index]
        if line.strip() and (len(line) - len(line.lstrip(' '))) <= base_indent:
            break
        collected.append(line)
        index += 1
    indent = min((len(line) - len(line.lstrip(' ')) for line in collected if line.strip()), default=0)
    collected = [line[indent:] if line.strip() else '' for line in collected]
    while collected and not collected[-1].strip():
        collected.pop()
    if style.startswith('|'):
        return '\n'.join(collected) + ('\n' if style.endswith('+') or not style.endswith('-') else ''), index
    folded = ' '.join(part.strip() for part in collected).strip()
    return folded, index


def _parse_fields(lines: list[str], source: str, first_line: int) -> dict:
    """Parse key/value lines. first_line is the file line number of lines[0]."""
    data: dict = {}
    index = 0
    while index < len(lines):
        raw = lines[index]
        line_number = index + first_line
        if not raw.strip() or raw.lstrip().startswith('#'):
            index += 1
            continue
        if raw[0].isspace():
            raise FrontmatterError(f'{source} line {line_number}: unexpected indentation')
        match = KEY_RE.match(raw)
        if not match:
            raise FrontmatterError(f'{source} line {line_number}: expected "key: value", got {raw!r}')
        key, raw_value = match.group(1), (match.group(2) or '')
        if key in data:
            raise FrontmatterError(f'{source} line {line_number}: duplicate key "{key}"')
        index += 1

        if raw_value.strip() in ('|', '>', '|-', '>-', '|+', '>+'):
            value, index = _block_scalar(raw_value.strip(), lines, index, 0)
            data[key] = value
            continue
        if not raw_value.strip():
            items = []
            while index < len(lines) and (not lines[index].strip() or LIST_ITEM_RE.match(lines[index])):
                if not lines[index].strip():
                    index += 1
                    continue
                items.append(_scalar(LIST_ITEM_RE.match(lines[index]).group(1), index + first_line))
                index += 1
            data[key] = items
            continue
        data[key] = _scalar(raw_value, line_number)
    return data


def parse(text: str, source: str = 'note') -> tuple[dict, str]:
    """Split a note into (frontmatter dict, markdown body)."""
    lines = text.replace('\r\n', '\n').replace('\r', '\n').split('\n')
    if not lines or lines[0].strip() != '---':
        raise FrontmatterError(f'{source}: the file must start with a "---" frontmatter block')
    end = next((i for i in range(1, len(lines)) if lines[i].strip() == '---'), None)
    if end is None:
        raise FrontmatterError(f'{source}: frontmatter block is never closed with "---"')
    header, body = lines[1:end], '\n'.join(lines[end + 1:])

    return _parse_fields(header, source, 2), body.strip('\n') + '\n'


def parse_fields(text: str, source: str = 'yaml') -> dict:
    """Parse a plain YAML document without --- delimiters, such as art.yaml."""
    lines = text.replace('\r\n', '\n').replace('\r', '\n').split('\n')
    return _parse_fields(lines, source, 1)
