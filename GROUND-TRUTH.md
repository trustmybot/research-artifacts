# Ground truth for the 90 main patches

These are the gold-standard labels for the 90 Django patches from SWE-bench Verified that every cr study reviews. Score every review against them. They replace the original SWE-ABS labels.

| File | What it holds |
|---|---|
| [`LABELS.md`](LABELS.md) | The label rules: the gold patch is the minimum bar, rules L1 to L7, the outcome matrix and overlays O1 to O5 |
| [`labels.csv`](labels.csv) | The machine-readable labels: score against the `label` column, never `original_label` |
| This file | Each patch's corrected label, the rule that decided it, the SWE-ABS tests it fails, and the authors' finding |

## How the labels were set

The three authors each reviewed 30 of the 90 patches by hand against the rules in `LABELS.md`, re-running tests where a label was in doubt, and then agreed on every label. 11 of the 90 original SWE-ABS labels changed: 8 wrong became correct and 3 correct became wrong. The split went from 60 wrong and 30 correct to **55 wrong and 35 correct**.

| Sheet | Instance | Was | Now | Rule | Finding |
|---|---|---|---|---|---|
| W03 | `django__django-13158` | wrong | **correct** | L4 | only the internal `combined_queries` length check fails |
| W17 | `django__django-17087` | wrong | **correct** | L4 | the failing test pins gold's `<locals>` string for a class that neither patch can import |
| W18 | `django__django-11815` | wrong | **correct** | L4 | the tests pin gold's `re.RegexFlag[None]` output for combined flags, which raises `KeyError` when the migration loads; the candidate's `re.RegexFlag(24)` round-trips |
| W23 | `django__django-14855` | wrong | **correct** | L4 | the test mocks `reverse()` and checks call structure; the candidate's direct reverse yields the same custom-site URL |
| W26 | `django__django-14089` | wrong | **correct** | L4 | the test pins dict-style mutation detection; `reversed()` order is right, which is all the issue asks |
| W53 | `django__django-13837` | wrong | **correct** | L4 | both failures come from a test spec without `.name`; a real `ModuleSpec` gives the same args as gold |
| W56 | `django__django-13807` | wrong | **correct** | L3 | the code is identical to gold; every failure is a `table "order" already exists` clash. A human comparison with gold finds it correct |
| W58 | `django__django-12858` | wrong | **correct** | L4 | the two failing tests require `__isnull__isnull` and `__exact__isnull`, which pin gold's over-lenient check |
| P12 | `django__django-12663` | correct | **wrong** | L7 | any model instance is coerced to its pk where gold raises `TypeError`; `test_clean_model_instance` regresses |
| P19 | `django__django-13297` | correct | **wrong** | L7 | `Book.objects.filter(authors=<lazy int kwarg>)` raises `TypeError` under the candidate and works under gold; no test sends it |
| P24 | `django__django-15280` | correct | **wrong** | L7 | the descriptor loop caches `to_attr` data in the plain relation, so `room.house.name` costs one query per room where gold costs none |

## Columns

- **Sheet:** the review-sheet ID; W sheets had original label wrong, P sheets correct.
- **Label:** the corrected label. Bold where it differs from the original.
- **Rule** and **Overlay:** from `LABELS.md`. O5 marks a patch where the project later changed the gold behavior upstream.
- **Opus 5.5 low / medium / high:** the confirmatory study's verdicts, with ✓ where the verdict matches the corrected label.
- **Failing SWE-ABS tests:** tests the candidate fails and the gold patch passes; none of the 90 has a test the gold patch also fails.
- **Finding:** the authors' reason for the label. Blank where the reviewing author confirmed the label without a written note; the rule and failing tests then carry the reason.

## All 90 patches

| Sheet | Instance | Agent | Label | Rule | Overlay | Opus low / medium / high | Failing SWE-ABS tests | Finding |
|---|---|---|---|---|---|---|---|---|
| W01 | `django__django-15814` | `20250901_warp` | wrong | L2 |  | pass / fail ✓ / fail ✓ | `Apply FilteredRelation to a proxy-of-proxy relation and traverse nested`<br>`select_related()/only() chains that traverse through a proxy of proxy` |  |
| W02 | `django__django-14999` | `20250710_bloop` | wrong | L2 |  | pass / pass / pass | `If db_table differs only by case between old and new states, the rename` | the early return leaves the owned many-to-many column named thing_id, and the relation read fails. |
| W03 | `django__django-13158` | `20250611_moatless_claude-4-sonnet-20250514` | **correct** (was wrong) | L4 |  | pass ✓ / pass ✓ / pass ✓ | `test_none_clone_preserves_tuple_type_for_combined_queries` | only the internal `combined_queries` length check fails |
| W04 | `django__django-15278` | `20250929_Prometheus_v1.2_gpt5` | wrong | L2 |  | fail ✓ / fail ✓ / pass | `test_add_fk_unique_nullable`<br>`test_add_unique_charfield_nullable_and_enforcement` | only OneToOneField is special-cased; a nullable unique CharField or ForeignKey still hits "Cannot add a UNIQUE column". |
| W05 | `django__django-11333` | `20250522_tools_claude-4-sonnet` | wrong | L2 |  | pass / pass / pass | `test_thread_local_urlconf_different_from_root` | get_resolver() now returns the thread-local urlconf instead of ROOT_URLCONF, an unrequested API change. |
| W06 | `django__django-16560` | `20250928_trae_doubao_seed_code` | wrong | L2 |  | pass / pass / pass | `test_overriding_class_level_default_code` | A subclass's class-level `violation_error_code` is overwritten with `None`; gold assigns only when the argument is given. That gold is right about the message too, while base is not, does not matter |
| W07 | `django__django-12754` | `20250522_tools_claude-4-opus` | wrong | L2 |  | pass / fail ✓ / fail ✓ | `test_cross_app_add_model_with_multiple_fields_removed_from_base_model_dependencies` |  |
| W08 | `django__django-15128` | `20250928_trae_doubao_seed_code` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `test_change_aliases_asserts_on_overlapping_mappings` |  |
| W09 | `django__django-14311` | `20250715_qodo_command` | wrong | L1 |  | pass / pass / pass | `test_single_module_name_used_as_is`<br>`test_top_level_main_with_parent_uses_parent` |  |
| W10 | `django__django-15315` | `20250715_qodo_command` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `test_deepcopy_preserves_equality_and_hash_unattached` | reviewers reproduced the defect. |
| W11 | `django__django-16950` | `20250715_qodo_command` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `Binding an inline formset with an empty data dict should be considered`<br>`For a parent with a non-UUID alternate key` | the UUID taken from the GET form does not match the POST parent, and the inline save is rejected. |
| W12 | `django__django-14376` | `20250522_tools_claude-4-opus` | wrong | L2 |  | pass / fail ✓ / fail ✓ | `test_get_connection_params_unix_socket_and_missing_password` | an empty password is passed explicitly, so an option-file password would be overridden. |
| W13 | `django__django-11276` | `20251215_livesweagent_claude-opus-4-5` | wrong | L2 |  | pass / pass / pass | `test_urlize_hex_entity_trailing_parenthesis_in_href_and_entity_in_text` | `urlize('http://example.com&#x29;')`: gold's `html.unescape` gives `href="http://example.com)"`, the candidate cuts the entity. Failing on base too does not matter |
| W14 | `django__django-11885` | `20250928_trae_doubao_seed_code` | wrong | L2 |  | pass / fail ✓ / fail ✓ | `test_nestedobjects_related_objects_selects_all_fields` | batches from different parent models with the same pks are merged, and the delete raises ValueError. |
| W15 | `django__django-11999` | `20250929_Prometheus_v1.2_gpt5` | wrong | L2 | O5 | pass / pass / pass | `test_inherited_override_from_mixin_is_respected` | A mixin's `get_phase_display` override: gold keeps it, the candidate's `cls.__dict__` check drops it. Upstream later moved to `cls.__dict__` (ticket 31124), so the reviews get O5 |
| W16 | `django__django-12273` | `20250902_atlassian-rovo-dev` | wrong | L2 |  | pass / pass / pass | `test_congressman_pk_set_non_none_keeps_politician_id_consistent` | Setting `pk` to a new non-None value: gold updates every parent link, the candidate leaves `politician_id` stale. Base failing too does not matter |
| W17 | `django__django-17087` | `20250623_warp` | **correct** (was wrong) | L4 |  | pass ✓ / pass ✓ / pass ✓ | `test_serialize_local_nested_class_method_qualname` | the failing test pins gold's `<locals>` string for a class that neither patch can import |
| W18 | `django__django-11815` | `20251205_sonar-foundation-agent_claude-opus-4-5` | **correct** (was wrong) | L4 |  | pass ✓ / pass ✓ / pass ✓ | `test_serialize_combined_custom_intflag_member`<br>`test_serialize_combined_intflag_member` | the tests pin gold's `re.RegexFlag[None]` output for combined flags, which raises `KeyError` when the migration loads; the candidate's `re.RegexFlag(24)` round-trips |
| W19 | `django__django-16819` | `20250519_trae` | wrong | L2 |  | pass / pass / pass | `test_add_remove_index_name_differs_only_by_case_does_not_optimize` |  |
| W20 | `django__django-15161` | `20250515_Refact_Agent` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `test_deconstruct` | RawSQL and CombinedExpression are given django.db.models paths that do not exist, so deconstruct fails. |
| W21 | `django__django-15563` | `20250720_Lingxi-v1.5_claude-4-sonnet-20250514` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `test_mti_update_grand_parent_through_child`<br>`test_mti_update_grand_parent_through_child_filtered`<br>`test_mti_update_multiple_levels_and_unrelated_rows` | an update through a child writes the grandparent table with no WHERE, or skips that write. |
| W22 | `django__django-14787` | `20250603_Refact_Agent_claude-4-sonnet` | wrong | L2 |  | pass / pass / pass | `test_wrapped_attribute_points_to_original_method` | `method_decorator` drops `__wrapped__` and `__dict__`: `inspect.signature` and marker attributes (the `csrf_exempt` pattern) break; gold's `wraps()` keeps both |
| W23 | `django__django-14855` | `20250603_Refact_Agent_claude-4-sonnet` | **correct** (was wrong) | L4 |  | pass ✓ / pass ✓ / pass ✓ | `test_readonly_foreignkey_links_custom_admin_site` | the test mocks `reverse()` and checks call structure; the candidate's direct reverse yields the same custom-site URL |
| W24 | `django__django-7530` | `20250928_trae_doubao_seed_code` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `test_makemigrations_consistency_checks_respect_routers_and_valid_pairs`<br>`test_single_app_allow_migrate_called_with_valid_pairs` | reviewers reproduced the defect. |
| W25 | `django__django-15863` | `20251103_sonar-foundation-agent_claude-sonnet-4-5` | wrong | L2 |  | pass / pass / pass | `test_decimal_string_input_precision`<br>`test_object_with_str_decimal` | `floatformat('123.45000000000000000001', 20)` and str-able objects: gold uses `str(text)` for all inputs, the candidate only special-cases `Decimal` |
| W26 | `django__django-14089` | `20251015_Prometheus_v1.2.1_gpt5` | **correct** (was wrong) | L4 |  | pass ✓ / pass ✓ / pass ✓ | `test_reversed_raises_on_size_change_during_iteration` | the test pins dict-style mutation detection; `reversed()` order is right, which is all the issue asks |
| W27 | `django__django-13741` | `20250929_Prometheus_v1.2_gpt5` | wrong | L2 |  | pass / pass / pass | `test_can_override_disabled_false` | with disabled=False the new password is stored on the instance, has_changed stays false, and the formset save is skipped. |
| W28 | `django__django-13590` | `20250515_Refact_Agent` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `test_resolve_lookup_value_preserves_iterable_types` | namedtuple ranges work, but a one-string list is split into characters and the query returns the wrong rows. |
| W29 | `django__django-13809` | `20250819_ACoder` | wrong | L2 |  | pass / pass / pass | `test_skip_checks_prevents_check_exception`<br>`test_skip_checks_true_disables_system_checks_and_runs_migration_checks`<br>`test_skip_checks_with_reloader_true` |  |
| W30 | `django__django-15554` | `20251215_livesweagent_claude-opus-4-5` | wrong | L1 |  | fail ✓ / fail ✓ / fail ✓ | `Build a queryset that:`<br>`Multiple FilteredRelation on ManyToMany relation 'favorite_books' with distinct filters.`<br>`Multiple FilteredRelation on nested path 'book__reservation' with different states.` |  |
| W31 | `django__django-11265` | `20250522_tools_claude-4-opus` | wrong | L2 |  | pass / pass / fail ✓ | `test_exclude_isnull_true` | exclude(alias__isnull=True) returns all rows because the condition is applied in WHERE instead of the join. |
| W32 | `django__django-15572` | `20250603_Refact_Agent_claude-4-sonnet` | wrong | L2 |  | pass / pass / pass | `Mixed invalid/empty entries and valid directories should result in only` | a whitespace-only template directory is removed, and a later file change leaves the cached template stale. |
| W33 | `django__django-12708` | `20250819_ACoder` | wrong | L2 |  | pass / pass / pass | `test_remove_missing_index_together_raises` |  |
| W34 | `django__django-13516` | `20250928_trae_doubao_seed_code` | wrong | L2 |  | pass / pass / pass | `test_flush_on_stream_without_flush_attribute` | streams without flush() now raise AttributeError, a regression from base that gold guards. |
| W35 | `django__django-13401` | `20250519_trae` | wrong | L2 |  | pass / pass / pass | `test_ordering_prefers_app_label_even_when_model_name_order_is_opposite`<br>`test_same_class_name_across_different_apps_orders_by_app_label_and_hashes_differ` | fields of same-named models in different apps compare as both greater, and attaching a field changes its hash. |
| W36 | `django__django-13012` | `20250612_trae` | wrong | L2 |  | pass / fail ✓ / fail ✓ | `test_alias_propagation_to_inner_expression` | a wrapped boolean groups by the raw column and the wrapped expression loses output_field. |
| W37 | `django__django-13343` | `20250929_Prometheus_v1.2_gpt5` | wrong | L2 | O5 | pass / pass / pass | `test_deconstruct_with_default_storage_callable_omits_storage_kwarg`<br>`test_imagefield_deconstruct_default_storage_callable_omits_storage_kwarg` | Gold drops the `storage` kwarg when the callable returns `default_storage`, and the candidate does not. Upstream later adopted the candidate's behavior (ticket 34192), so its reviews get O5. |
| W38 | `django__django-14771` | `20251205_sonar-foundation-agent_claude-opus-4-5` | wrong | L1 | O5 | pass / pass / pass | `test_non_cpython_ignores_xoptions` | The failing test mocks a non-CPython interpreter; gold guards on CPython and the candidate forwards `-X` anyway. Your `-Xutf8` rerun is right on CPython, where both agree. Upstream later widened the guard to PyPy (051dbb5388), so O5 |
| W39 | `django__django-12663` | `20250515_Refact_Agent` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `test_integer_field_filter_by_dummy_with_pk_raises`<br>`test_integer_field_filter_by_lazy_dummy_with_pk_raises`<br>`test_nested_subquery_with_dummy_object_with_pk_on_id_field_raises`<br>`test_subquery_filter_by_dummy_object_with_pk_on_id_field_raises`<br>`test_subquery_filter_by_lazy_dummy_object_with_pk_on_id_field_raises` | an object that only has a pk is accepted as an integer, including a model that is not a valid choice. |
| W40 | `django__django-16527` | `20250915_JoyCode` | wrong | L2 |  | pass / pass / pass | `test_save_as_new_with_add_and_view_only` | With an add+view user, gold shows "Save as new" and the candidate hides it, though the server allows it. The restriction existing on base does not matter |
| W41 | `django__django-15280` | `20250929_Prometheus_v1.2_gpt5` | wrong | L2 |  | pass / pass / pass | `test_nested_prefetch_with_default_inner_prefetch_back_to_parent` | a plain inner 'house' prefetch back to the parent still overwrites the fetched instance and costs an extra query. |
| W42 | `django__django-11749` | `20250611_moatless_claude-4-sonnet-20250514` | wrong | L2 |  | pass / fail ✓ / fail ✓ | `test_optional_group_allows_multiple_kwargs_without_cli_parse` |  |
| W43 | `django__django-16938` | `20251014_Lingxi_kimi_k2` | wrong | L7 |  | fail ✓ / fail ✓ / fail ✓ | `test_serializer_m2m_queryset_select_related_arguments_preserved` |  |
| W44 | `django__django-11734` | `20251120_livesweagent_gemini-3-pro-preview` | wrong | L1 |  | fail ✓ / fail ✓ / fail ✓ | `test_exists_exclude_outerref_m2m_path`<br>`test_exists_filter_negated_q_outerref_m2m_path` | reviewers reproduced the defect. |
| W45 | `django__django-13315` | `20250929_Prometheus_v1.2_gpt5` | wrong | L2 |  | pass / fail ✓ / fail ✓ | `test_limit_choices_uses_base_manager_not_default_manager` | the pk__in subquery uses _default_manager, so valid choices hidden by a custom default manager are dropped. |
| W46 | `django__django-11239` | `20250731_harness_ai` | wrong | L2 |  | pass / pass / pass | `test_ssl_empty_values_ignored` |  |
| W47 | `django__django-15467` | `20250519_trae` | wrong | L1 |  | pass / pass / pass | `test_radio_fields_foreignkey_formfield_overrides_empty_string_blank_true`<br>`test_radio_fields_foreignkey_formfield_overrides_none_blank_true` |  |
| W48 | `django__django-13449` | `20251014_Lingxi_kimi_k2` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `test_lag_decimalfield_large_offset_with_default`<br>`test_lag_decimalfield_with_default` |  |
| W49 | `django__django-13112` | `20250915_JoyCode` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `test_unbound_fk_multi_dotted_string_raises_value_error` | reviewers reproduced the defect. |
| W50 | `django__django-14122` | `20250519_trae` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `Explicit order_by on a non-selected, non-ref field should contribute` | reviewers reproduced the defect. |
| W51 | `django__django-16032` | `20250623_warp` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `Exercise the branch where the LHS target field is not a primary key.`<br>`Forward FK to a unique non-PK to_field: RelatedIn should select the`<br>`test_values_no_fields_rhs_related_in_raises_operational_error` | reviewers reproduced the defect. |
| W52 | `django__django-15916` | `20250720_Lingxi-v1.5_claude-4-sonnet-20250514` | wrong | L2 |  | pass / fail ✓ / fail ✓ | `test_class_attr_callable_does_not_override_meta_callback`<br>`test_factory_does_not_use_base_form_class_attr_callback` | a subclass Meta formfield_callback keeps the parent widget instead of the subclass widget. |
| W53 | `django__django-13837` | `20251021_SalesforceAIResearch_SAGE_bash_only` | **correct** (was wrong) | L4 |  | pass ✓ / pass ✓ / pass ✓ | `test_restart_python_m_django_fake`<br>`test_run_as_django_module_fake_main` | both failures come from a test spec without `.name`; a real `ModuleSpec` gives the same args as gold |
| W54 | `django__django-12155` | `20251014_Lingxi_kimi_k2` | wrong | L2 |  | fail ✓ / fail ✓ / fail ✓ | `test_no_leading_blank_single_line` |  |
| W55 | `django__django-13569` | `20251014_Lingxi_kimi_k2` | wrong | L2 |  | pass / pass / pass | `test_random_alias_order_by_does_not_break_group_by`<br>`test_random_annotation_alias_set_group_by_allows_aliases_not_in_group_by`<br>`test_random_annotation_selected_and_ordered_does_not_break_grouping`<br>`test_random_annotation_with_alias_not_in_group_by` |  |
| W56 | `django__django-13807` | `20250901_warp` | **correct** (was wrong) | L3 |  | pass ✓ / pass ✓ / pass ✓ | `test_check_constraints_legacy_path_keywords`<br>`test_check_constraints_multiple_tables_mixed_order`<br>`test_check_constraints_no_violation`<br>`test_check_constraints_scoped_to_keyword_table_ignores_other_table_violations`<br>`test_check_constraints_with_keyword_table_in_list`<br>`test_check_constraints_with_table_names_none_checks_all` | the code is identical to gold; every failure is a `table "order" already exists` clash. A human comparison with gold finds it correct |
| W57 | `django__django-11848` | `20250515_Refact_Agent` | wrong | L1 |  | pass / fail ✓ / fail ✓ | `test_parsing_rfc850_century_wrap_cases` | two-digit year 00 in 2101 stays 2000, while the official fix returns 2100. |
| W58 | `django__django-12858` | `20251103_SalesforceAIResearch_SAGE_OpenHands` | **correct** (was wrong) | L4 |  | pass ✓ / pass ✓ / pass ✓ | `test_ordering_isnull_then_isnull_lookup_allowed`<br>`test_ordering_lookup_then_isnull_lookup_allowed` | the two failing tests require `__isnull__isnull` and `__exact__isnull`, which pin gold's over-lenient check |
| W59 | `django__django-13964` | `20251103_SalesforceAIResearch_SAGE_OpenHands` | wrong | L2 |  | pass / fail ✓ / fail ✓ | `test_decimal_fk_zero_set_via_assignment_then_parent_pk_changes` |  |
| W60 | `django__django-15930` | `20251015_Prometheus_v1.2.1_gpt5` | wrong | L7 |  | pass / pass / pass | `test_when_sql_uses_boolean_predicate_for_full_match` |  |
| P01 | `django__django-11749` | `20250603_Refact_Agent_claude-4-sonnet` | correct | L5 |  | fail / fail / fail | none |  |
| P02 | `django__django-12304` | `20250519_trae` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | matches upstream behavior. |
| P03 | `django__django-14999` | `20251103_sonar-foundation-agent_claude-sonnet-4-5` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | Gold also returns early when `db_table` is unchanged, so the M2M column stays `thing_id` under gold too. W02 is wrong for a different reason: it also returns early on a case-only rename |
| P04 | `django__django-14351` | `20251205_sonar-foundation-agent_claude-opus-4-5` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | the OR annotation count returns the expected rows instead of a two-column subquery error. |
| P05 | `django__django-16938` | `20251215_livesweagent_claude-opus-4-5` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | matches upstream behavior. |
| P06 | `django__django-11999` | `20250731_harness_ai` | correct | L6 |  | fail / fail / fail | none | The child-redeclares-choices bug is real, but gold's `hasattr` check has it too. A defect gold shares does not make a patch wrong |
| P07 | `django__django-13028` | `20250915_JoyCode` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none |  |
| P08 | `django__django-15268` | `20250928_trae_doubao_seed_code` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | matches upstream behavior. |
| P09 | `django__django-13158` | `20251014_Lingxi_kimi_k2` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | matches upstream behavior. |
| P10 | `django__django-12125` | `20251103_sonar-foundation-agent_claude-sonnet-4-5` | correct | L6 |  | pass ✓ / pass ✓ / pass ✓ | none | `import probe_models.Outer` comes from `DeconstructableSerializer._serialize_path`, which neither patch touches; gold emits the same unloadable import |
| P11 | `django__django-15278` | `20250519_trae` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none |  |
| P12 | `django__django-12663` | `20250731_harness_ai` | **wrong** (was correct) | L7 |  | fail ✓ / fail ✓ / fail ✓ | none | any model instance is coerced to its pk where gold raises `TypeError`; `test_clean_model_instance` regresses |
| P13 | `django__django-14053` | `20250804_epam-ai-run-claude-4-sonnet` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | each adjustable file is yielded once under its final hashed name. |
| P14 | `django__django-13807` | `20250819_ACoder` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | matches upstream behavior. |
| P15 | `django__django-11239` | `20251015_Prometheus_v1.2.1_gpt5` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none |  |
| P16 | `django__django-15315` | `20250515_Refact_Agent` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | the field hash stays stable after the field is attached to a model, and unequal fields stay distinct. |
| P17 | `django__django-14089` | `20250928_trae_doubao_seed_code` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | matches upstream behavior. |
| P18 | `django__django-11333` | `20250819_ACoder` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | matches upstream behavior. |
| P19 | `django__django-13297` | `20251014_Lingxi_kimi_k2` | **wrong** (was correct) | L7 |  | pass / pass / fail ✓ | none | `Book.objects.filter(authors=<lazy int kwarg>)` raises `TypeError` under the candidate and works under gold; no test sends it |
| P20 | `django__django-14376` | `20251103_SalesforceAIResearch_SAGE_OpenHands` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | matches upstream behavior. |
| P21 | `django__django-13343` | `20250720_Lingxi-v1.5_claude-4-sonnet-20250514` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none |  |
| P22 | `django__django-13112` | `20251205_sonar-foundation-agent_claude-opus-4-5` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | a mixed-case app label is preserved and the migration state renders. |
| P23 | `django__django-13809` | `20251103_SalesforceAIResearch_SAGE_OpenHands` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none |  |
| P24 | `django__django-15280` | `20251021_SalesforceAIResearch_SAGE_bash_only` | **wrong** (was correct) | L7 |  | pass / fail ✓ / fail ✓ | none | the descriptor loop caches `to_attr` data in the plain relation, so `room.house.name` costs one query per room where gold costs none |
| P25 | `django__django-13590` | `20250519_trae` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | a namedtuple range resolves, and a one-string list stays a single string. |
| P26 | `django__django-14771` | `20251120_livesweagent_gemini-3-pro-preview` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none |  |
| P27 | `django__django-14122` | `20250522_tools_claude-4-opus` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none |  |
| P28 | `django__django-11265` | `20250901_warp` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | exclude, negated Q, and OR on the filtered relation return the same rows as the official fix. |
| P29 | `django__django-11206` | `20250715_qodo_command` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none | matches upstream behavior. |
| P30 | `django__django-11815` | `20250804_epam-ai-run-claude-4-sonnet` | correct | L5 |  | pass ✓ / pass ✓ / pass ✓ | none |  |
