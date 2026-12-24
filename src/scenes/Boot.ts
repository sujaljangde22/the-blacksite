import Phaser from 'phaser';
import { bakeActors } from '../art/actors';
import { bakeEnvironment } from '../art/tiles';
import { bakeFonts } from '../ui/font';
import type { AppApi } from '../contracts';

/** Draws all the art into memory, then opens the title. */
export class Boot extends Phaser.Scene {
  constructor() { super('boot'); }
  create(): void {
    bakeFonts(this);
    bakeEnvironment(this);
    bakeActors(this);
    (this.registry.get('app') as AppApi).toTitle();
  }
}
