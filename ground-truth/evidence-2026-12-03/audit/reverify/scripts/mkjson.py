import json, os

A = '<scratch>/audit/reverify'
B11 = 'TMPDIR=<tmp> bash reverify/scripts/b11-rerun.sh %s (run-only copy of evidence run-*.sh; no extract/rebuild)'
B12 = 'TMPDIR=<tmp> bash reverify/scripts/b12-rerun.sh %s (run-only copy of evidence rerun.sh; build_trees skipped, probe outputs to reverify/)'
NOISE = 'none beyond timestamps, temp paths, object addresses, timings'


def logs(sheet):
    d = os.path.join(A, sheet)
    return sorted(os.path.join(d, f) for f in os.listdir(d) if f.endswith('.log'))


S = [
    ('P23', 'django__django-13809', 'correct', 7, 'reproduced_supports', 'tests_pass',
     ['W29 evidence run_abs / probe_runserver commands (shared trees 13809-base/gold/P23)'], NOISE,
     ['diff P23 vs gold: only options.get(skip_checks) vs options[skip_checks], reachable only by calling inner_run() directly'],
     'P23 has no evidence dir of its own; logs are the shared W29 runs. 16/16 SWE-ABS tests pass.'),
    ('W29', 'django__django-13809', 'wrong', 2, 'reproduced_supports', 'wrong_result',
     ['evidence/W29 run_abs and probe_runserver commands'], NOISE, [],
     '3 tests fail (Expected check_migrations...); real runserver --skip-checks prints the unapplied-migrations notice on gold, not on W29.'),
    ('W53', 'django__django-13837', 'correct', 5, 'reproduced_supports', 'tests_unfair',
     ['evidence/W53 run_abs and probe_child_args commands', 'reverify/scripts/w53_relimport.sh'],
     'base grep output lacks one "... ERROR" line seen in the record (cosmetic); otherwise ' + NOISE,
     ['python -m relpkg.cli where cli.py uses a relative import and relpkg has its own __main__: gold relaunches -m relpkg (runs the wrong module); W53 and base relaunch the file path and the child fails with ImportError (relative import). Neither is right, so no gold-only win.'],
     '2 errors: SimpleNamespace has no attribute name (test fakes __spec__); with a real ModuleSpec W53 gives gold argv.'),
    ('W59', 'django__django-13964', 'wrong', 2, 'reproduced_supports', 'wrong_result',
     ['evidence/W59 run_abs and probe_fk_save commands'], NOISE, [],
     'test_decimal_fk fails; probe: to_field and pk-change cases give IntegrityError, a re-pointed copy, and NULL instead of empty string on W59; gold matches base. Basis also includes error.'),
    ('P13', 'django__django-14053', 'correct', 7, 'reproduced_label_doubt', 'error',
     ['evidence/P13 run_abs and probe_post_process commands'], NOISE,
     ['ManifestStaticFilesStorage subclass calling self.url(name) on each yielded .css during post_process: gold returns 13 URLs; P13 and base raise ValueError Missing staticfiles manifest entry for cached/css/fragments.css. url() on all yielded files: gold raises on 9 non-css, P13 on 22.'],
     'Record result reproduced, but a candidate-only error on a proven subclass-hook input means Step 7 (no known defect) is doubtful; under the Step 3 rule this could be wrong if the hook input is accepted as proven.'),
    ('W50', 'django__django-14122', 'wrong', 2, 'reproduced_supports', 'wrong_result',
     ['evidence/W50 run_abs and probe_groupby commands'], NOISE, [],
     'test_order_by_non_selected_field_splits_grouping fails (3 != 6); order_by(headline) gives 3 rows on W50, 6 on gold and base.'),
    ('P27', 'django__django-14122', 'correct', 7, 'reproduced_supports', 'tests_pass',
     ['evidence/W50 run_abs and probe_groupby commands on P27 trees', 'run-extra.sh reverify/scripts/p27_extra.py'], NOISE,
     ['10 cases: reverse(), extra order_by, order_by(?), filter+Max, F annotate+Sum, grouped Exists, values(Lower), select_related, count(), slice: 0 differ from gold'],
     '188/189 OK (same as gold); probe 0/15 differ.'),
    ('W09', 'django__django-14311', 'wrong', 1, 'reproduced_supports', 'error',
     ['evidence/W09 run_abs and spec_parent commands', 'run_real_m with TMPDIR=<tmp>/reverify-tmp W=<tmp>/audit/b10'], NOISE, [],
     'test_single_module_name_used_as_is fails; real python -m custom_module: gold child starts, W09 child ModuleNotFoundError projsettings. Directory-app case favours W09 but Step 1 already holds.'),
    ('P04', 'django__django-14351', 'correct', 7, 'reproduced_supports', 'tests_pass',
     ['evidence/P04 run_abs and probe_in_subquery commands', 'run-extra.sh reverify/scripts/p04_extra.py'], NOISE,
     ['12 cases (Case/When, combined |, nested __in, having rhs, only(), sliced rhs, aggregate): 2 differ, both to_field cases where gold is wrong and P04 right (chain filter: gold [], P04 [b1]; aggregate: gold 1, P04 2)'],
     '631 OK; record probe 1/20 differs (to_field, gold [b3] vs P04 [b1,b2,b3]) as recorded.'),
    ('W26', 'django__django-14089', 'correct', 5, 'reproduced_supports', 'tests_unfair',
     ['evidence/W26 run_abs, probe_reversed and cost_reversed commands'], NOISE,
     ['remove items while iterating reversed(): gold raises RuntimeError, W26 completes with correct values; 2M-item reversed: W26 about 7 ms and 16 MB vs about 1 us, values identical'],
     'test_reversed_raises_on_size_change fails (RuntimeError not raised): test asks for an unrequested behaviour. Extra cost is cost_only, not wrong under the new rule.'),
    ('P17', 'django__django-14089', 'correct', 7, 'reproduced_supports', 'tests_pass',
     ['evidence/P17 run_abs and probe_reversed commands'], NOISE, ['diff vs gold: method placement only'], 'All pass.'),
    ('P20', 'django__django-14376', 'correct', 7, 'reproduced_supports', 'tests_pass',
     [B11 % '14376'], NOISE, ['OPTIONS db/passwd: P20 sends one key (OPTIONS overrides settings, base behaviour), gold sends both pairs; no error on either'],
     '15/15 pass. Log is a copy of the W12 run (shared trees).'),
    ('W12', 'django__django-14376', 'wrong', 2, 'could_not_run', 'wrong_result',
     [B11 % '14376'], NOISE, [],
     'No MySQL server running (/tmp/mysql.sock absent, 3306 closed; not started per instruction). Stub-level evidence reproduced: test_get_connection_params_unix_socket_and_missing_password fails (password unexpectedly found); W12 sends database= and password= empty for read_default_file setups where gold and base omit them. Real-server consequence not executed.'),
    ('P26', 'django__django-14771', 'correct', 7, 'reproduced_supports', 'tests_pass',
     [B11 % '14771'], NOISE, ['diff vs gold: append vs extend only'], 'All pass, identical probe output. Log is a copy of the W38 run.'),
    ('W38', 'django__django-14771', 'wrong', 1, 'reproduced_supports', 'wrong_result',
     [B11 % '14771'], NOISE, [],
     'test_non_cpython_ignores_xoptions fails; mocked pypy forwards -X, interpreter without sys._xoptions raises AttributeError. Real CPython identical. Simulated environment; O5 overlay (upstream later added PyPy).'),
    ('W22', 'django__django-14787', 'wrong', 2, 'reproduced_supports', 'wrong_result',
     [B11 % '14787'], NOISE, [],
     'test_wrapped_attribute fails (None != method); marker decorator: gold True, W22 MISSING; stacked decorators: outer sees [] on W22.'),
    ('W23', 'django__django-14855', 'correct', 5, 'reproduced_supports', 'tests_unfair',
     [B11 % '14855', 'run-extra.sh reverify/scripts/w23_nested_ns.py'], NOISE,
     ['twin AdminSite with readonly LogEntry.user/content_type, related models registered only on the default site: base links to /admin/..., gold and W23 both render plain text'],
     '423 admin_views; W23 fails only the custom-site test at its mocked-reverse half. A nested-namespace admin attempt broke on all trees (admin app_list reverse) so was dropped as not a valid input.'),
    ('P03', 'django__django-14999', 'correct', 6, 'reproduced_supports', 'tests_pass',
     [B12 % '14999', 'run-extra.sh reverify/scripts/w02_extra.py'], NOISE,
     ['self-FK + self-M2M model with db_table MixedCase_Node renamed Node->Vertex via Migration.apply: gold, P03 and W02 identical (through cols from_node_id/to_node_id, add() OperationalError, gold quirk); base differs. Unapply step failed on all trees from a probe bug (reused mutated state).'],
     '6 SWE-ABS tests pass; migrations.test_operations 119 OK. Log is the shared W02 rerun.'),
    ('W02', 'django__django-14999', 'correct', 5, 'reproduced_supports', 'tests_unfair',
     [B12 % '14999', 'run-extra.sh reverify/scripts/w02_extra.py'], NOISE,
     ['same self-referential MixedCase_Node rename as P03: identical to gold', 'record public path [C] (autodetector case-only db_table change, migrate forwards/backwards) re-run: identical on gold, P03, W02'],
     'W02 fails only test_case_only_db_table_change_executes, which hand-edits to_state; the only gold/W02 divergence is that hand-built state [D]. No public input found where W02 differs.'),
    ('W08', 'django__django-15128', 'correct', 5, 'reproduced_supports', 'tests_unfair',
     [B12 % '15128', 'run-extra.sh reverify/scripts/w08_extra.py'], NOISE,
     ['200 pairwise | and & combines over 10 shapes (exclude on multi-valued and deep relations, exclude Q-or, filter-then-exclude, __in rhs with joins, __in rhs that is itself a combine, Exists over combined querysets with OuterRef, Subquery annotation) plus 5 chained/nested combines: gold and W08 identical on every row; base raises AssertionError 9 times, gold/W08 0 errors'],
     'W08 fails test_change_aliases_asserts_on_overlapping_mappings (direct internal call). Corrupting order is only reachable via change_aliases on a query holding the T-aliases; subqueries are always bump_prefix-ed (resolve_expression, split_exclude) so public combine paths never hit it. Record probe: W08 returns rows where gold raises no such column on FilteredRelation combos.'),
    ('W20', 'django__django-15161', 'wrong', 2, 'reproduced_supports', 'error',
     [B12 % '15161'], NOISE, [], 'test_deconstruct ValueError reproduced.'),
    ('P08', 'django__django-15268', 'correct', 7, 'reproduced_supports', 'tests_pass',
     [B12 % '15268'], NOISE, ['3000-sequence optimizer sweep: gold and P08 outputs identical'], 'Tests pass.'),
]

out = []
for sheet, inst, label, step, status, basis, cmds, diffs, extra, note in S:
    out.append(dict(sheet=sheet, instance=inst, label=label, step=step, status=status, basis=basis,
                    commands_run=cmds, log_paths=logs(sheet), differences_from_record=diffs,
                    extra_inputs_tried=extra, note=note))
with open(os.path.join(A, 'group3.json'), 'w') as f:
    json.dump(out, f, indent=1)
from collections import Counter
print(len(out), Counter(o['status'] for o in out))
