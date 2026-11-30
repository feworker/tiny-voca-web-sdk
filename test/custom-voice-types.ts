import { TinyVocaClient, type SpeakOptions, type SynthesisOptions } from '../src/sdk.js';
const synthesis: SynthesisOptions = { voice: 'F3' };
const playback: SpeakOptions = { voice: 'another-trained-speaker', transport: 'web-audio' };
const client = new TinyVocaClient();
void client.synthesize('Hello.', synthesis);
void client.speak('Hello.', playback);
