import io
import re
import sys

"""Recopie le schema.prisma dans le bloc ```prisma du CDC (verbatim)."""

schema = io.open("prisma/schema.prisma", encoding="utf8").read().strip()
path = "CAHIER_DES_CHARGES.md"
cdc = io.open(path, encoding="utf8").read()

pattern = re.compile(r"```prisma\n.*?```", re.S)
matches = pattern.findall(cdc)

if not matches:
    print("AUCUN BLOC PRISMA TROUVE")
    sys.exit(1)

target = max(matches, key=len)
replacement = "```prisma\n" + schema + "\n```"

if target not in cdc:
    print("BLOC CIBLE INTROUVABLE")
    sys.exit(1)

cdc = cdc.replace(target, replacement, 1)
io.open(path, "w", encoding="utf8").write(cdc)
print("OK — bloc Prisma du CDC resynchronise sur prisma/schema.prisma")
