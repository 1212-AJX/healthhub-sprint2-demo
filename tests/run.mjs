import { runTests } from './rules.test.js';
import { runFormTests } from './forms.test.js';
import { runProgressTests } from './progress.test.js';
import { runDiaryTests } from './diary.test.js';
import { runHistoryTests } from './history.test.js';
import { runRealStoreTests } from './real-store.test.js';
import { runIntegrationTests } from './integration.test.js';
import { runUs02Tests } from './us02.test.js';

const suites = [
  ['Shared rules', runTests()],
  ['Habit and meal forms', await runFormTests()],
  ['Habit history and local dates', runHistoryTests()],
  ['Weekly and monthly progress', runProgressTests()],
  ['Diet and training history', runDiaryTests()],
  ['Real storage adapter', runRealStoreTests()],
  ['Jimmy final integration', runIntegrationTests()],
  ['US02 reminders', runUs02Tests()],
];
const total = suites.reduce((n, [, tests]) => n + tests.total, 0);
const passed = suites.reduce((n, [, tests]) => n + tests.passed, 0);
const title = `${passed}/${total} tests passed`;
const lines = [title];
for (const [name, tests] of suites) {
  lines.push('', `${name} (${tests.passed}/${tests.total})`);
  for (const t of tests.results) {
    lines.push(t.pass ? 'PASS  ' + t.name
      : `FAIL  ${t.name} (actual=${JSON.stringify(t.actual)}, expected=${JSON.stringify(t.expected)})`);
  }
}
if (typeof document === 'undefined') {
  console.log(lines.join('\n'));
  if (passed !== total) process.exitCode = 1;
} else {
  document.title = title;
  document.getElementById('results').textContent = lines.join('\n');
}
