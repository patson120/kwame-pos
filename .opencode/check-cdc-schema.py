import io
import re
import sys

cdc = io.open("CAHIER_DES_CHARGES.md", encoding="utf8").read()
blocks = re.findall(r"```prisma\n(.*?)```", cdc, re.S)

if not blocks:
    print("AUCUN BLOC PRISMA TROUVE")
    sys.exit(1)

block = max(blocks, key=len)
schema = io.open("prisma/schema.prisma", encoding="utf8").read()


def normalize(text):
    lines = [line.rstrip() for line in text.strip().splitlines()]
    return [line for line in lines if line.strip() != ""]


block_lines = normalize(block)
schema_lines = normalize(schema)

if block_lines == schema_lines:
    print(f"OK — bloc Prisma du CDC identique au schema.prisma ({len(schema_lines)} lignes)")
    sys.exit(0)

import difflib

diff = list(
    difflib.unified_diff(block_lines, schema_lines, "CDC", "schema.prisma", lineterm="", n=1)
)
print(f"DIVERGENCE — {len(diff)} lignes de diff")
for line in diff[:60]:
    print(line)
sys.exit(1)
