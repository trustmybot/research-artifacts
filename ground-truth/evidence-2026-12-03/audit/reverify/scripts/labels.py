import json, csv, os
A = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
rows = list(csv.DictReader(open(os.path.join(A, 'verify/labels-expected.csv'))))
for b in ['b9', 'b10', 'b11', 'b12']:
    for e in json.load(open(os.path.join(A, 'out', b + '.json'))):
        m = [r for r in rows if r['instance_id'] == e['instance'] and r['agent_id'] == e['agent']]
        print(e['sheet'], e['instance'], e['label_now'], e['step_now'], '->', e['label_proposed'], e['step_proposed'][:20], '| final:', [(r['rule'], r['label']) for r in m])
