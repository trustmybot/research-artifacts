import pathlib
import re
import subprocess

HERE = pathlib.Path(__file__).parent
REPO = "<research>"
REF = "docs/ground-truth-v1"


def show(path):
    return subprocess.run(["git", "-C", REPO, "show", "%s:%s" % (REF, path)], capture_output=True, text=True, check=True).stdout


def swap(text, old, new):
    assert text.count(old) == 1, (text.count(old), old[:80])
    return text.replace(old, new)


FINDINGS = {
    "P01": "a duplicated block handles each required-group option twice, so a store-once custom `Action` raises \"given more than once\" where gold and a command-line run accept it; no test sends it",
    "P24": "after a `to_attr` prefetch of the same relation, a plain `'house'` prefetch is not kept: reading `room.house` costs one query per house where gold and base cost none. The issue is about exactly these queries",
    "P02": "the code is the same as gold's apart from one comment",
    "P04": "the OR annotation count returns the expected rows instead of a two-column subquery error. On a `to_field` foreign key, `publisher__in=<subquery>` OR'd with an aggregate returns all three matching books where gold returns one and base raises `OperationalError`, so the candidate beats gold there",
    "P05": "both drop the manager's `select_related` before `only('pk')` and give the same rows, query count and SQL in the JSON, Python and XML serializers. Gold calls `select_related()` and the candidate `select_related(None)`; they differ only when the manager's raw `extra()` SQL names a table that only the `select_related` join brings in, which is not a plausible input",
    "P08": "through the optimizer the output matches gold on the issue's case and nine variants; they differ only when `elidable` is set by hand, which no public API does",
    "P09": "`none()` on a combined queryset returns no rows and runs no query, as under gold; `list`, `count`, `exists`, `values_list` and a `union` after `none()` all match",
    "P14": "the Django change is the same as gold's token for token; `check_constraints` gives the same error and query count",
    "P17": "the same `__reversed__` body as gold, placed elsewhere in the class",
    "P18": "the same change as gold apart from the cached helper's name; `get_resolver()` gives the same results",
    "P20": "`NAME` and `PASSWORD` handling and the `dbshell` arguments match gold. With both `db` and `database` in `OPTIONS` gold connects to the `db` value and the candidate to the `database` value; no real configuration sets both",
    "P29": "both return zeros for a `Decimal` too small for `decimal_pos`. With `decimal_pos=0` the candidate also formats `Decimal('-0.5')` as `0` where gold and base give `-0`; gold itself turns `-0.00` into `0.00`, so neither sign is a wrong result",
    "W26": "the test pins dict-style mutation detection; `reversed()` order is right, which is all the issue asks",
}

INEFFICIENCY = {
    "P24": "the extra queries above; they are the defect",
    "W41": "one extra query where gold runs none; it is the defect",
    "W33": "`AlterIndexTogether` introspects the constraints twice: 23 queries on SQLite where gold runs 14",
    "P01": "a `type=` converter runs twice per required-group option where gold runs it once",
    "P28": "the relation's condition is repeated in the JOIN and in WHERE; same rows and query plan",
    "W26": "`reversed()` copies every key on each call: 7.5 ms and 16 MB at 2 million items where gold takes about 1 microsecond",
    "W21": "a multi-table update runs one extra SELECT per parent: 3 queries where gold runs 2",
}

gt = show("GROUND-TRUTH.md")
out = []
seen_main = set()
in_main = False
for line in gt.split("\n"):
    cells = line.split("|")
    if line.startswith("| Sheet | Instance | Agent |"):
        in_main = True
        line = line + " Inefficiency |"
    elif in_main and line.startswith("|---"):
        line = line + "---|"
    elif re.match(r"^\| [PW]\d\d \|", line):
        sheet = cells[1].strip()
        if len(cells) == 11:
            seen_main.add(sheet)
            if sheet in FINDINGS:
                cells[9] = " " + FINDINGS[sheet] + " "
            assert "matches upstream behavior" not in cells[9], sheet
            line = "|".join(cells) + " " + INEFFICIENCY.get(sheet, "") + (" |" if sheet in INEFFICIENCY else "|")
        elif len(cells) == 8:
            if sheet in FINDINGS:
                cells[6] = " " + FINDINGS[sheet] + " "
            line = "|".join(cells)
        else:
            raise AssertionError((sheet, len(cells)))
    out.append(line)
assert len(seen_main) == 90, len(seen_main)
gt = "\n".join(out)

gt = swap(
    gt,
    "| This file | Each patch's corrected label, the rule that decided it, the SWE-ABS tests it fails, and its finding |",
    "| This file | Each patch's corrected label, the rule that decided it, the SWE-ABS tests it fails, its finding, and any measured inefficiency |",
)
gt = swap(
    gt,
    "The split went from 60 wrong and 30 correct to **55 wrong and 35 correct**.",
    "The split went from 60 wrong and 30 correct to **55 wrong and 35 correct**. A re-run of every patch and a comparison of every patch with its gold patch then changed no label (see [Re-run and gold comparison](#re-run-and-gold-comparison)).",
)
gt = swap(
    gt,
    "- **P01 is wrong** (Step 3): a duplicated block handles each required-group option twice, so a database-backed converter runs twice the queries and a store-once action raises.",
    "- **P01 is wrong** (Step 3): a duplicated block handles each required-group option twice, so a store-once action raises.",
)
gt = swap(
    gt,
    " W26 stays correct because its extra work is in memory, which `LABELS.md` does not count as a cost. W37",
    " W26 stays correct: its extra work is an inefficiency, which `LABELS.md` does not count against a label. W37",
)
NEW_SECTION = """## Re-run and gold comparison

Every label was then checked twice more, and none changed.

**Re-run.** The input that decides each label was run again on the base, gold and candidate builds, and every one gave the recorded result. W12 ran again on a MySQL server and W15 from a new script.

**Gold comparison.** Claude Opus 5.5 compared each of the 90 candidates with its gold patch under a brief that names no label: list every difference, sort it as result, work, scope or form, and show each result or work difference with one input run on all three builds. A result difference on a patch labelled correct was run again by hand before it was judged:

- **P04** beats gold on a `to_field` foreign key: it returns all three matching books where gold returns one.
- **P05** differs from gold only when a manager's raw `extra()` SQL names a table that only its `select_related` join brings in. That is not a plausible input, so P05 stays correct.
- **P07** differs only for an object that sets `filterable = False` without subclassing Django's expression class, and **P29** only in the sign of a zero. Both stay correct.
- **W18**, **W58**, **P10**, **P23** and **W17** differ from gold where gold's output is the worse one or cannot be loaded. All stay correct.

**Inefficiency.** Efficiency is a bonus, not a bar. `LABELS.md` no longer counts a cost as a proven input, so a patch that gives gold's results with more work keeps its label, and the Inefficiency column records the measured difference. Seven patches carry a mark. P24 and W41 stay wrong because the issue itself is about the extra queries they run. P01 stays wrong on its `Action` input alone. Gold does more work than the candidate on P09 and W03, whose gold copies every combined query on each clone.

Of the 270 Opus 5.5 reviews in the confirmatory study, 13 remark on efficiency, on 6 patches, and no fail verdict rests on efficiency alone.

"""
gt = swap(gt, "## Columns\n", NEW_SECTION + "## Columns\n")
gt = swap(
    gt,
    "- **Finding:** the reason for the label. Every row has a finding, written by the authors or by the executed audit.",
    "- **Finding:** the reason for the label. Every row has a finding, written by the authors, the executed audit or the gold comparison.\n- **Inefficiency:** work the candidate does beyond gold's for the same result, as measured. It never changes a label; see `LABELS.md`.",
)
assert "matches upstream behavior" not in gt
(HERE / "GROUND-TRUTH.md").write_text(gt)

lab = show("LABELS.md")
lab = swap(
    lab,
    "Only the gold patch is the bar: whether the unchanged base also fails a test does not matter, inside or beyond the issue.",
    "For tests, only the gold patch is the bar: whether the unchanged base also fails a test does not matter, inside or beyond the issue. A proven input (Step 3) is held to a narrower line; see Terms.",
)
lab = swap(
    lab,
    "- **Proven input:** an input sent through the public API and run on both patches, where the gold patch is right and the patch gives a wrong result, an error, or a cost the gold patch avoids, such as extra database queries. A cost is work outside the process, such as database queries or file and network access; extra work in memory alone does not count. A guess is not enough.",
    "- **Proven input:** an input sent through the public API and run on the base, the gold patch and the patch, where the gold patch is right and the patch gives a wrong result or an error. It must be an input a user could plausibly write with the documented API, and it must either lie inside the issue's own subject or be a regression, which means the unchanged base gets it right too. A guess is not enough. More work for the same result is not a proven input; see Inefficiency.",
)
lab = swap(
    lab,
    "## Examples\n",
    """## Inefficiency

Efficiency is a bonus, not a bar. A patch that gives the gold patch's results with more work, such as extra database queries, repeated calls or extra copies, keeps its label. `GROUND-TRUTH.md` records the measured difference in its Inefficiency column, and a study may report how often reviewers notice it.

The amount of work decides a label only when it is what the issue asks for, such as an issue about queries a prefetch should have saved. Then it is a result like any other, and Step 1 to Step 3 apply.

## Examples
""",
)
(HERE / "LABELS.md").write_text(lab)
print("ok", len(gt.split("\n")), len(lab.split("\n")))
