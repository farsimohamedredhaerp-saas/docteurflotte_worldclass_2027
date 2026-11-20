import { frCommon } from './common';
import { frNavigation } from './navigation';
import { frDvir } from './dvir';
import { frDigitalTwin } from './digital-twin';
import { frDecisions } from './decisions';

export const masterFrSchema = {
  common: frCommon,
  navigation: frNavigation,
  dvir: frDvir,
  digitalTwin: frDigitalTwin,
  decisions: frDecisions,
};

export { frCommon, frNavigation, frDvir, frDigitalTwin, frDecisions };
