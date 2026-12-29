#!/usr/bin/env python3
"""Builds data/foods.json, the app's food list, from the German nutrient database BLS 4.0.

The BLS is free (CC BY 4.0, Max Rubner-Institut). Download the package from
https://blsdb.de/download, unpack it and run:

    pip install openpyxl
    python3 tools/build-foods.py BLS_4_0_Daten_2025_DE.xlsx
"""
import json
import re
import sys
from pathlib import Path

import openpyxl

# App nutrient: (BLS code, unit in the BLS, divisor to reach the unit in js/core/nutrients.js)
COLUMNS = {
    "kcal": ("ENERCC", "kcal", 1),
    "protein": ("PROT625", "g", 1),
    "carbs": ("CHO", "g", 1),
    "fat": ("FAT", "g", 1),
    "sugar": ("SUGAR", "g", 1),
    "fibre": ("FIBT", "g", 1),
    "satfat": ("FASAT", "g", 1),
    "vitA": ("VITAA", "µg", 1),  # retinol activity equivalents, as in the DGE reference values
    "vitC": ("VITC", "mg", 1),
    "vitD": ("VITD", "µg", 1),
    "vitE": ("VITE", "mg", 1),
    "vitK": ("VITK", "µg", 1),
    "vitB1": ("THIA", "mg", 1),
    "vitB2": ("RIBF", "mg", 1),
    "niacin": ("NIAEQ", "mg", 1),  # niacin equivalents, as in the DGE reference values
    "pantothenic": ("PANTAC", "mg", 1),
    "vitB6": ("VITB6", "µg", 1000),
    "biotin": ("BIOT", "µg", 1),
    "folate": ("FOL", "µg", 1),
    "vitB12": ("VITB12", "µg", 1),
    "potassium": ("K", "mg", 1),
    "calcium": ("CA", "mg", 1),
    "magnesium": ("MG", "mg", 1),
    "phosphorus": ("P", "mg", 1),
    "iron": ("FE", "mg", 1),
    "zinc": ("ZN", "mg", 1),
    "iodine": ("ID", "µg", 1),
    "copper": ("CU", "µg", 1000),
    "manganese": ("MN", "µg", 1000),
    "salt": ("NACL", "g", 1),
}

DRINK = re.compile(
    r"^(H-)?(Voll|Roh|Butter|Schaf|Ziegen|Stuten|Esels|Büffel|Kokos)?milch\b|^Trinkjoghurt|^Kefir|molke\b"
    r"|drink\b|getränk|smoothie|shake\b|saft\b|nektar\b|schorle",
    re.IGNORECASE,
)
NOT_DRINK = re.compile(r"pulver|konzentrat|konserve|im eigenen saft|in fruchtsaft", re.IGNORECASE)


def is_drink(code, name):
    """Drinks are measured in ml in the app (1 ml counts as 1 g)."""
    if code[0] in "NP":  # soft drinks, coffee, tea, alcohol; the only solids are instant powders
        return "(Getränk)" in name or "pulver" not in name.lower()
    return code[0] in "CFGHM" and bool(DRINK.search(name)) and not NOT_DRINK.search(name)


def number(value, divisor):
    """None: no data. Traces and values below the detection limit count as 0."""
    if isinstance(value, str):
        return 0 if value == "TR" or value.startswith("<LO") else None
    if value is None:
        return None
    rounded = float(f"{value / divisor:.3g}")
    return int(rounded) if rounded.is_integer() else rounded


def main(source):
    book = openpyxl.load_workbook(source, read_only=True, data_only=True)
    rows = book.worksheets[0].iter_rows(values_only=True)

    header = {}
    for index, title in enumerate(next(rows)):
        unit = re.search(r"\[(.+)/100\s?g\]", title or "")
        if unit:
            header[title.split()[0]] = (index, unit.group(1))
    columns = []
    for key, (code, unit, divisor) in COLUMNS.items():
        index, found = header[code]
        if found != unit:
            sys.exit(f"{code} is given in {found}, expected {unit}")
        columns.append((index, divisor))

    foods = [
        [row[0], row[1].strip(), row[2].strip(), int(is_drink(row[0], row[1])), *(number(row[i], d) for i, d in columns)]
        for row in rows
        if row[0]
    ]
    foods.sort(key=lambda food: food[0])

    target = Path(__file__).parent.parent / "data" / "foods.json"
    target.parent.mkdir(exist_ok=True)
    about = {
        "source": "Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0. DOI: 10.25826/Data20251217-134202-0",
        "licence": "CC BY 4.0, https://creativecommons.org/licenses/by/4.0/",
        "changes": f"{len(COLUMNS)} of 138 nutrients, some units converted, rounded to 3 digits, traces set to 0, drinks marked",
        "keys": list(COLUMNS),
    }
    lines = ",\n".join(json.dumps(food, ensure_ascii=False, separators=(",", ":")) for food in foods)
    target.write_text(json.dumps(about, ensure_ascii=False, indent=1)[:-2] + ',\n "foods": [\n' + lines + "\n]}\n", encoding="utf-8")
    print(f"{len(foods)} foods, {target.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main(sys.argv[1])
