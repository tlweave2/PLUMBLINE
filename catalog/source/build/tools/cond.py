"""Condition language for onplan catalog: parser and evaluator.

Grammar:
  expr   := or
  or     := and ('or' and)*
  and    := unary ('and' unary)*
  unary  := 'not' unary | atom
  atom   := '(' expr ')' | 'always' | 'never' | exists | filled | comparison
  exists := 'exists' (comparison | 'node_type' '=' literal)
  filled := 'filled' '(' path ')'
  comparison := path op literal | path 'in' '[' literal (',' literal)* ']'
  op     := '=' | '!=' | 'has' | '<' | '<=' | '>' | '>='
  path   := ident '.' ident | 'node_type'
  literal:= 'string' | number | true | false
"""
import re

TOK = re.compile(r"\s*(?:(\()|(\))|(\[)|(\])|(,)|(<=|>=|!=|=|<|>)|'([^']*)'|\"([^\"]*)\"|(-?\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z_][A-Za-z0-9_]*)?))")


class CondError(Exception):
    pass


def tokenize(s):
    s = str(s).strip()
    pos, out = 0, []
    while pos < len(s):
        m = TOK.match(s, pos)
        if not m or m.end() == pos:
            if s[pos:].strip() == "":
                break
            raise CondError(f"bad token at {pos}: {s[pos:pos+20]!r}")
        pos = m.end()
        lp, rp, lb, rb, cm, op, sq, dq, num, ident = m.groups()
        if lp: out.append(("(", "("))
        elif rp: out.append((")", ")"))
        elif lb: out.append(("[", "["))
        elif rb: out.append(("]", "]"))
        elif cm: out.append((",", ","))
        elif op: out.append(("op", op))
        elif sq is not None: out.append(("lit", sq))
        elif dq is not None: out.append(("lit", dq))
        elif num is not None: out.append(("lit", float(num) if "." in num else int(num)))
        elif ident is not None:
            low = ident.lower()
            if low in ("and", "or", "not", "exists", "filled", "always", "never", "in", "has", "contains"):
                out.append(("has", "has") if low == "contains" else (low, low))
            elif low in ("true", "false"):
                out.append(("lit", low == "true"))
            else:
                out.append(("id", ident))
    return out


class P:
    def __init__(self, toks):
        self.t, self.i = toks, 0

    def peek(self, k=0):
        return self.t[self.i + k] if self.i + k < len(self.t) else (None, None)

    def eat(self, kind=None):
        tok = self.peek()
        if kind and tok[0] != kind:
            raise CondError(f"expected {kind}, got {tok}")
        self.i += 1
        return tok

    def parse(self):
        e = self.or_()
        if self.i != len(self.t):
            raise CondError(f"trailing tokens: {self.t[self.i:]}")
        return e

    def or_(self):
        items = [self.and_()]
        while self.peek()[0] == "or":
            self.eat(); items.append(self.and_())
        return items[0] if len(items) == 1 else {"or": items}

    def and_(self):
        items = [self.unary()]
        while self.peek()[0] == "and":
            self.eat(); items.append(self.unary())
        return items[0] if len(items) == 1 else {"and": items}

    def unary(self):
        if self.peek()[0] == "not":
            self.eat(); return {"not": self.unary()}
        return self.atom()

    def atom(self):
        k, v = self.peek()
        if k == "(":
            self.eat(); e = self.or_(); self.eat(")"); return e
        if k == "always":
            self.eat(); return {"always": True}
        if k == "never":
            self.eat(); return {"always": False}
        if k == "exists":
            self.eat(); c = self.comparison(); return {"exists": c}
        if k == "filled":
            self.eat(); self.eat("("); _, path = self.eat("id"); self.eat(")")
            return {"filled": path}
        return self.comparison()

    def comparison(self):
        _, path = self.eat("id")
        k, v = self.peek()
        if k == "op" or k == "has":
            self.eat()
            op = "has" if k == "has" else v
            _, lit = self.eat("lit")
            return {"cmp": [path, op, lit]}
        if k == "in":
            self.eat(); self.eat("[")
            vals = [self.eat("lit")[1]]
            while self.peek()[0] == ",":
                self.eat(); vals.append(self.eat("lit")[1])
            self.eat("]")
            return {"cmp": [path, "in", vals]}
        if k == "filled":
            self.eat(); return {"filled": path}
        # bare path: truthy test (bool slot is true / reserved key such as area_x.not_needed)
        return {"cmp": [path, "=", True]}


def parse(s):
    if s is None:
        return {"always": True}
    return P(tokenize(s)).parse()


def paths(ast, out=None):
    """All slot paths referenced (excluding node_type)."""
    out = set() if out is None else out
    if isinstance(ast, dict):
        if "cmp" in ast:
            out.add(ast["cmp"][0])
        elif "filled" in ast:
            out.add(ast["filled"])
        else:
            for v in ast.values():
                if isinstance(v, list):
                    for x in v: paths(x, out)
                else:
                    paths(v, out)
    return out


def literals(ast, out=None):
    out = [] if out is None else out
    if isinstance(ast, dict):
        if "cmp" in ast:
            p, op, lit = ast["cmp"]
            for l in (lit if isinstance(lit, list) else [lit]):
                out.append((p, op, l))
        else:
            for v in ast.values():
                if isinstance(v, list):
                    for x in v: literals(x, out)
                else:
                    literals(v, out)
    return out


# ---------------- evaluation over a plan -----------------
# plan = {"nodes": [{"id","type","kind","values":{slot_key: value}}], "links": [...]}
NOT_NEEDED = "__not_needed__"


def _get(node, path):
    t, key = path.split(".", 1)
    if key == "kind" and node.get("type") == "feature":
        return node.get("kind")
    if key == "not_needed":
        return bool(node.get("not_needed", False))
    return node.get("values", {}).get(key)


def _cmp(val, op, lit):
    if op == "in":
        if isinstance(val, list):
            return any(v in lit for v in val)
        return val in lit
    if val is None or val == NOT_NEEDED:
        return False  # round 1: unset or not-needed never matches (SQL NULL semantics); use not filled(x) explicitly
    if op == "=":
        return val == lit if not isinstance(val, list) else lit in val
    if op == "!=":
        return val != lit if not isinstance(val, list) else lit not in val
    if op == "has":
        return lit in val if isinstance(val, (list, str)) else val == lit
    try:
        a, b = float(val), float(lit)
    except (TypeError, ValueError):
        return False
    return {"<": a < b, "<=": a <= b, ">": a > b, ">=": a >= b}[op]


def evaluate(ast, plan, node=None):
    """node: the current node (for per-node paths). Paths on other types resolve against
    the singleton node of that type (product, area_*) or, inside exists, any node."""
    if "always" in ast:
        return ast["always"]
    if "or" in ast:
        return any(evaluate(x, plan, node) for x in ast["or"])
    if "and" in ast:
        return all(evaluate(x, plan, node) for x in ast["and"])
    if "not" in ast:
        return not evaluate(ast["not"], plan, node)
    if "exists" in ast:
        p, op, lit = ast["exists"]["cmp"]
        if p == "node_type":
            return any(_cmp(n["type"], op, lit) for n in plan["nodes"])
        t = p.split(".", 1)[0]
        return any(_cmp(_get(n, p), op, lit) for n in plan["nodes"] if n["type"] == t)
    if "filled" in ast:
        tgt = _target(ast["filled"], plan, node)
        v = _get(tgt, ast["filled"]) if tgt else None
        return v not in (None, "", NOT_NEEDED, [])
    if "cmp" in ast:
        p, op, lit = ast["cmp"]
        if p == "node_type":
            return node is not None and _cmp(node["type"], op, lit)
        t = p.split(".", 1)[0]
        if node is not None and node["type"] == t:
            return _cmp(_get(node, p), op, lit)
        if t == "product" or t.startswith("area_"):
            tgt = _target(p, plan, node)
            return tgt is not None and _cmp(_get(tgt, p), op, lit)
        # round 2: a path on another per-item type means "any node of that type" (finding 7)
        return any(_cmp(_get(n, p), op, lit) for n in plan["nodes"] if n["type"] == t)
    raise CondError(f"bad ast {ast}")


def _target(path, plan, node):
    t = path.split(".", 1)[0]
    if node is not None and node["type"] == t:
        return node
    for n in plan["nodes"]:
        if n["type"] == t:
            return n  # singleton (product/area) or first match
    return None
