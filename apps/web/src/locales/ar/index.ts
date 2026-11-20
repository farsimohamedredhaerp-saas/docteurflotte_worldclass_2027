import { arCommon } from './common';
import { arNavigation } from './navigation';
import { arDvir } from './dvir';
import { arDigitalTwin } from './digital-twin';
import type { masterFrSchema } from '../fr';

export const masterArSchema = {
  common: arCommon,
  navigation: arNavigation,
  dvir: arDvir,
  digitalTwin: arDigitalTwin,
} satisfies typeof masterFrSchema;

export { arCommon, arNavigation, arDvir, arDigitalTwin };

