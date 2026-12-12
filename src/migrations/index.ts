import * as migration_20261206_085938_initial from './20261206_085938_initial';
import * as migration_20261206_170924_public_signup from './20261206_170924_public_signup';
import * as migration_20261212_130602_settings_start_view from './20261212_130602_settings_start_view';

export const migrations = [
  {
    up: migration_20261206_085938_initial.up,
    down: migration_20261206_085938_initial.down,
    name: '20261206_085938_initial',
  },
  {
    up: migration_20261206_170924_public_signup.up,
    down: migration_20261206_170924_public_signup.down,
    name: '20261206_170924_public_signup',
  },
  {
    up: migration_20261212_130602_settings_start_view.up,
    down: migration_20261212_130602_settings_start_view.down,
    name: '20261212_130602_settings_start_view'
  },
];
