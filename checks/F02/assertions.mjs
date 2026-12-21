// Count Playwright's completed expect steps independently of the test count.
export default class Assertions {
  count = 0;
  onStepEnd(_test, _result, step) {
    if (step.category === 'expect' && !step.error) this.count++;
  }
  onEnd() {
    console.log(`Playwright · ${this.count} successful assertions`);
  }
}
