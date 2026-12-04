// Tiny SVG diagram toolkit. Diagrams are inlined into pages and styled by CSS
// variables (.d-*) so they follow the light/dark theme.
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function lines(text, cx, cy, cls = '') {
  const parts = String(text).split('\n');
  const lh = 17;
  const y0 = cy - ((parts.length - 1) * lh) / 2 + 5;
  return parts
    .map((p, i) => `<text class="d-text ${cls}" x="${cx}" y="${y0 + i * lh}" text-anchor="middle">${esc(p)}</text>`)
    .join('');
}
const box = (x, y, w, h, t, c = '') =>
  `<g class="d-box ${c}"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10"/>${lines(t, x + w / 2, y + h / 2)}</g>`;
const group = (x, y, w, h, title) =>
  `<g><rect class="d-group" x="${x}" y="${y}" width="${w}" height="${h}" rx="14"/><text class="d-title" x="${x + 14}" y="${y + 20}">${esc(title)}</text></g>`;
const label = (x, y, t, anchor = 'middle') =>
  `<text class="d-label" x="${x}" y="${y}" text-anchor="${anchor}">${esc(t)}</text>`;
function arrow(x1, y1, x2, y2, text = '', dashed = false) {
  const vertical = Math.abs(x2 - x1) < Math.abs(y2 - y1);
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
  const l = text
    ? vertical
      ? label(mx + 8, my + 4, text, 'start')
      : label(mx, my - 7, text)
    : '';
  return `<line class="d-arrow${dashed ? ' dashed' : ''}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" marker-end="url(#ah)"/>${l}`;
}
const svg = (w, h, body, alt) =>
  `<svg viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="${esc(alt)}">` +
  `<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="d-head"/></marker></defs>${body}</svg>`;

const D = {};

D['jvm-memory'] = svg(760, 380,
  box(20, 14, 720, 46, 'Class Loader Subsystem\nBootstrap → Platform → Application', 'accent') +
  arrow(380, 60, 380, 86) +
  group(20, 86, 720, 196, 'Runtime Data Areas') +
  group(34, 110, 446, 160, 'Heap (shared by all threads)') +
  group(46, 134, 276, 126, 'Young Generation') +
  box(58, 160, 104, 88, 'Eden\n(new objects)') + box(172, 160, 66, 88, 'S0') + box(246, 160, 66, 88, 'S1') +
  box(336, 134, 132, 126, 'Old Generation\n(long-lived\nobjects)', 'muted') +
  box(494, 110, 232, 50, 'Metaspace (native memory)\nclass metadata, statics', 'muted') +
  group(494, 170, 232, 100, 'Per thread') +
  box(504, 196, 66, 62, 'Stack\nframes') + box(578, 196, 66, 62, 'PC\nregister') + box(652, 196, 66, 62, 'Native\nstack') +
  arrow(190, 282, 190, 312) + arrow(560, 282, 560, 312) +
  box(20, 312, 340, 54, 'Execution Engine\nInterpreter · JIT Compiler · Garbage Collector', 'ok') +
  box(400, 312, 340, 54, 'Native Interface (JNI)\nNative method libraries', 'ok'),
  'JVM architecture: class loader, runtime data areas, execution engine');

D['hashmap'] = svg(720, 340,
  box(16, 130, 110, 44, 'key.hashCode()', 'accent') + arrow(126, 152, 168, 152) +
  box(168, 130, 130, 44, 'hash ^ (hash>>>16)\n& (n-1)', 'accent') + arrow(298, 152, 340, 152, 'index') +
  [0, 1, 2, 3, 4, 5].map((i) => box(340, 20 + i * 52, 70, 40, `[${i}]`, i === 2 ? 'warn' : 'muted')).join('') +
  arrow(410, 40, 468, 40) + box(470, 20, 110, 40, 'Node K1') +
  arrow(410, 144, 468, 144) + box(470, 124, 110, 40, 'Node K2') + arrow(580, 144, 612, 144) + box(612, 124, 96, 40, 'Node K3') +
  arrow(410, 248, 468, 248) + box(470, 228, 238, 40, 'Treeified bin (≥ 8 nodes)\nred-black tree', 'ok') +
  label(360, 332, 'Bucket array (default 16, doubles at load factor 0.75)'),
  'HashMap buckets with linked nodes and a treeified bin');

D['collections'] = svg(780, 450,
  box(320, 10, 140, 38, 'Iterable', 'muted') + arrow(390, 48, 390, 76) +
  box(320, 76, 140, 38, 'Collection', 'accent') +
  arrow(350, 114, 130, 150) + arrow(390, 114, 390, 150) + arrow(430, 114, 650, 150) +
  box(60, 150, 140, 38, 'List', 'accent') + box(320, 150, 140, 38, 'Set', 'accent') + box(580, 150, 140, 38, 'Queue / Deque', 'accent') +
  arrow(100, 188, 60, 230) + arrow(160, 188, 170, 230) +
  box(10, 230, 100, 38, 'ArrayList') + box(120, 230, 100, 38, 'LinkedList') +
  arrow(350, 188, 290, 230) + arrow(390, 188, 390, 230) + arrow(430, 188, 490, 230) +
  box(240, 230, 100, 38, 'HashSet') + box(350, 230, 100, 38, 'LinkedHashSet') + box(460, 230, 100, 38, 'TreeSet') +
  arrow(630, 188, 640, 230) + arrow(670, 188, 730, 230) +
  box(580, 230, 110, 38, 'PriorityQueue') + box(700, 230, 76, 38, 'ArrayDeque') +
  box(320, 316, 140, 38, 'Map (separate hierarchy)', 'warn') +
  arrow(350, 354, 100, 386) + arrow(380, 354, 280, 386) + arrow(410, 354, 470, 386) + arrow(440, 354, 650, 386) +
  box(30, 386, 140, 38, 'HashMap') + box(210, 386, 140, 38, 'LinkedHashMap') + box(400, 386, 140, 38, 'TreeMap') + box(580, 386, 170, 38, 'ConcurrentHashMap', 'ok'),
  'Java collections framework hierarchy');

D['spring-request'] = svg(800, 330,
  box(10, 20, 90, 46, 'Client', 'muted') + arrow(100, 43, 128, 43, 'HTTP') +
  box(128, 20, 110, 46, 'Embedded\nTomcat') + arrow(238, 43, 266, 43) +
  box(266, 20, 110, 46, 'Filter chain\n(Security, CORS)') + arrow(376, 43, 404, 43) +
  box(404, 20, 130, 46, 'DispatcherServlet', 'accent') + arrow(534, 43, 562, 43) +
  box(562, 20, 110, 46, 'HandlerMapping') + arrow(672, 43, 700, 43) +
  box(700, 20, 90, 46, 'Interceptors') +
  arrow(470, 66, 470, 120, 'invoke handler') +
  box(400, 120, 140, 46, '@RestController', 'ok') + arrow(470, 166, 470, 200) +
  box(400, 200, 140, 46, '@Service\n(@Transactional)', 'ok') + arrow(470, 246, 470, 276) +
  box(400, 276, 140, 46, '@Repository\n(Spring Data JPA)', 'ok') +
  arrow(540, 299, 640, 299) + box(640, 276, 130, 46, 'Database', 'muted') +
  box(90, 120, 210, 70, 'HttpMessageConverter\nJava object ⇄ JSON (Jackson)', 'warn') +
  arrow(400, 143, 302, 143, 'return value') +
  arrow(120, 120, 60, 68, 'JSON response', true),
  'Spring Boot request lifecycle');

D['angular-binding'] = svg(720, 320,
  group(20, 20, 300, 190, 'Component class (TypeScript)') +
  box(40, 56, 260, 44, 'title = "Hello"\ncount = signal(0)', 'muted') +
  box(40, 118, 260, 44, 'onSave() { … }', 'muted') +
  group(400, 20, 300, 190, 'Template (HTML / DOM)') +
  box(420, 56, 260, 44, '<h1>{{ title }}</h1>') +
  box(420, 118, 260, 44, '<button (click)="onSave()">') +
  arrow(300, 78, 420, 78, '{{ }} / [prop]') + arrow(420, 140, 300, 140, '(event)') +
  label(360, 190, '[(ngModel)] = both directions') +
  box(210, 244, 300, 52, 'Injected Service (DI)\nHttpClient, state, business logic', 'ok') +
  arrow(170, 210, 280, 244, 'inject()'),
  'Angular data binding between component and template');

D['react-vdom'] = svg(780, 230,
  box(10, 78, 120, 60, 'setState /\nuseState', 'warn') + arrow(130, 108, 160, 108) +
  box(160, 78, 130, 60, 'Re-render\ncomponent fn', 'accent') + arrow(290, 108, 320, 108) +
  box(320, 78, 130, 60, 'New Virtual\nDOM tree') + arrow(450, 108, 480, 108) +
  box(480, 78, 130, 60, 'Diff vs old tree\n(reconciliation)', 'accent') + arrow(610, 108, 640, 108) +
  box(640, 78, 130, 60, 'Patch only\nchanges → Real DOM', 'ok') +
  box(320, 160, 130, 50, 'Previous\nVirtual DOM', 'muted') + arrow(450, 185, 540, 140, '') +
  label(390, 40, 'React keeps a lightweight JS copy of the UI and updates the browser DOM minimally'),
  'React virtual DOM update cycle');

D['microservices'] = svg(780, 400,
  box(10, 150, 90, 46, 'Clients', 'muted') + arrow(100, 173, 150, 173) +
  box(150, 140, 120, 66, 'API Gateway\nauth · routing\nrate limit', 'accent') +
  arrow(270, 160, 360, 60) + arrow(270, 168, 360, 150) + arrow(270, 180, 360, 240) + arrow(270, 190, 360, 320) +
  box(360, 30, 130, 52, 'Order Service') + box(360, 124, 130, 52, 'Payment Service') +
  box(360, 218, 130, 52, 'Inventory Service') + box(360, 312, 130, 52, 'User Service') +
  arrow(490, 56, 540, 56) + arrow(490, 150, 540, 150) + arrow(490, 244, 540, 244) + arrow(490, 338, 540, 338) +
  box(540, 36, 90, 40, 'Orders DB', 'muted') + box(540, 130, 90, 40, 'Pay DB', 'muted') +
  box(540, 224, 90, 40, 'Stock DB', 'muted') + box(540, 318, 90, 40, 'Users DB', 'muted') +
  box(660, 80, 110, 60, 'Service\nRegistry\n(Eureka)', 'ok') + box(660, 300, 110, 60, 'Message Broker\n(Kafka)', 'warn') +
  arrow(490, 100, 660, 110, 'register', true) + arrow(470, 270, 660, 322, 'events', true) +
  label(585, 392, 'Database per service'),
  'Microservices architecture with API gateway and database per service');

D['saga'] = svg(780, 280,
  label(390, 22, 'Choreography-based Saga: each service reacts to events') +
  box(10, 50, 130, 56, '1. Order Service\ncreate PENDING', 'accent') + arrow(140, 78, 205, 78, 'OrderCreated') +
  box(210, 50, 130, 56, '2. Payment\ncharge card', 'accent') + arrow(340, 78, 405, 78, 'PaymentDone') +
  box(410, 50, 130, 56, '3. Inventory\nreserve stock', 'accent') + arrow(540, 78, 605, 78, 'StockReserved') +
  box(610, 50, 160, 56, '4. Order Service\nmark CONFIRMED', 'ok') +
  label(390, 150, 'If a step fails → compensating transactions run backwards') +
  box(410, 176, 130, 56, 'Inventory fails\nStockFailed', 'warn') + arrow(410, 204, 340, 204, '', true) +
  box(210, 176, 130, 56, 'Refund payment\n(compensate)', 'warn') + arrow(210, 204, 140, 204, '', true) +
  box(10, 176, 130, 56, 'Cancel order\nstatus CANCELLED', 'warn'),
  'Saga pattern with compensating transactions');

D['circuit-breaker'] = svg(720, 250,
  box(20, 80, 130, 70, 'CLOSED\nrequests flow', 'ok') + arrow(150, 105, 295, 105, 'failure rate high') +
  box(295, 80, 130, 70, 'OPEN\nfail fast', 'warn') + arrow(425, 105, 560, 105, 'wait elapsed') +
  box(560, 80, 140, 70, 'HALF-OPEN\ntrial calls', 'accent') +
  arrow(560, 135, 425, 135, 'trial fails', true) +
  arrow(630, 150, 630, 195) + arrow(630, 195, 85, 195) + arrow(85, 195, 85, 152) +
  label(360, 216, 'trial calls succeed → CLOSED'),
  'Circuit breaker state machine');

D['kafka-arch'] = svg(800, 360,
  group(10, 20, 150, 320, 'Producers') +
  box(26, 60, 118, 46, 'Orders API') + box(26, 130, 118, 46, 'Payments API') + box(26, 200, 118, 46, 'IoT gateway') +
  group(200, 20, 400, 320, 'Kafka Cluster — topic "orders" (3 partitions, RF=3)') +
  box(216, 60, 112, 110, 'Broker 1\nP0 (leader)\nP1 (replica)\nP2 (replica)', 'accent') +
  box(344, 60, 112, 110, 'Broker 2\nP1 (leader)\nP0 (replica)\nP2 (replica)', 'accent') +
  box(472, 60, 112, 110, 'Broker 3\nP2 (leader)\nP0 (replica)\nP1 (replica)', 'accent') +
  box(216, 200, 368, 56, 'KRaft controllers (metadata, leader election)', 'muted') +
  box(216, 274, 368, 50, 'Log segments on disk (append-only, retention)', 'ok') +
  arrow(144, 83, 214, 83) + arrow(144, 153, 214, 130) +
  group(640, 20, 150, 320, 'Consumer group') +
  box(656, 60, 118, 46, 'Consumer 1') + box(656, 130, 118, 46, 'Consumer 2') + box(656, 200, 118, 46, 'Consumer 3') +
  arrow(600, 100, 654, 83, 'poll') + arrow(600, 130, 654, 153),
  'Kafka architecture with producers, brokers, partitions and consumers');

D['kafka-groups'] = svg(760, 330,
  group(10, 20, 150, 290, 'Topic: orders') +
  box(30, 56, 110, 40, 'Partition 0') + box(30, 116, 110, 40, 'Partition 1') + box(30, 176, 110, 40, 'Partition 2') + box(30, 236, 110, 40, 'Partition 3') +
  group(260, 20, 230, 180, 'Consumer group A') +
  box(280, 56, 190, 56, 'Consumer A1\nreads P0, P1', 'accent') + box(280, 126, 190, 56, 'Consumer A2\nreads P2, P3', 'accent') +
  group(560, 20, 190, 180, 'Consumer group B') +
  box(574, 70, 162, 80, 'Consumer B1\nreads P0–P3\n(independent offsets)', 'ok') +
  arrow(140, 76, 280, 80) + arrow(140, 136, 280, 90) + arrow(140, 196, 280, 150) + arrow(140, 256, 280, 160) +
  label(560, 250, 'Each partition → exactly one consumer per group', 'middle') +
  label(560, 274, 'Different groups each get the full stream', 'middle'),
  'Kafka partitions assigned to consumers in consumer groups');

D['aws-vpc'] = svg(800, 460,
  box(330, 6, 140, 38, 'Internet', 'muted') + arrow(400, 44, 400, 70) +
  box(330, 70, 140, 38, 'Internet Gateway', 'accent') + arrow(400, 108, 400, 134) +
  group(10, 124, 780, 326, 'VPC 10.0.0.0/16') +
  box(300, 142, 200, 40, 'Application Load Balancer', 'accent') +
  group(24, 196, 370, 244, 'Availability Zone A') + group(406, 196, 370, 244, 'Availability Zone B') +
  group(38, 224, 342, 80, 'Public subnet 10.0.1.0/24') + box(52, 250, 140, 44, 'NAT Gateway', 'muted') + box(206, 250, 160, 44, 'Bastion / ALB node', 'muted') +
  group(38, 318, 342, 110, 'Private subnet 10.0.11.0/24') + box(52, 346, 150, 44, 'EC2 / ECS app', 'ok') + box(216, 346, 150, 44, 'RDS primary', 'warn') +
  group(420, 224, 342, 80, 'Public subnet 10.0.2.0/24') + box(434, 250, 140, 44, 'NAT Gateway', 'muted') + box(588, 250, 160, 44, 'Bastion / ALB node', 'muted') +
  group(420, 318, 342, 110, 'Private subnet 10.0.12.0/24') + box(434, 346, 150, 44, 'EC2 / ECS app', 'ok') + box(598, 346, 150, 44, 'RDS standby', 'warn') +
  arrow(330, 182, 210, 224) + arrow(470, 182, 590, 224) + arrow(366, 390, 434, 390, 'sync replication', true),
  'AWS VPC with public and private subnets across two availability zones');

D['spring-proxy'] = svg(780, 290,
  box(10, 104, 110, 56, 'Caller\n(controller)', 'muted') + arrow(120, 132, 168, 132, 'method()') +
  group(168, 30, 360, 232, 'Spring proxy (generated at runtime)') +
  box(190, 62, 150, 52, 'Before advice\nbegin tx · log · auth', 'accent') +
  box(190, 184, 150, 52, 'After advice\ncommit · cache · log', 'accent') +
  arrow(340, 88, 600, 120, 'proceed()') + arrow(600, 160, 340, 210, 'return / throw') +
  box(600, 100, 170, 70, 'Target bean\n(your real class)', 'ok') +
  box(560, 214, 210, 52, 'this.other() = direct call\nbypasses the proxy', 'warn') + arrow(685, 170, 685, 212, 'self-invocation', true),
  'A Spring proxy wraps the target bean and applies advice around each call');

D['tx-lifecycle'] = svg(780, 260,
  box(10, 100, 100, 54, 'Caller', 'muted') + arrow(110, 127, 150, 127) +
  box(150, 84, 160, 86, 'Transaction proxy\nTransactionInterceptor\nopen connection\nbegin transaction', 'accent') + arrow(310, 127, 360, 127, 'proceed') +
  box(360, 100, 150, 54, 'Your @Transactional\nmethod', 'ok') +
  arrow(510, 112, 580, 62, 'returns') + arrow(510, 142, 580, 192, 'throws') +
  box(580, 36, 190, 54, 'COMMIT\n(also: checked exception)', 'ok') + box(580, 166, 190, 54, 'ROLLBACK\n(RuntimeException / Error)', 'warn') +
  label(390, 244, 'Commit or rollback happens in the proxy, after your method has finished'),
  'Lifecycle of a Spring declarative transaction');

module.exports = D;
