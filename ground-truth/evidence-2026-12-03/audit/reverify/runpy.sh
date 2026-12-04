#!/bin/bash
# usage: runpy.sh <tree> <script> [args...]  runs a standalone probe script with the tree on PYTHONPATH (py3.8 venv)
tree=$1; script=$2; shift 2
cd <tmp> && PYTHONPATH=$tree PYTHONDONTWRITEBYTECODE=1 ${PY:-<scratch>/audit/cache/venv/py3.8/bin/python} -W ignore "$script" "$@" 2>&1
