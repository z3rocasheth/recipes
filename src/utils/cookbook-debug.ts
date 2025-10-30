import { RecipesDebugger } from '../models/export-models';

export class RecipesDebug {
  private static debug: Optional<RecipesDebugger>;

  static setDebugger(debug: RecipesDebugger) {
    this.debug = debug;
  }

  static log(msg: string) {
    if (this.debug) {
      this.debug.log(msg);
    }
  }

  static error(err: Error, ignoreInTests = false) {
    if (this.debug) {
      this.debug.error(err);
    }
    if (process.env.NODE_ENV === 'test' && !ignoreInTests) {
      // eslint-disable-next-line no-console
      console.error(err);
    }
  }
}
