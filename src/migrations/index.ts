import * as migration_20261206_085938_initial from './20261206_085938_initial';
import * as migration_20261206_170924_public_signup from './20261206_170924_public_signup';

export const migrations = [
  {
    up: migration_20261206_085938_initial.up,
    down: migration_20261206_085938_initial.down,
    name: '20261206_085938_initial',
  },
  {
    up: migration_20261206_170924_public_signup.up,
    down: migration_20261206_170924_public_signup.down,
    name: '20261206_170924_public_signup'
  },
];
