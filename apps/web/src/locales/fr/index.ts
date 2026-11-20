import { frCommon } from './common';
import { frNavigation } from './navigation';
import { frDvir } from './dvir';
import { frDigitalTwin } from './digital-twin';
import { frDecisions } from './decisions';
import { frAuth } from './auth';

export const masterFrSchema = {
  common: frCommon,
  navigation: frNavigation,
  dvir: frDvir,
  digitalTwin: frDigitalTwin,
  decisions: frDecisions,
  auth: frAuth,
};

export { frCommon, frNavigation, frDvir, frDigitalTwin, frDecisions, frAuth };
