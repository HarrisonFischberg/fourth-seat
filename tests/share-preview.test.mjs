import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import * as formatter from '../src/domain/sharePlan.ts';

// Drive the real preview callbacks and timers with a synthetic service. Native
// presentation and cancellation have a separate XCUITest.
const code = ts.transpileModule(
  await readFile(new URL('../src/ui/PlanShare.tsx', import.meta.url), 'utf8'),
  {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
    },
  },
).outputText;
const plan = {
  version: 1,
  venue: 'Cafe',
  address: '1 Oak Lane',
  zone: 'UTC',
  serverTime: '2026-01-01T00:00:00Z',
  start: '2026-01-01T02:00:00Z',
  end: '2026-01-01T04:00:00Z',
  players: [{ position: 1, name: 'Sam' }],
};
const flush = () => new Promise((resolve) => setImmediate(resolve));
function preview(t, load) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const hooks = [],
    sent = [],
    effects = [];
  let cursor = 0,
    listener;
  const react = {
    useRef(value) {
      return (hooks[cursor++] ??= { current: value });
    },
    useState(initial) {
      const index = cursor++;
      if (!(index in hooks)) hooks[index] = initial;
      return [
        hooks[index],
        (value) => {
          hooks[index] = typeof value === 'function' ? value(hooks[index]) : value;
        },
      ];
    },
    useEffect(fn) {
      const i = cursor++;
      if (!hooks[i]) {
        hooks[i] = true;
        effects.push(fn());
      }
    },
  };
  const jsx = (type, props) => ({ type, props });
  const imports = {
    react,
    'react/jsx-runtime': { jsx, jsxs: jsx },
    'react-native': {
      Share: { share: async (payload) => sent.push(payload) },
      AppState: {
        currentState: 'active',
        addEventListener(_, callback) {
          listener = callback;
          return { remove() {} };
        },
      },
    },
    'react-native-safe-area-context': {},
    'lucide-react-native': {},
    './kit': { s: {}, c: {} },
    './Enchantment': {},
    '../domain/sharePlan': formatter,
  };
  const module = {};
  new Function('exports', 'require', code)(module, (name) => imports[name]);
  function find(id) {
    cursor = 0;
    function search(element) {
      if (Array.isArray(element)) return element.map(search).find(Boolean);
      if (!element?.props) return;
      if ([element.props.id, element.props.testID, element.props.title].includes(id))
        return element.props;
      return search(element.props.children);
    }
    return search(module.default({ load }));
  }
  t.after(() => effects.forEach((fn) => fn?.()));
  return { find, sent, press: (id) => find(id).onPress(), background: () => listener('background') };
}

test('native share receives exactly the reviewed message after a second read, even on double tap', async (t) => {
  let reads = 0;
  const ui = preview(t, async () => {
    reads++;
    return plan;
  });
  ui.press('preview-plan');
  await flush();
  ui.press('Sam');
  const message = ui.find('plan-message').children;
  assert.ok(message.includes('Sam'));
  ui.press('open-plan-sheet');
  ui.press('open-plan-sheet');
  await flush();
  assert.equal(reads, 2);
  assert.deepEqual(ui.sent, [{ message }]);
  assert.equal(ui.find('plan-message'), undefined);
});

for (const reason of ['cancel', 'background', 'timeout', 'changed', 'denied']) {
  test('no handoff when recheck is interrupted or invalidated by ' + reason, async (t) => {
    const gate = Promise.withResolvers();
    let first = true;
    const ui = preview(t, async () => {
      if (first) {
        first = false;
        return plan;
      }
      return gate.promise;
    });
    ui.press('preview-plan');
    await flush();
    ui.press('open-plan-sheet');
    if (reason === 'cancel') ui.press('cancel-plan');
    if (reason === 'background') ui.background();
    if (reason === 'timeout') t.mock.timers.tick(10001);
    if (reason === 'denied') gate.reject(new Error('Unavailable'));
    else
      gate.resolve(
        reason === 'changed' ? { ...plan, players: [{ position: 1, name: 'Changed' }] } : plan,
      );
    await flush();
    assert.deepEqual(ui.sent, []);
    assert.equal(ui.find('plan-message'), undefined);
  });
}
