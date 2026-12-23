import json,sys,os
B=sys.argv[1]; m=json.load(open(os.path.join(B,'out','merged.json')))
L=["# onplan catalog index (compact). One line per item. Grep this; full details in out/merged.json",
   "## NODE TYPES"]
for n in m['node_types']: L.append(f"NT {n['id']} | {n['scope']} | {n.get('description','')}")
L.append("## LINK TYPES")
for l in m['link_types']: L.append(f"LT {l['id']} | {','.join(l['from'])} -> {','.join(l['to'])}")
L.append("## FEATURE KINDS")
for k in m['feature_kinds'].values(): L.append(f"FK {k['id']} | {k.get('description') or ''}")
L.append("## SLOTS (id | policy | type | question | applies_when)")
for s in m['slots'].values():
    aw=s.get('applies_when') or 'always'
    ev=(' enum='+','.join(map(str,s['enum_values']))) if s.get('enum_values') else ''
    L.append(f"SL {s['id']} | {s['default_policy']} | {s['value_type']}{ev} | {s['question']} | {aw}")
L.append("## COMPANION RULES (id | when -> requires | name)")
for r in m['companion_rules'].values():
    w,q=r['when'],r['requires']
    L.append(f"CR {r['id']} | {w['node_type']}{'/'+w['kind'] if w.get('kind') else ''}{' if '+str(w['condition']) if w.get('condition') else ''} -> {q.get('slot') or (q.get('node_type','')+('/'+q['kind'] if q.get('kind') else ''))} | {r['name']}")
L.append("## CROSSLINK RULES")
for x in m['crosslink_rules'].values(): L.append(f"XL {x['id']} | {x['name']}")
open(os.path.join(B,'out','catalog_index.txt'),'w').write("\n".join(L)+"\n"); print(len(L))
