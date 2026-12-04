"""Download the inputs of the re-run: Django at each base commit, and the gold, SWE-ABS test and candidate patches."""
import argparse
import hashlib
import http.client
import json
import pathlib
import shutil
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = pathlib.Path(__file__).resolve().parent
DATASET_SERVER = "https://datasets-server.huggingface.co"
PAGE = 25
ATTEMPTS = 5


def get(url):
    if shutil.which("curl"):
        done = subprocess.run(["curl", "-sSL", "--fail", "--retry", str(ATTEMPTS), "--max-time", "300", url], capture_output=True, timeout=1800)
        if done.returncode == 0:
            return done.stdout
    request = urllib.request.Request(url, headers={"User-Agent": "ground-truth-rerun"})
    for attempt in range(ATTEMPTS):
        try:
            with urllib.request.urlopen(request, timeout=120) as response:
                return response.read()
        except (urllib.error.URLError, http.client.HTTPException, TimeoutError):
            if attempt == ATTEMPTS - 1:
                raise
            time.sleep(2 * (attempt + 1))


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def selected(expected, sheets):
    rows = expected["patches"]
    if sheets:
        missing = sorted(set(sheets) - {r["sheet"] for r in rows})
        if missing:
            raise SystemExit("unknown sheets: %s" % ", ".join(missing))
        rows = [r for r in rows if r["sheet"] in sheets]
    return rows


def fetch_dataset_rows(dataset, wanted, cache):
    found = {}
    for instance in wanted:
        path = cache / "inputs" / instance / "row.json"
        if path.exists():
            found[instance] = json.loads(path.read_text())
    offset = 0
    while len(found) < len(wanted):
        query = urllib.parse.urlencode({"dataset": dataset, "config": "default", "split": "test", "offset": offset, "length": PAGE})
        page = json.loads(get("%s/rows?%s" % (DATASET_SERVER, query)))
        if not page.get("rows"):
            raise SystemExit("dataset rows ended; missing %s" % sorted(set(wanted) - set(found)))
        for item in page["rows"]:
            row = item["row"]
            if row["instance_id"] not in wanted or row["instance_id"] in found:
                continue
            if item.get("truncated_cells"):
                raise SystemExit("dataset row for %s is truncated" % row["instance_id"])
            keep = {k: row[k] for k in ("instance_id", "base_commit", "version", "patch", "test_patch")}
            path = cache / "inputs" / row["instance_id"] / "row.json"
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(json.dumps(keep))
            found[row["instance_id"]] = keep
        offset += len(page["rows"])
    return found


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sheets", default="", help="comma-separated sheets such as P24,W41; default is all 90")
    parser.add_argument("--cache", default=str(HERE / "cache"))
    args = parser.parse_args()
    cache = pathlib.Path(args.cache)
    expected = json.loads((HERE / "expected.json").read_text())
    rows = selected(expected, [s for s in args.sheets.split(",") if s])

    dataset_rows = fetch_dataset_rows(expected["swe_abs_dataset"]["dataset"], sorted({r["instance_id"] for r in rows}), cache)
    for r in rows:
        row = dataset_rows[r["instance_id"]]
        if row["base_commit"] != r["base_commit"]:
            raise SystemExit("%s: base commit differs from the dataset" % r["sheet"])
        if sha256(row["patch"].encode()) != r["gold_patch_sha256"]:
            raise SystemExit("%s: gold patch hash differs from expected.json" % r["sheet"])
        folder = cache / "inputs" / r["instance_id"]
        (folder / "gold.diff").write_text(row["patch"])
        (folder / "tests.diff").write_text(row["test_patch"])
        (folder / "version.txt").write_text(row["version"] + "\n")

        candidate = folder / ("candidate-%s.diff" % r["sheet"])
        if not candidate.exists() or sha256(candidate.read_bytes()) != r["patch_sha256"]:
            data = get(r["patch_url"])
            if sha256(data) != r["patch_sha256"]:
                raise SystemExit("%s: candidate patch hash differs from expected.json" % r["sheet"])
            candidate.write_bytes(data)

        tarball = cache / "django" / ("django-%s.tar.gz" % r["base_commit"])
        if not tarball.exists():
            tarball.parent.mkdir(parents=True, exist_ok=True)
            part = tarball.with_suffix(".part")
            part.write_bytes(get("https://codeload.github.com/django/django/tar.gz/%s" % r["base_commit"]))
            part.rename(tarball)
    print("fetched inputs for %d patches over %d instances into %s" % (len(rows), len(dataset_rows), cache))


if __name__ == "__main__":
    main()
