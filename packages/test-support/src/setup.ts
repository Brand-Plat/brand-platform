import fc from 'fast-check';
import { defaultNumRuns, propertySettings } from './property.ts';

const randomSeed = (): number => crypto.getRandomValues(new Int32Array(1))[0] ?? 0;
const settings = propertySettings(process.env, defaultNumRuns(), randomSeed);
if (settings.note !== undefined) console.info(settings.note);
fc.configureGlobal({ ...fc.readConfigureGlobal(), ...settings.parameters });
