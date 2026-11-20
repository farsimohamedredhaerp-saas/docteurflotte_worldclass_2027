import { enCommon } from './common';
import { enNavigation } from './navigation';
import { enDvir } from './dvir';
import { enDigitalTwin } from './digital-twin';
import { enDecisions } from './decisions';
import type { masterFrSchema } from '../fr';

export const masterEnSchema = {
  common: enCommon,
  navigation: enNavigation,
  dvir: enDvir,
  digitalTwin: enDigitalTwin,
  decisions: enDecisions,
} satisfies typeof masterFrSchema;

export { enCommon, enNavigation, enDvir, enDigitalTwin, enDecisions };
