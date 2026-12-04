#!/bin/bash
# P21 shares django__django-13343 with W37; the W37 script builds and runs base, gold, W37 and P21.
# One command: bash run.sh > run_output.txt  (output also kept at ../W37/run_output.txt)
bash "$(dirname "$0")/../W37/run.sh"
