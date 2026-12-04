#!/usr/bin/env python3
"""Convert the exported "questions bank" Google Doc text into site Markdown.

Usage: python3 tools/import_doc.py <exported.txt>
Writes content/import/<topic>.md (one file per site topic) and prints stats.
Questions that have no answer text in the source are skipped and reported.
"""
import json, re, sys, os, collections

SRC = sys.argv[1]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'content', 'import')

# doc section number -> (site topic id, group label)
MAP = {
    1: ('java', 'Core Java'), 2: ('java', 'Collections'), 3: ('java', 'Java 8+ Features'),
    4: ('java', 'Multithreading & Concurrency'), 5: ('java', 'OOP & SOLID'),
    6: ('spring-boot', 'Spring Framework'), 7: ('spring-boot', 'Spring Boot'),
    8: ('spring-boot', 'Spring Security & JWT'), 9: ('spring-boot', 'Hibernate / JPA'),
    10: ('spring-boot', 'Transactions'),
    11: ('sql', 'SQL / Oracle'), 12: ('sql', 'RDBMS vs NoSQL'),
    13: ('microservices', 'Microservices Q&A'),
    14: ('kafka', 'Kafka Q&A'), 15: ('kafka', 'RabbitMQ'),
    16: ('system-design', 'REST API'), 17: ('system-design', 'Caching'), 18: ('system-design', 'System Design'),
    19: ('devops', 'CI/CD & DevOps'), 20: ('devops', 'Production Troubleshooting'),
    21: ('leadership', 'Team Lead & Leadership'),
}

raw = json.load(open(SRC))['fileContent'] if SRC.endswith('.json') else open(SRC, encoding='utf-8').read()
raw = raw.replace('\r', '')
raw = re.sub(r'\n(ynchronization controls)', r'\nS\1', raw)  # dropped first letter in source


def strip_citations(s):
    # remove [[1](url),[ 2](url)] style source citations
    return re.sub(r'\s*\[\[\s*\d+\s*\]\(.*?\)(?:\s*,\s*\[\s*\d+\s*\]\(.*?\))*\]', '', s)


def unescape(s):
    return re.sub(r'\\([\\`*_{}\[\]()#+\-.!|<>~"\'&:$%^=/])', r'\1', s)


CODE_START = re.compile(r'^\s*(@\w+|public\b|private\b|protected\b|class\b|interface\b|enum\b|record\b|import\b|package\b|static\b|final\b|abstract\b|void\b|'
                        r'for\s*\(|if\s*\(|while\s*\(|switch\s*\(|try\b|catch\b|synchronized\b|return\b|throw\b|new\b|//|/\*|\*/|\*\s|\}|\{|'
                        r'(List|Map|Set|String|int|long|double|boolean|Optional|Stream|Object|var|Thread|ExecutorService|CompletableFuture|Integer|Collection|Queue|Deque|StringBuilder)\b[<\w\[\], ?>.]*\s+\w+\s*(=|;|\())')
CODE_END = re.compile(r'[;{}]\s*$|\)\s*->|->\s*\{?$|^\s*\)\s*;?$|^\s*\.\w+\(')
SQL_START = re.compile(r'^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|FROM|WHERE|JOIN|GROUP BY|ORDER BY|HAVING|BEGIN|COMMIT|ROLLBACK|WITH|UNION|LEFT JOIN|INNER JOIN|CREATE INDEX)\b', re.I)
YAML_LIKE = re.compile(r'^\s*[\w.-]+:\s*(\S.*)?$')


def is_code(line):
    if not line.strip():
        return None  # blank
    if re.match(r'^\s*([-*] |\d+[.)] |#|\|)', line):
        return False
    if CODE_START.match(line) and not re.match(r'^[A-Z][a-z]+ [a-z]+ [a-z]+', line.strip()):
        return True
    if CODE_END.search(line) and (line.startswith('    ') or re.search(r'[=();]', line)):
        return True
    if re.match(r'^\s*\.\w+\(', line) or SQL_START.match(line) and line.strip().endswith((';', ',')):
        return True
    if line.startswith('    ') and not line.strip().startswith(('- ', '* ')):
        return True
    return False


def lang_of(code):
    if re.search(r'^\s*(SELECT|INSERT|UPDATE|DELETE|CREATE|ALTER)\b', code, re.I | re.M): return 'sql'
    if re.search(r'^\s*(FROM |RUN |COPY |CMD |ENTRYPOINT )', code, re.M): return 'dockerfile'
    if re.search(r'^\s*[\w.-]+:\s*$', code, re.M) and not re.search(r'[;{}]', code): return 'yaml'
    if re.search(r'[;{}]|->|@\w+', code): return 'java'
    return 'text'


def fence_code(lines):
    """Wrap runs of code-like lines (blank lines between them tolerated) in ``` fences."""
    kinds = [is_code(l) for l in lines]
    # flow diagrams such as  Hello.java / ↓ / javac  -> one text block
    for i, l in enumerate(lines):
        if l.strip() in ('↓', '→', '⬇', '↑'):
            kinds[i] = True
            for rng in (range(i - 1, -1, -1), range(i + 1, len(lines))):
                for k in rng:
                    if lines[k].strip():
                        t = lines[k].strip()
                        if len(t) < 50 and not t.endswith((':', '.', '?')) and not t.startswith(('-', '*', '|', '#')):
                            kinds[k] = True
                        break
    out, i, n = [], 0, len(lines)
    while i < n:
        if kinds[i] is True:
            j, last = i, i
            while j < n and (kinds[j] is True or kinds[j] is None):
                if kinds[j] is True: last = j
                j += 1
            block = [l.rstrip() for l in lines[i:last + 1]]
            # drop blank lines inside short snippets; keep a single blank between statements otherwise
            compact = []
            for l in block:
                if not l.strip() and (not compact or not compact[-1].strip()):
                    continue
                compact.append(l)
            import textwrap
            code = textwrap.dedent('\n'.join(compact)).strip('\n')
            # remove blank lines which sit between two lines of a tight snippet
            if sum(1 for l in compact if l.strip()) <= 12 and '{' not in code:
                code = '\n'.join(l for l in code.split('\n') if l.strip())
            elif '{' in code or '}' in code:
                code = '\n'.join(l for l in code.split('\n') if l.strip())
            out += ['```' + lang_of(code), code, '```']
            i = last + 1
        else:
            out.append(lines[i]); i += 1
    return out


def clean_body(lines):
    # tables: promote first body row when header row is empty
    res, i = [], 0
    while i < len(lines):
        l = lines[i]
        if l.startswith('|'):
            block = []
            while i < len(lines) and lines[i].startswith('|'):
                block.append(lines[i]); i += 1
            hdr = [c.strip() for c in block[0].strip('|').split('|')]
            if len(block) > 2 and not any(hdr):
                block = [block[2], block[1]] + block[3:]
            res += block
        else:
            res.append(l); i += 1
    text = [unescape(l) for l in res]
    # headings inside answers: demote to ### and strip bold markers / numbering noise
    final = []
    for l in text:
        m = re.match(r'^#{1,6}\s*(.*)$', l)
        if m:
            h = re.sub(r'\*\*', '', m.group(1)).strip()
            final.append('### ' + h if h else '')
        elif re.match(r'^-{3,}$', l.strip()):
            continue
        elif re.match(r'^ {2,}[-*] ', l):
            final.append(l.strip())            # flatten nested bullets
        else:
            final.append(l)
    return final


LANG_LABEL = re.compile(r'^(java|sql|yaml|yml|bash|xml|json|properties|text|javascript|typescript|dockerfile|python)\s*$')


def drop_labels(lines):
    out = []
    for i, l in enumerate(lines):
        if LANG_LABEL.match(l):
            nxt = next((x for x in lines[i + 1:] if x.strip()), '')
            if is_code(nxt) or nxt.startswith('<') or re.match(r'^[\w.-]+[:=]', nxt):
                continue
        out.append(l)
    return out


def finish(lines):
    lines = fence_code(drop_labels(lines))
    # collapse blank runs, strip whitespace-only lines
    out, blank = [], 0
    for l in lines:
        if not l.strip():
            blank += 1
            if blank == 1: out.append('')
        else:
            blank = 0; out.append(l.rstrip())
    return '\n'.join(out).strip()


def strip_noise(s):
    s = re.sub(r'[^\x00-\x7F–—’“”→•…]+', '', s)  # mojibake emoji
    return re.sub(r'\*\*', '', s).strip()


# ---- split into sections (H1 `# **N. Title**`, plus the first `## **1. Core Java**`) ----
lines = raw.split('\n')
sections, cur = [], None
for l in lines:
    m = re.match(r'^#{1,2} \*\*(\d+)\. (.+?)\*\*\s*$', l)
    if m and (l.startswith('# ') or (l.startswith('## ') and not sections)):
        cur = {'num': int(m.group(1)), 'title': strip_noise(m.group(2)), 'lines': []}
        sections.append(cur)
    elif cur is not None:
        cur['lines'].append(l)

stats = collections.OrderedDict()
by_topic = collections.defaultdict(list)
unanswered = collections.defaultdict(list)
for sec in sections:
    topic, group = MAP[sec['num']]
    qs, q = [], None
    ls = sec['lines']
    listed = []   # title-only lists (1,2,3...) – no answers in the source
    for idx, l in enumerate(ls):
        m = re.match(r'^(\d+)\.\s{1,3}(\S.*)$', l)
        if m and not l.startswith(' '):
            nxt = next((x for x in ls[idx + 1:] if x.strip()), '')
            chain = bool(re.match(r'^2\.\s', nxt)) or int(m.group(1)) > 1
            if not chain:
                q = {'title': unescape(re.sub(r'\*\*', '', m.group(2))).strip(), 'body': []}
                qs.append(q)
                continue
            if q is None:
                listed.append(unescape(re.sub(r'\*\*', '', m.group(2))).strip())
                continue
        if q is not None and l.strip() != '<!-- end list -->':
            q['body'].append(l)
    for t in listed:
        qs.append({'title': t, 'body': []})
    answered = 0
    for q in qs:
        q['title'] = q['title'].replace('globa lexceptions', 'global exceptions')
        body = strip_citations(finish(clean_body(q['body'])))
        text_only = re.sub(r'\W+', '', body)
        if len(text_only) < 40:
            unanswered[sec['title']].append(q['title']); continue
        answered += 1
        by_topic[topic].append((group, q['title'], body))
    stats[sec['title']] = (len(qs), answered)

TYPE_CODING = re.compile(r'^(how would you|write|implement|code|program|find|reverse|sort|remove|check|design (a|an) (class|api|rest)|create|build)\b|\bprogram\b|\bimplementation of\b', re.I)


def classify(title, body):
    n = len(body)
    fences = len([m for m in re.findall(r'^```(\w+)', body, re.M) if m != 'text'])
    typ = 'coding' if (TYPE_CODING.search(title) or fences >= 2) else 'theory'
    level = 'Beginner' if n < 700 else ('Advanced' if n > 3500 else 'Intermediate')
    return typ, level


def summary(body, title):
    if re.match(r'\s*(###|```)', body):   # answer opens with a heading/diagram: use the closing summary paragraph
        paras = [x.strip() for x in re.split(r'\n\s*\n', re.sub(r'```.*?```', '', body, flags=re.S))]
        paras = [x for x in paras if len(x) >= 60 and not x.startswith(('#', '|', '-', '*', '1.'))]
        if paras:
            t = re.sub(r'\*\*|`', '', ' '.join(paras[-1].split()))
            m = re.match(r'(.{40,200}?[.!?])(\s|$)', t)
            return (m.group(1) if m else t[:180]).replace('|', '/')
    t = re.sub(r'```.*?```', ' ', body, flags=re.S)
    t = re.sub(r'^\s*(\||#).*$', ' ', t, flags=re.M)
    t = re.sub(r'^\s*([-*]|\d+\.)\s+', ' ', t, flags=re.M)
    t = re.sub(r'\*\*|`', '', t)
    t = ' '.join(t.split())
    m = re.match(r'(.{40,200}?[.!?])(\s|$)', t)
    s = m.group(1) if m else t[:160]
    return (s or title).replace('|', '/')[:200]


os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT):
    os.remove(os.path.join(OUT, f))
total = 0
for topic, items in by_topic.items():
    parts = []
    for group, title, body in items:
        typ, level = classify(title, body)
        parts.append(f"# {title}\n@ {typ} | {level} | {summary(body, title)} | {group}\n\n{body}\n")
        total += 1
    open(os.path.join(OUT, topic + '.md'), 'w', encoding='utf-8').write('\n'.join(parts))

print('section stats (questions, answered):')
for k, v in stats.items():
    print(f'  {k}: {v[0]} questions, {v[1]} answered')
print('imported', total, 'questions into', ', '.join(sorted(by_topic)))
json.dump(unanswered, open(os.path.join(os.path.dirname(SRC) or '.', 'unanswered.json'), 'w'), indent=1)
