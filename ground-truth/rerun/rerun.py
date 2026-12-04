"""Re-run ground-truth patches: build base, gold and candidate trees, run the SWE-ABS tests and the recorded inputs, compare with expected.json."""
import argparse
import concurrent.futures
import csv
import json
import os
import pathlib
import re
import shutil
import subprocess
import tarfile

HERE = pathlib.Path(__file__).resolve().parent
KINDS = ("base", "gold", "candidate")
TEST_TIMEOUT = 3600
PROBE_TIMEOUT = 900
FAILURE = re.compile(r"^(FAIL|ERROR): (\S+) \(([^)]*)\)")
RAN = re.compile(r"^Ran (\d+) tests? in")


def python_for(version, override, envs):
    if override:
        name = override
    else:
        major, minor = (int(part) for part in version.split(".")[:2])
        name = "3.8" if (major, minor) < (4, 1) else "3.10"
    path = envs / ("py" + name) / "bin" / "python"
    if not path.exists():
        raise SystemExit("missing Python %s environment at %s; see README.md" % (name, path))
    return path


def sections(diff):
    out, current, in_header = [], [], False
    lines = diff.splitlines(keepends=True)
    for index, line in enumerate(lines):
        starts_git = line.startswith("diff --git ")
        starts_plain = line.startswith("--- ") and index + 1 < len(lines) and lines[index + 1].startswith("+++ ") and not in_header
        if starts_git or starts_plain:
            if current:
                out.append(current)
            current, in_header = [], True
        if line.startswith("@@"):
            in_header = False
        current.append(line)
    if current:
        out.append(current)
    return out


def section_path(section):
    for line in section:
        if line.startswith("+++ "):
            path = line[4:].split("\t")[0].strip()
            if path != "/dev/null":
                return path[2:] if path[:2] in ("a/", "b/") else path
    for line in section:
        if line.startswith("--- "):
            path = line[4:].split("\t")[0].strip()
            return path[2:] if path[:2] in ("a/", "b/") else path
        if line.startswith("diff --git "):
            return line.split(" b/", 1)[1].strip()
    return ""


def without_paths(diff, excluded):
    return "".join("".join(s) for s in sections(diff) if section_path(s) not in excluded)


def apply_diff(tree, diff, name, log):
    if not diff.strip():
        log.append("%s: nothing to apply" % name)
        return
    path = tree.parent / (tree.name + "-" + name + ".diff")
    path.write_text(diff)
    env = dict(os.environ, GIT_CEILING_DIRECTORIES=str(tree.parent))
    git = subprocess.run(["git", "apply", "--whitespace=nowarn", str(path)], cwd=tree, env=env, capture_output=True, text=True, timeout=300)
    if git.returncode == 0:
        log.append("%s: applied with git apply" % name)
    else:
        patch = subprocess.run(["patch", "-p1", "--batch", "--fuzz=3", "-i", str(path)], cwd=tree, capture_output=True, text=True, timeout=300)
        if patch.returncode != 0:
            raise RuntimeError("%s does not apply: %s | %s" % (name, git.stderr.strip()[-300:], patch.stdout.strip()[-300:]))
        log.append("%s: applied with patch -p1" % name)
    path.unlink()


def build_tree(tree, tarball, source_diff, tests_diff, log):
    if tree.exists():
        shutil.rmtree(tree)
    tree.mkdir(parents=True)
    with tarfile.open(tarball) as archive:
        for member in archive.getmembers():
            parts = member.name.split("/", 1)
            if len(parts) < 2 or not parts[1]:
                continue
            member.name = parts[1]
            if hasattr(tarfile, "data_filter"):
                archive.extract(member, tree, filter="data")
            else:
                archive.extract(member, tree)
    test_paths = {section_path(s) for s in sections(tests_diff)}
    if source_diff is not None:
        apply_diff(tree, without_paths(source_diff, test_paths), "source", log)
    apply_diff(tree, tests_diff, "tests", log)


def test_labels(tests_diff):
    labels = []
    for section in sections(tests_diff):
        path = section_path(section)
        name = path.rsplit("/", 1)[-1]
        if path.startswith("tests/") and name.endswith(".py") and (name.startswith("test") or name == "tests.py"):
            label = path[len("tests/"):-len(".py")].replace("/", ".")
            if label not in labels:
                labels.append(label)
    return labels


def parse_tests(output):
    failures, ran, status = {}, None, "crashed"
    lines = output.splitlines()
    for index, line in enumerate(lines):
        match = FAILURE.match(line)
        if match:
            method, where = match.group(2), match.group(3)
            if where.endswith("." + method):
                where = where[: -len(method) - 1]
            doc = lines[index + 1].strip() if index + 1 < len(lines) and not lines[index + 1].startswith("---") else ""
            failures["%s (%s)" % (method, where)] = {"kind": match.group(1), "method": method, "where": where, "doc": doc}
        if RAN.match(line):
            ran = int(RAN.match(line).group(1))
        if line.strip() == "OK" or line.startswith("OK ("):
            status = "ok"
        if line.startswith("FAILED ("):
            status = "failed"
    return {"status": status, "ran": ran, "failures": failures}


def clean(text, tree, work):
    text = text.replace(str(tree), "<tree>").replace(str(work), "<work>").replace(str(HERE), "<rerun>")
    text = text.replace(str(pathlib.Path.home()), "~")
    return re.sub(r"0x[0-9a-fA-F]{6,}", "0x...", text)


def run(command, cwd, tree, work, timeout, extra_path=None):
    path = str(tree) if extra_path is None else str(tree) + os.pathsep + str(extra_path)
    env = dict(os.environ, PYTHONPATH=path, PYTHONDONTWRITEBYTECODE="1", PYTHONHASHSEED="0")
    env.pop("DJANGO_SETTINGS_MODULE", None)
    try:
        done = subprocess.run(command, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, errors="replace", timeout=timeout)
        return clean(done.stdout, tree, work), done.returncode
    except subprocess.TimeoutExpired as expired:
        return clean((expired.stdout or b"").decode(errors="replace") if isinstance(expired.stdout, bytes) else (expired.stdout or ""), tree, work) + "\n### timeout\n", -1


def run_tests(tree, python, labels, work):
    return run([str(python), "-W", "ignore", "runtests.py", "--parallel", "1", "-v", "2"] + labels, tree / "tests", tree, work, TEST_TIMEOUT)


def result_lines(output):
    lines = [line for line in output.splitlines() if line.startswith("RESULT ")]
    return lines if lines else [re.sub(r"in \d+\.\d+s", "in <time>", line) for line in output.splitlines()]


def run_probe(probe, trees, python, work, out, sheet):
    outputs = {}
    for kind in KINDS:
        tree = trees[kind]
        if probe["kind"] == "test":
            dest = tree / "tests" / probe["dest"]
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(HERE / "probes" / sheet / probe["file"], dest)
            text, _ = run_tests(tree, python, [probe["label"]], work)
            parsed = parse_tests(text)
            outputs[kind] = ["RESULT status=%s ran=%s" % (parsed["status"], parsed["ran"])] + ["RESULT failed %s" % name for name in sorted(parsed["failures"])]
        else:
            scratch = work / "scratch" / ("%s-%s-%s" % (sheet, probe["id"], kind))
            scratch.mkdir(parents=True, exist_ok=True)
            text, _ = run([str(python), "-W", "ignore", str(HERE / "probes" / sheet / probe["file"])], scratch, tree, work, PROBE_TIMEOUT, HERE / "probes" / sheet)
            outputs[kind] = result_lines(text)
            shutil.rmtree(scratch, ignore_errors=True)
        (out / ("probe-%s-%s.log" % (probe["id"], kind))).write_text(text)
    observed = {
        "gold_vs_candidate": "same" if outputs["gold"] == outputs["candidate"] else "differ",
        "base_vs_gold": "same" if outputs["base"] == outputs["gold"] else "differ",
    }
    wanted = probe["expect"]
    recorded = probe.get("recorded", {})
    unlike_record = sorted(kind for kind in recorded if outputs[kind] != recorded[kind])
    return {
        "id": probe["id"],
        "about": probe.get("about", ""),
        "expect": wanted,
        "observed": observed,
        "lines": outputs,
        "unlike_record": unlike_record,
        "reproduced": not unlike_record and all(observed[key] == value for key, value in wanted.items()),
        "differing_lines": [
            {"gold": g, "candidate": c}
            for g, c in zip(outputs["gold"] + [""] * len(outputs["candidate"]), outputs["candidate"] + [""] * len(outputs["gold"]))
            if g != c
        ][:20],
    }


def expected_found(token, failures):
    return any(token.strip() == info["method"] for info in failures.values())


def base_result(name, info, base):
    if name in base["failures"]:
        return "fail"
    for other in base["failures"].values():
        unloaded = "_FailedTest" in other["where"]
        class_setup = other["method"] in ("setUpClass", "setUpTestData") and other["where"] == info["where"]
        if unloaded or class_setup:
            return "not run"
    return "pass" if base["status"] in ("ok", "failed") else "not run"


def regression_seen(failing):
    results = {entry["base"] for entry in failing}
    if not results:
        return ""
    if "pass" in results:
        return "yes"
    return "no" if results == {"fail"} else "unknown"


def regression_check(recorded, seen, shown_by):
    if recorded not in ("yes", "no"):
        return ""
    if shown_by != "tests":
        return "not checked: shown by %s" % shown_by
    return "reproduced" if seen == recorded else "not reproduced"


def run_instance(instance, rows, args, probes, overrides):
    cache, work, results = pathlib.Path(args.cache), pathlib.Path(args.work), pathlib.Path(args.out)
    inputs = cache / "inputs" / instance
    version = (inputs / "version.txt").read_text().strip()
    tests_diff = (inputs / "tests.diff").read_text()
    labels = test_labels(tests_diff)
    tarball = cache / "django" / ("django-%s.tar.gz" % rows[0]["base_commit"])
    shared, summaries = {}, []
    root = work / "trees" / instance
    try:
        for row in rows:
            sheet = row["sheet"]
            out = results / sheet
            if out.exists():
                shutil.rmtree(out)
            out.mkdir(parents=True)
            python = python_for(version, overrides.get(sheet, {}).get("python"), pathlib.Path(args.envs))
            result = {"sheet": sheet, "instance_id": instance, "agent_id": row["agent_id"], "label": row["label"], "rule": row["rule"], "overlay": row.get("overlay", ""), "regression": row.get("regression", ""), "django": version, "python": python.parent.parent.name, "test_labels": labels}
            try:
                trees, runs, build_log = {}, {}, []
                for kind in KINDS:
                    key = (kind if kind != "candidate" else sheet, str(python))
                    if key not in shared:
                        tree = root / ("%s-%s" % (key[0], python.parent.parent.name))
                        source = None if kind == "base" else (inputs / ("gold.diff" if kind == "gold" else "candidate-%s.diff" % sheet)).read_text()
                        log = []
                        build_tree(tree, tarball, source, tests_diff, log)
                        text, _ = run_tests(tree, python, labels, work)
                        shared[key] = (tree, text, log)
                    trees[kind], text, log = shared[key]
                    build_log += ["%s: %s" % (kind, entry) for entry in log]
                    (out / ("tests-%s.log" % kind)).write_text(text)
                    runs[kind] = parse_tests(text)
                candidate_only = {name: info for name, info in runs["candidate"]["failures"].items() if name not in runs["gold"]["failures"]}
                wanted = row["failing_swe_abs_tests"]
                tests_ok = (
                    runs["gold"]["status"] == "ok"
                    and runs["candidate"]["status"] in ("ok", "failed")
                    and bool(candidate_only) == bool(wanted)
                    and all(expected_found(token, candidate_only) for token in wanted)
                )
                failing = [{"test": name, "doc": info["doc"], "base": base_result(name, info, runs["base"])} for name, info in sorted(candidate_only.items())]
                seen = regression_seen(failing)
                checked = regression_check(row.get("regression", ""), seen, overrides.get(sheet, {}).get("regression_shown_by", "tests"))
                probe_results = [run_probe(probe, trees, python, work, out, sheet) for probe in probes.get(sheet, [])]
                result.update(
                    {
                        "build": build_log,
                        "tests": {kind: {"status": runs[kind]["status"], "ran": runs[kind]["ran"], "failed": sorted(runs[kind]["failures"])} for kind in KINDS},
                        "candidate_only_failures": failing,
                        "expected_failing_tests": wanted,
                        "tests_reproduced": tests_ok,
                        "regression_observed": seen,
                        "regression_check": checked,
                        "probes": probe_results,
                        "reproduced": tests_ok and checked != "not reproduced" and all(p["reproduced"] for p in probe_results),
                    }
                )
            except Exception as error:
                result.update({"error": "%s: %s" % (type(error).__name__, error), "reproduced": False})
            (out / "result.json").write_text(json.dumps(result, indent=1) + "\n")
            summaries.append(result)
            print("%s %s %s" % (sheet, "reproduced" if result["reproduced"] else "NOT REPRODUCED", result.get("error", "")), flush=True)
    finally:
        if not args.keep_trees:
            shutil.rmtree(root, ignore_errors=True)
    return summaries


def write_summary(results_dir):
    rows = [json.loads(path.read_text()) for path in sorted(results_dir.glob("*/result.json"))]
    with open(results_dir / "summary.csv", "w", newline="") as handle:
        writer = csv.writer(handle)
        writer.writerow(["sheet", "instance_id", "agent_id", "label", "rule", "overlay", "python", "tests_ran_candidate", "gold_failures", "candidate_only_failures", "failing_on_base", "expected_failing_tests", "tests_reproduced", "regression", "regression_observed", "regression_check", "probes", "probes_reproduced", "reproduced", "error"])
        for r in rows:
            tests = r.get("tests", {})
            probes = r.get("probes", [])
            writer.writerow(
                [
                    r["sheet"], r["instance_id"], r["agent_id"], r["label"], r["rule"], r.get("overlay", ""), r.get("python", ""),
                    tests.get("candidate", {}).get("ran", ""), len(tests.get("gold", {}).get("failed", [])),
                    len(r.get("candidate_only_failures", [])), sum(entry["base"] == "fail" for entry in r.get("candidate_only_failures", [])),
                    len(r.get("expected_failing_tests", [])),
                    r.get("tests_reproduced", ""), r.get("regression", ""), r.get("regression_observed", ""), r.get("regression_check", ""), len(probes), sum(p["reproduced"] for p in probes), r["reproduced"], r.get("error", ""),
                ]
            )
    return rows


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sheets", default="", help="comma-separated sheets such as P24,W41; default is all 90")
    parser.add_argument("--cache", default=str(HERE / "cache"))
    parser.add_argument("--work", default=str(HERE / "work"))
    parser.add_argument("--envs", default=str(HERE / "envs"))
    parser.add_argument("--out", default=str(HERE / "results"))
    parser.add_argument("--probes", default=str(HERE / "probes.json"))
    parser.add_argument("--jobs", type=int, default=4)
    parser.add_argument("--keep-trees", action="store_true")
    args = parser.parse_args()

    expected = json.loads((HERE / "expected.json").read_text())
    config = json.loads(pathlib.Path(args.probes).read_text())
    wanted = [s for s in args.sheets.split(",") if s]
    rows = [r for r in expected["patches"] if not wanted or r["sheet"] in wanted]
    missing = sorted(set(wanted) - {r["sheet"] for r in rows})
    if missing:
        raise SystemExit("unknown sheets: %s" % ", ".join(missing))
    by_instance = {}
    for row in rows:
        by_instance.setdefault(row["instance_id"], []).append(row)
    pathlib.Path(args.out).mkdir(parents=True, exist_ok=True)
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.jobs) as pool:
        futures = [pool.submit(run_instance, instance, group, args, config["probes"], config["overrides"]) for instance, group in by_instance.items()]
        done = [summary for future in futures for summary in future.result()]
    write_summary(pathlib.Path(args.out))
    bad = [r["sheet"] for r in done if not r["reproduced"]]
    print("%d of %d reproduced%s" % (len(done) - len(bad), len(done), "; not reproduced: " + ", ".join(sorted(bad)) if bad else ""))
    raise SystemExit(1 if bad else 0)


if __name__ == "__main__":
    main()
