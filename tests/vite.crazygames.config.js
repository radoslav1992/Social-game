import { mergeConfig } from 'vite';
import crazygames from '../vite.crazygames.config.ts';
import { cheapLight } from './cheap.js';

export default mergeConfig(crazygames, { cacheDir: '.wrangler/vite-crazygames', plugins: [cheapLight] });
