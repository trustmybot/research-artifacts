#!/bin/bash
# usage: runt.sh <tree> <labels...>  runs Django's runtests.py on SQLite with the tree on PYTHONPATH (shared py3.8 venv)
tree=$1; shift
cd $tree/tests && PYTHONPATH=$tree <scratch>/audit/cache/venv/py3.8/bin/python -W ignore runtests.py --parallel 1 -v 2 "$@" 2>&1
