#!/bin/bash
# Re-runs the saved b15 evidence scripts unchanged (TMPDIR=<tmp>) and stores the logs under reverify/<sheet>/.
A=<scratch>/audit
E=$A/evidence
R=$A/reverify
export TMPDIR=<tmp>
mkdir -p $R/W52 $R/W60 $R/W51 $R/W40 $R/W06 $R/W19
bash $E/W52/run-abs.sh > $R/W52/run-abs.log 2>&1
bash $E/W52/run-probe.sh > $R/W52/run-probe.log 2>&1
bash $E/W60/run-abs.sh > $R/W60/run-abs.log 2>&1
bash $E/W60/run-probe.sh > $R/W60/run-probe.log 2>&1
bash $E/W51/run-abs.sh > $R/W51/run-abs.log 2>&1
bash $E/W51/run-probe.sh > $R/W51/run-probe.log 2>&1
bash $E/W40/run.sh > $R/W40/run.log 2>&1
bash $E/W06/run.sh > $R/W06/run.log 2>&1
bash $E/W19/run.sh > $R/W19/run.log 2>&1
echo b15 done
