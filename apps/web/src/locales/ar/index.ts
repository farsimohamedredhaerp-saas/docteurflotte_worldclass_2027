import { arCommon } from './common';
import { arNavigation } from './navigation';
import { arDvir } from './dvir';
import { arDigitalTwin } from './digital-twin';
import { arDecisions } from './decisions';
import { arAuth } from './auth';
import type { masterFrSchema } from '../fr';

export const masterArSchema = {
  common: arCommon,
  navigation: arNavigation,
  dvir: arDvir,
  digitalTwin: arDigitalTwin,
  decisions: arDecisions,
  auth: arAuth,
} satisfies typeof masterFrSchema;

export { arCommon, arNavigation, arDvir, arDigitalTwin, arDecisions, arAuth };
